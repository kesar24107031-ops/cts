import { Body, Controller, Delete, ForbiddenException, Get, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { IsBoolean, IsDateString, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { FollowUp, FollowUpOutcome, Prisma, User } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { ActivityLogger, AuditService, Notifier } from '../common/services';
import { Me, Perm, can } from '../common/guard';
import { CompaniesModule, CompaniesService } from '../companies/companies.module';

class CreateDto {
  @IsDateString() dueAt: string; @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsString() assigneeId?: string; @IsOptional() @IsInt() @Min(0) remindBeforeHrs?: number;
}
class UpdateDto { @IsOptional() @IsDateString() dueAt?: string; @IsOptional() @IsString() notes?: string; }
class CompleteDto {
  @IsEnum(FollowUpOutcome) outcome: FollowUpOutcome; @IsOptional() @IsString() notes?: string;
  /** Optional auto-next follow-up. */
  @IsOptional() @IsDateString() nextDueAt?: string;
}

const OUTCOME_LABEL = (o: string) => o.toLowerCase().replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());

@Controller()
class FollowupsController {
  constructor(private prisma: PrismaService, private companies: CompaniesService, private act: ActivityLogger, private audit: AuditService, private notifier: Notifier) {}

  private async mine(u: User, id: string) {
    const f = await this.prisma.followUp.findUnique({ where: { id }, include: { company: { select: { name: true, assigneeId: true } } } });
    if (!f) throw new NotFoundException();
    if (!can(u, 'company.viewAll') && f.assigneeId !== u.id) throw new ForbiddenException();
    return f;
  }

  /** Cross-company worklist: ?when=today|overdue|upcoming|done (&all=1 for Admin / viewAll users). */
  @Perm('followup.manage') @Get('followups')
  list(@Me() u: User, @Query('when') when = 'today', @Query('all') all?: string) {
    const now = new Date();
    const startOfDay = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })); startOfDay.setHours(0, 0, 0, 0);
    // Compute IST day bounds as UTC instants.
    const offsetMs = now.getTime() - new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })).getTime();
    const dayStart = new Date(startOfDay.getTime() + offsetMs), dayEnd = new Date(dayStart.getTime() + 86400000);
    const where: Prisma.FollowUpWhereInput = {};
    if (!(all && can(u, 'company.viewAll'))) where.assigneeId = u.id;
    where.company = { deletedAt: null };
    if (when === 'today') Object.assign(where, { completedAt: null, dueAt: { gte: dayStart, lt: dayEnd } });
    else if (when === 'overdue') Object.assign(where, { completedAt: null, dueAt: { lt: dayStart } });
    else if (when === 'upcoming') Object.assign(where, { completedAt: null, dueAt: { gte: dayEnd } });
    else Object.assign(where, { completedAt: { not: null } });
    return this.prisma.followUp.findMany({
      where, orderBy: { dueAt: when === 'done' ? 'desc' : 'asc' }, take: 200,
      include: { company: { select: { id: true, name: true, city: true } }, assignee: { select: { id: true, name: true } } },
    });
  }

  @Perm('company.view') @Get('companies/:id/followups')
  async forCompany(@Me() u: User, @Param('id') id: string) {
    await this.companies.access(u, id, u.role === 'ADMIN');
    return this.prisma.followUp.findMany({ where: { companyId: id }, orderBy: { dueAt: 'desc' }, include: { assignee: { select: { id: true, name: true } } } });
  }

  @Perm('followup.manage') @Post('companies/:id/followups')
  async create(@Me() u: User, @Param('id') id: string, @Body() d: CreateDto) {
    const c = await this.companies.access(u, id);
    const assigneeId = d.assigneeId && u.role === 'ADMIN' ? d.assigneeId : (c.assigneeId ?? u.id);
    const f = await this.prisma.followUp.create({ data: { companyId: id, assigneeId, dueAt: new Date(d.dueAt), notes: d.notes, remindBeforeHrs: d.remindBeforeHrs ?? 24 } });
    await this.act.log(id, u.id, `Follow-up scheduled for ${d.dueAt}`);
    return f;
  }

  @Perm('followup.manage') @Patch('followups/:id')
  async update(@Me() u: User, @Param('id') id: string, @Body() d: UpdateDto) {
    await this.mine(u, id);
    return this.prisma.followUp.update({
      where: { id },
      data: { notes: d.notes, ...(d.dueAt ? { dueAt: new Date(d.dueAt), remindedBefore: false, remindedDue: false, remindedOverdue: false } : {}) },
    });
  }

  @Perm('followup.manage') @Post('followups/:id/complete')
  async complete(@Me() u: User, @Param('id') id: string, @Body() d: CompleteDto) {
    const f = await this.mine(u, id);
    await this.prisma.followUp.update({ where: { id }, data: { completedAt: new Date(), outcome: d.outcome, outcomeNotes: d.notes } });
    await this.act.log(f.companyId, u.id, `Follow-up completed: ${OUTCOME_LABEL(d.outcome)}${d.notes ? ` — ${d.notes}` : ''}`, 'OTHER', false);
    let next: FollowUp | null = null;
    if (d.nextDueAt) {
      next = await this.prisma.followUp.create({ data: { companyId: f.companyId, assigneeId: f.assigneeId, dueAt: new Date(d.nextDueAt), notes: 'Auto-scheduled after previous follow-up' } });
      await this.act.log(f.companyId, u.id, `Next follow-up scheduled for ${d.nextDueAt}`);
    }
    return { ok: true, next };
  }

  @Perm('followup.manage') @Delete('followups/:id')
  async remove(@Me() u: User, @Param('id') id: string) {
    const f = await this.mine(u, id);
    await this.prisma.followUp.delete({ where: { id } });
    await this.audit.log(u.id, 'followup.delete', 'FollowUp', id, { companyId: f.companyId });
    return { ok: true };
  }
}
@Module({ imports: [CompaniesModule], controllers: [FollowupsController] })
export class FollowupsModule {}
