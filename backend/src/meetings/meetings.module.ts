import { BadRequestException, Body, Controller, ForbiddenException, Get, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { IsArray, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { MeetingType, Prisma, User } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { ActivityLogger, Notifier } from '../common/services';
import { Me, Perm, can } from '../common/guard';
import { CompaniesModule, CompaniesService } from '../companies/companies.module';

class MeetingDto {
  @IsEnum(MeetingType) type: MeetingType;
  @IsDateString() startsAt: string; @IsDateString() endsAt: string;
  @IsOptional() @IsString() location?: string; @IsOptional() @IsString() agenda?: string;
  @IsOptional() @IsArray() participantIds?: string[]; @IsOptional() @IsArray() externalAttendees?: string[];
}
class RescheduleDto { @IsDateString() startsAt: string; @IsDateString() endsAt: string; }
class CompleteDto {
  @IsOptional() @IsString() notes?: string; @IsOptional() @IsString() outcome?: string;
  @IsOptional() @IsDateString() nextFollowUpAt?: string;
}

@Controller()
class MeetingsController {
  constructor(private prisma: PrismaService, private companies: CompaniesService, private act: ActivityLogger, private notifier: Notifier) {}

  private async load(u: User, id: string) {
    const m = await this.prisma.meeting.findUnique({ where: { id }, include: { company: { select: { id: true, name: true } }, participants: { select: { id: true } } } });
    if (!m) throw new NotFoundException();
    if (!can(u, 'company.viewAll') && m.organizerId !== u.id && !m.participants.some(p => p.id === u.id)) throw new ForbiddenException();
    return m;
  }
  private tell(m: { id: string; organizerId: string; participants: { id: string }[]; company: { name: string } }, by: string, verb: string) {
    const ids = new Set([m.organizerId, ...m.participants.map(p => p.id)]);
    return Promise.all([...ids].map(uid => this.notifier.notify(uid, `meeting.${verb}`, `Meeting ${verb}: ${m.company.name}`, `/meetings`, by)));
  }

  @Perm('meeting.manage') @Get('meetings')
  list(@Me() u: User, @Query('from') from?: string, @Query('to') to?: string, @Query('all') all?: string) {
    const where: Prisma.MeetingWhereInput = { company: { deletedAt: null }, startsAt: { gte: from ? new Date(from) : new Date(Date.now() - 86400000) } };
    if (to) (where.startsAt as Prisma.DateTimeFilter).lt = new Date(to);
    if (!(all && can(u, 'company.viewAll'))) where.OR = [{ organizerId: u.id }, { participants: { some: { id: u.id } } }];
    return this.prisma.meeting.findMany({ where, orderBy: { startsAt: 'asc' }, take: 200, include: { company: { select: { id: true, name: true } }, organizer: { select: { id: true, name: true } }, participants: { select: { id: true, name: true } } } });
  }

  @Perm('company.view') @Get('companies/:id/meetings')
  async forCompany(@Me() u: User, @Param('id') id: string) {
    await this.companies.access(u, id, u.role === 'ADMIN');
    return this.prisma.meeting.findMany({ where: { companyId: id }, orderBy: { startsAt: 'desc' }, include: { organizer: { select: { id: true, name: true } }, participants: { select: { id: true, name: true } } } });
  }

  @Perm('meeting.manage') @Post('companies/:id/meetings')
  async create(@Me() u: User, @Param('id') id: string, @Body() d: MeetingDto) {
    await this.companies.access(u, id);
    if (new Date(d.endsAt) <= new Date(d.startsAt)) throw new BadRequestException('End time must be after start time');
    const { participantIds, ...rest } = d;
    const m = await this.prisma.meeting.create({
      data: { ...rest, startsAt: new Date(d.startsAt), endsAt: new Date(d.endsAt), companyId: id, organizerId: u.id, externalAttendees: d.externalAttendees ?? [], participants: { connect: (participantIds ?? []).map(i => ({ id: i })) } },
      include: { company: { select: { name: true } }, participants: { select: { id: true } } },
    });
    await this.act.log(id, u.id, `Meeting scheduled (${d.type.toLowerCase().replace(/_/g, ' ')}) for ${d.startsAt}`, 'MEETING');
    await this.tell(m, u.id, 'scheduled');
    return m;
  }

  @Perm('meeting.manage') @Patch('meetings/:id/reschedule')
  async reschedule(@Me() u: User, @Param('id') id: string, @Body() d: RescheduleDto) {
    const m = await this.load(u, id);
    const upd = await this.prisma.meeting.update({ where: { id }, data: { startsAt: new Date(d.startsAt), endsAt: new Date(d.endsAt) } });
    await this.act.log(m.companyId, u.id, `Meeting rescheduled to ${d.startsAt}`, 'MEETING');
    await this.tell(m, u.id, 'rescheduled');
    return upd;
  }

  @Perm('meeting.manage') @Post('meetings/:id/cancel')
  async cancel(@Me() u: User, @Param('id') id: string) {
    const m = await this.load(u, id);
    await this.prisma.meeting.update({ where: { id }, data: { status: 'CANCELLED' } });
    await this.act.log(m.companyId, u.id, 'Meeting cancelled', 'MEETING');
    await this.tell(m, u.id, 'cancelled');
    return { ok: true };
  }

  @Perm('meeting.manage') @Post('meetings/:id/complete')
  async complete(@Me() u: User, @Param('id') id: string, @Body() d: CompleteDto) {
    const m = await this.load(u, id);
    await this.prisma.meeting.update({ where: { id }, data: { status: 'COMPLETED', notes: d.notes, outcome: d.outcome } });
    await this.act.log(m.companyId, u.id, `Meeting completed${d.outcome ? `: ${d.outcome}` : ''}`, 'MEETING', false);
    if (d.nextFollowUpAt) {
      const c = await this.prisma.company.findUnique({ where: { id: m.companyId } });
      await this.prisma.followUp.create({ data: { companyId: m.companyId, assigneeId: c?.assigneeId ?? u.id, dueAt: new Date(d.nextFollowUpAt), notes: 'Follow-up after meeting' } });
    }
    return { ok: true };
  }
}
@Module({ imports: [CompaniesModule], controllers: [MeetingsController] })
export class MeetingsModule {}
