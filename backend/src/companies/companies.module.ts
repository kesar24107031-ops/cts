import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Injectable, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { IsArray, IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';
import { Prisma, User } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { ActivityLogger, AuditService, Notifier } from '../common/services';
import { AdminOnly, Me, Perm, can } from '../common/guard';

class ContactDto {
  @IsString() @MinLength(1) name: string;
  @IsOptional() @IsString() designation?: string; @IsOptional() @IsString() mobile?: string;
  @IsOptional() @IsString() email?: string; @IsOptional() @IsString() whatsapp?: string;
  @IsOptional() @IsString() remarks?: string; @IsOptional() @IsBoolean() isPrimary?: boolean;
}
class CompanyDto {
  @IsString() @MinLength(1) name: string;
  @IsOptional() @IsString() logoUrl?: string; @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string; @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() pinCode?: string; @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() website?: string; @IsOptional() @IsString() email?: string;
  @IsOptional() @IsString() phone?: string; @IsOptional() @IsString() gstNumber?: string;
  @IsOptional() @IsString() description?: string; @IsOptional() @IsString() remarks?: string;
  @IsOptional() @IsString() sourceId?: string; @IsOptional() @IsString() statusId?: string;
  @IsOptional() @IsString() assigneeId?: string; @IsOptional() @IsArray() categoryIds?: string[];
  @IsOptional() @IsArray() contacts?: ContactDto[];
}
class StatusDto { @IsString() statusId: string; @IsOptional() @IsString() note?: string; }
class AssignDto { @IsString() assigneeId: string; }
class BulkDto {
  @IsArray() ids: string[]; @IsOptional() @IsString() assigneeId?: string;
  @IsOptional() @IsString() statusId?: string; @IsOptional() @IsArray() categoryIds?: string[];
}

@Injectable()
export class CompaniesService {
  constructor(private prisma: PrismaService, private audit: AuditService, private act: ActivityLogger, private notifier: Notifier) {}

  /** Employees see only their own companies unless granted company.viewAll. */
  scope(u: User): Prisma.CompanyWhereInput {
    return can(u, 'company.viewAll') ? {} : { assigneeId: u.id };
  }
  async access(u: User, id: string, includeInactive = false) {
    const c = await this.prisma.company.findFirst({ where: { id, ...this.scope(u), ...(includeInactive ? {} : { deletedAt: null }) } });
    if (!c) throw new NotFoundException('Company not found');
    return c;
  }

  async list(u: User, q: Record<string, string>) {
    const view = q.view ?? 'active';
    const where: Prisma.CompanyWhereInput = { ...this.scope(u) };
    if (view === 'bin') { if (u.role !== 'ADMIN') throw new ForbiddenException(); where.deletedAt = { not: null }; }
    else { where.deletedAt = null; where.archivedAt = view === 'archived' ? { not: null } : null; }
    if (q.statusId) where.statusId = q.statusId;
    if (q.sourceId) where.sourceId = q.sourceId;
    if (q.assigneeId && can(u, 'company.viewAll')) where.assigneeId = q.assigneeId;
    if (q.categoryId) where.categories = { some: { id: q.categoryId } };
    if (q.city) where.city = { contains: q.city, mode: 'insensitive' };
    if (q.state) where.state = { contains: q.state, mode: 'insensitive' };
    if (q.search) {
      const s = { contains: q.search, mode: 'insensitive' as const };
      where.OR = [{ name: s }, { gstNumber: s }, { remarks: s }, { contacts: { some: { OR: [{ name: s }, { mobile: s }, { email: s }] } } }];
    }
    const page = Math.max(1, +q.page || 1), take = Math.min(100, +q.pageSize || 25);
    const [items, total] = await Promise.all([
      this.prisma.company.findMany({
        where, skip: (page - 1) * take, take, orderBy: { createdAt: 'desc' },
        include: { status: true, source: true, assignee: { select: { id: true, name: true } }, categories: true, contacts: { where: { isPrimary: true }, take: 1 } },
      }),
      this.prisma.company.count({ where }),
    ]);
    return { items, total, page, pageSize: take };
  }

  async get(u: User, id: string) {
    await this.access(u, id, u.role === 'ADMIN');
    return this.prisma.company.findUnique({
      where: { id },
      include: { status: true, source: true, assignee: { select: { id: true, name: true } }, categories: true, contacts: { orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] }, statusChanges: { orderBy: { at: 'desc' }, take: 20 } },
    });
  }

  /** Round-robin across active employees; skips deactivated users. */
  private async nextAssignee(): Promise<string | null> {
    const staff = await this.prisma.user.findMany({ where: { active: true, role: 'EMPLOYEE' }, orderBy: { createdAt: 'asc' }, select: { id: true } });
    if (!staff.length) return null;
    const last = await this.prisma.setting.findUnique({ where: { key: 'rr:last' } });
    const idx = last ? staff.findIndex(s => s.id === last.value) : -1;
    const next = staff[(idx + 1) % staff.length].id;
    await this.prisma.setting.upsert({ where: { key: 'rr:last' }, update: { value: next }, create: { key: 'rr:last', value: next } });
    return next;
  }

  /** Possible duplicates by name / GST / email / website (exact-ish; fuzzy merge comes with the import module). */
  async duplicates(u: User, q: Record<string, string>) {
    const or: Prisma.CompanyWhereInput[] = [];
    if (q.name) or.push({ name: { contains: q.name.trim(), mode: 'insensitive' } });
    if (q.gstNumber) or.push({ gstNumber: { equals: q.gstNumber.trim(), mode: 'insensitive' } });
    if (q.email) or.push({ email: { equals: q.email.trim(), mode: 'insensitive' } });
    if (q.website) or.push({ website: { contains: q.website.trim(), mode: 'insensitive' } });
    if (!or.length) return [];
    return this.prisma.company.findMany({ where: { deletedAt: null, OR: or }, take: 5, select: { id: true, name: true, city: true, gstNumber: true, assignee: { select: { name: true } } } });
  }

  async create(u: User, d: CompanyDto) {
    const { categoryIds, contacts, statusId, assigneeId, ...rest } = d;
    if (assigneeId && u.role !== 'ADMIN') throw new ForbiddenException('Only Admin can choose the assignee');
    const status = statusId ? { id: statusId } : await this.prisma.leadStatus.findFirst({ orderBy: { sortOrder: 'asc' } });
    if (!status) throw new BadRequestException('Create a lead status first');
    const assignee = assigneeId ?? (u.role === 'EMPLOYEE' ? u.id : await this.nextAssignee());
    const c = await this.prisma.company.create({
      data: {
        ...rest, statusId: status.id, assigneeId: assignee,
        categories: categoryIds?.length ? { connect: categoryIds.map(id => ({ id })) } : undefined,
        contacts: contacts?.length ? { create: contacts.map((x, i) => ({ ...x, isPrimary: i === 0 })) } : undefined,
      },
    });
    await this.act.log(c.id, u.id, 'Company added');
    await this.audit.log(u.id, 'company.create', 'Company', c.id);
    await this.notifier.notify(c.assigneeId, 'company.assigned', `New company assigned: ${c.name}`, `/companies/${c.id}`, u.id);
    return c;
  }

  async update(u: User, id: string, d: Partial<CompanyDto>) {
    await this.access(u, id);
    const { categoryIds, contacts, statusId, assigneeId, ...rest } = d;
    const c = await this.prisma.company.update({ where: { id }, data: { ...rest, ...(categoryIds ? { categories: { set: categoryIds.map(i => ({ id: i })) } } : {}) } });
    await this.audit.log(u.id, 'company.update', 'Company', id, rest as Prisma.InputJsonValue);
    return c;
  }

  async changeStatus(u: User, id: string, statusId: string, note?: string) {
    const c = await this.prisma.company.findFirst({ where: { id, ...this.scope(u), deletedAt: null }, include: { status: true } });
    if (!c) throw new NotFoundException('Company not found');
    const to = await this.prisma.leadStatus.findUnique({ where: { id: statusId } });
    if (!to) throw new BadRequestException('Unknown status');
    if (to.id === c.statusId) return c;
    await this.prisma.$transaction([
      this.prisma.company.update({ where: { id }, data: { statusId } }),
      this.prisma.statusChange.create({ data: { companyId: id, fromName: c.status.name, toName: to.name, note, byUserId: u.id } }),
    ]);
    await this.act.log(id, u.id, `Status changed: ${c.status.name} → ${to.name}${note ? ` (${note})` : ''}`);
    await this.audit.log(u.id, 'company.status', 'Company', id, { from: c.status.name, to: to.name });
    return { ok: true };
  }

  async assign(u: User, id: string, assigneeId: string) {
    const c = await this.access(u, id);
    const to = await this.prisma.user.findFirst({ where: { id: assigneeId, active: true } });
    if (!to) throw new BadRequestException('Pick an active employee');
    await this.prisma.company.update({ where: { id }, data: { assigneeId } });
    await this.act.log(id, u.id, `Reassigned to ${to.name}`);
    await this.audit.log(u.id, 'company.assign', 'Company', id, { from: c.assigneeId, to: assigneeId });
    await this.notifier.notify(assigneeId, 'company.assigned', `Company reassigned to you: ${c.name}`, `/companies/${id}`, u.id);
    return { ok: true };
  }

  async archive(u: User, id: string, on: boolean) {
    await this.access(u, id);
    await this.prisma.company.update({ where: { id }, data: { archivedAt: on ? new Date() : null } });
    await this.audit.log(u.id, on ? 'company.archive' : 'company.unarchive', 'Company', id);
    return { ok: true };
  }
  async softDelete(u: User, id: string) {
    await this.access(u, id);
    await this.prisma.company.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.log(u.id, 'company.delete', 'Company', id);
    return { ok: true };
  }
  async restore(u: User, id: string) {
    await this.prisma.company.update({ where: { id }, data: { deletedAt: null } });
    await this.audit.log(u.id, 'company.restore', 'Company', id);
    return { ok: true };
  }
  async purge(u: User, id: string) {
    const c = await this.prisma.company.findFirst({ where: { id, deletedAt: { not: null } } });
    if (!c) throw new BadRequestException('Only companies in the Recycle Bin can be deleted permanently');
    await this.prisma.company.delete({ where: { id } });
    await this.audit.log(u.id, 'company.purge', 'Company', id, { name: c.name });
    return { ok: true };
  }

  async bulk(u: User, action: 'assign' | 'status' | 'category' | 'delete', d: BulkDto) {
    // Per-record access is enforced by scope(); out-of-scope ids are skipped.
    const rows = await this.prisma.company.findMany({ where: { id: { in: d.ids }, deletedAt: null, ...this.scope(u) }, select: { id: true } });
    const ids = rows.map(r => r.id);
    for (const id of ids) {
      if (action === 'assign' && d.assigneeId) await this.assign(u, id, d.assigneeId);
      if (action === 'status' && d.statusId) await this.changeStatus(u, id, d.statusId);
      if (action === 'category' && d.categoryIds) await this.update(u, id, { categoryIds: d.categoryIds });
      if (action === 'delete') await this.softDelete(u, id);
    }
    await this.audit.log(u.id, `company.bulk.${action}`, 'Company', undefined, { ids, requested: d.ids.length });
    return { processed: ids.length, skipped: d.ids.length - ids.length };
  }

  // ----- contacts -----
  async addContact(u: User, companyId: string, d: ContactDto) {
    await this.access(u, companyId);
    const count = await this.prisma.contact.count({ where: { companyId } });
    const isPrimary = d.isPrimary || count === 0;
    if (isPrimary) await this.prisma.contact.updateMany({ where: { companyId }, data: { isPrimary: false } });
    const c = await this.prisma.contact.create({ data: { ...d, companyId, isPrimary } });
    await this.act.log(companyId, u.id, `Contact added: ${c.name}`);
    return c;
  }
  async updateContact(u: User, companyId: string, id: string, d: Partial<ContactDto>) {
    await this.access(u, companyId);
    if (d.isPrimary) await this.prisma.contact.updateMany({ where: { companyId }, data: { isPrimary: false } });
    return this.prisma.contact.update({ where: { id }, data: d });
  }
  async removeContact(u: User, companyId: string, id: string) {
    await this.access(u, companyId);
    await this.prisma.contact.delete({ where: { id } });
    const first = await this.prisma.contact.findFirst({ where: { companyId, isPrimary: true } });
    if (!first) { const n = await this.prisma.contact.findFirst({ where: { companyId } }); if (n) await this.prisma.contact.update({ where: { id: n.id }, data: { isPrimary: true } }); }
    await this.audit.log(u.id, 'contact.delete', 'Contact', id);
    return { ok: true };
  }
}

