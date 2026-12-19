import { Body, Controller, Get, Module, Param, Post, Query } from '@nestjs/common';
import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { InteractionType, User } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { Me, Perm } from '../common/guard';
import { CompaniesModule, CompaniesService } from '../companies/companies.module';

class ActivityDto {
  @IsEnum(InteractionType) type: InteractionType;
  @IsString() @MinLength(1) summary: string;
  @IsOptional() @IsString() contactId?: string;
}

@Controller()
class ActivitiesController {
  constructor(private prisma: PrismaService, private companies: CompaniesService) {}
  @Perm('company.view') @Get('companies/:id/activities')
  async list(@Me() u: User, @Param('id') id: string, @Query('type') type?: InteractionType) {
    await this.companies.access(u, id, u.role === 'ADMIN');
    return this.prisma.activity.findMany({
      where: { companyId: id, ...(type ? { type } : {}) }, orderBy: { createdAt: 'desc' }, take: 200,
      include: { user: { select: { id: true, name: true } }, contact: { select: { id: true, name: true } } },
    });
  }
  /** Manual log: Log Call / Add Remark / external WhatsApp or email. Attributed to the logged-in employee. */
  @Perm('activity.add') @Post('companies/:id/activities')
  async add(@Me() u: User, @Param('id') id: string, @Body() d: ActivityDto) {
    await this.companies.access(u, id);
    return this.prisma.activity.create({ data: { ...d, companyId: id, userId: u.id } });
  }
}
@Module({ imports: [CompaniesModule], controllers: [ActivitiesController] })
export class ActivitiesModule {}
