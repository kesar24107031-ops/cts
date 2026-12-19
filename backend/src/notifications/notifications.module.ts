import { Controller, Get, Module, Param, Post } from '@nestjs/common';
import { User } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { Me } from '../common/guard';

@Controller('notifications')
class NotificationsController {
  constructor(private prisma: PrismaService) {}
  @Get() async list(@Me() u: User) {
    const [items, unread] = await Promise.all([
      this.prisma.notification.findMany({ where: { userId: u.id }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.notification.count({ where: { userId: u.id, readAt: null } }),
    ]);
    return { items, unread };
  }
  @Post('read-all') async readAll(@Me() u: User) {
    await this.prisma.notification.updateMany({ where: { userId: u.id, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }
  @Post(':id/read') async read(@Me() u: User, @Param('id') id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId: u.id }, data: { readAt: new Date() } });
    return { ok: true };
  }
}
@Module({ controllers: [NotificationsController] })
export class NotificationsModule {}