@Controller('companies')
class CompaniesController {
  constructor(private s: CompaniesService) {}
  @Perm('company.view') @Get() list(@Me() u: User, @Query() q: any) { return this.s.list(u, q); }
  @Perm('company.add') @Get('duplicates') dup(@Me() u: User, @Query() q: any) { return this.s.duplicates(u, q); }
  @Perm('company.view') @Get(':id') get(@Me() u: User, @Param('id') id: string) { return this.s.get(u, id); }
  @Perm('company.add') @Post() create(@Me() u: User, @Body() d: CompanyDto) { return this.s.create(u, d); }
  @Perm('company.edit') @Patch(':id') update(@Me() u: User, @Param('id') id: string, @Body() d: CompanyDto) { return this.s.update(u, id, d); }
  @Perm('company.edit') @Post(':id/status') status(@Me() u: User, @Param('id') id: string, @Body() d: StatusDto) { return this.s.changeStatus(u, id, d.statusId, d.note); }
  @AdminOnly() @Post(':id/assign') assign(@Me() u: User, @Param('id') id: string, @Body() d: AssignDto) { return this.s.assign(u, id, d.assigneeId); }
  @Perm('company.edit') @Post(':id/archive') archive(@Me() u: User, @Param('id') id: string) { return this.s.archive(u, id, true); }
  @Perm('company.edit') @Post(':id/unarchive') unarchive(@Me() u: User, @Param('id') id: string) { return this.s.archive(u, id, false); }
  @Perm('company.delete') @Delete(':id') del(@Me() u: User, @Param('id') id: string) { return this.s.softDelete(u, id); }
  @AdminOnly() @Post(':id/restore') restore(@Me() u: User, @Param('id') id: string) { return this.s.restore(u, id); }
  @AdminOnly() @Delete(':id/permanent') purge(@Me() u: User, @Param('id') id: string) { return this.s.purge(u, id); }

  @AdminOnly() @Post('bulk/:action')
  bulk(@Me() u: User, @Param('action') a: string, @Body() d: BulkDto) {
    if (!['assign', 'status', 'category', 'delete'].includes(a)) throw new BadRequestException('Unknown bulk action');
    return this.s.bulk(u, a as any, d);
  }

  @Perm('company.edit') @Post(':id/contacts') addContact(@Me() u: User, @Param('id') id: string, @Body() d: ContactDto) { return this.s.addContact(u, id, d); }
  @Perm('company.edit') @Patch(':id/contacts/:cid') updContact(@Me() u: User, @Param('id') id: string, @Param('cid') cid: string, @Body() d: ContactDto) { return this.s.updateContact(u, id, cid, d); }
  @Perm('company.edit') @Delete(':id/contacts/:cid') delContact(@Me() u: User, @Param('id') id: string, @Param('cid') cid: string) { return this.s.removeContact(u, id, cid); }
}

@Module({ controllers: [CompaniesController], providers: [CompaniesService], exports: [CompaniesService] })
export class CompaniesModule {}
