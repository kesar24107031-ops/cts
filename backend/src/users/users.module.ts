import { Body, Controller, Get, Module, Param, Patch, Post } from '@nestjs/common';
import { IsArray, IsBoolean, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';
import { AuditService } from '../common/services';
import { AdminOnly, Me } from '../common/guard';
import { User } from '@prisma/client';
import { publicUser } from '../auth/auth.module';

class CreateUserDto {
  @IsString() name: string; @IsEmail() email: string; @IsString() @MinLength(8) password: string;
  @IsOptional() @IsString() mobile?: string; @IsOptional() @IsArray() permissions?: string[];
}
class UpdateUserDto {
  @IsOptional() @IsString() name?: string; @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsArray() permissions?: string[]; @IsOptional() @IsString() @MinLength(8) password?: string;
}

@Controller('users')
class UsersController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  /** Lightweight list used by assignment dropdowns. */
  @Get() list() {
    return this.prisma.user.findMany({ where: { active: true }, select: { id: true, name: true, role: true }, orderBy: { name: 'asc' } });
  }
  @AdminOnly() @Get('all') all() { return this.prisma.user.findMany({ orderBy: { name: 'asc' } }).then(u => u.map(publicUser)); }
  @AdminOnly() @Post()
  async create(@Me() me: User, @Body() d: CreateUserDto) {
    const u = await this.prisma.user.create({ data: { name: d.name, email: d.email.toLowerCase(), mobile: d.mobile, permissions: d.permissions ?? [], passwordHash: await bcrypt.hash(d.password, 12) } });
    await this.audit.log(me.id, 'user.create', 'User', u.id);
    return publicUser(u);
  }
  @AdminOnly() @Patch(':id')
  async update(@Me() me: User, @Param('id') id: string, @Body() d: UpdateUserDto) {
    const { password, ...rest } = d;
    const u = await this.prisma.user.update({ where: { id }, data: { ...rest, ...(password ? { passwordHash: await bcrypt.hash(password, 12) } : {}) } });
    await this.audit.log(me.id, d.permissions ? 'user.permissions' : 'user.update', 'User', id, { ...rest });
    return publicUser(u);
  }
}
@Module({ controllers: [UsersController] })
export class UsersModule {}
