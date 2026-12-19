import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Module, Param, Patch, Post } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditService } from '../common/services';
import { AdminOnly, Me } from '../common/guard';
import { User } from '@prisma/client';

const KINDS: Record<string, string> = { statuses: 'leadStatus', sources: 'leadSource', categories: 'category' };

@Controller('lookups')
class LookupsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  private model(kind: string): any {
    if (!KINDS[kind]) throw new BadRequestException('Unknown lookup');
    return (this.prisma as any)[KINDS[kind]];
  }
  @Get() async all() {
    const [statuses, sources, categories] = await Promise.all([
      this.prisma.leadStatus.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.leadSource.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.category.findMany({ orderBy: { name: 'asc' } }),
    ]);
    return { statuses, sources, categories };
  }
  @AdminOnly() @Post(':kind')
  async create(@Me() me: User, @Param('kind') kind: string, @Body() body: any) {
    const row = await this.model(kind).create({ data: body });
    await this.audit.log(me.id, `${kind}.create`, kind, row.id, body);
    return row;
  }
  @AdminOnly() @Patch(':kind/:id')
  async update(@Me() me: User, @Param('kind') kind: string, @Param('id') id: string, @Body() body: any) {
    const row = await this.model(kind).update({ where: { id }, data: body });
    await this.audit.log(me.id, `${kind}.update`, kind, id, body);
    return row;
  }
  @AdminOnly() @Delete(':kind/:id')
  async remove(@Me() me: User, @Param('kind') kind: string, @Param('id') id: string) {
    try { await this.model(kind).delete({ where: { id } }); }
    catch { throw new ConflictException('This item is in use. Reassign its companies first, then delete it.'); }
    await this.audit.log(me.id, `${kind}.delete`, kind, id);
    return { ok: true };
  }
}
@Module({ controllers: [LookupsController] })
export class LookupsModule {}
