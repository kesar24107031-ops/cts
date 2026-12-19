import { Injectable } from '@nestjs/common';
import { InteractionType, Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}
  log(actorId: string | null, action: string, target: string, targetId?: string, meta?: Prisma.InputJsonValue) {
    return this.prisma.auditLog.create({ data: { actorId, action, target, targetId, meta } });
  }
}

@Injectable()
export class ActivityLogger {
  constructor(private prisma: PrismaService) {}
  /** Auto-logged timeline entry (shown on the Activities tab). */
  log(companyId: string, userId: string | null, summary: string, type: InteractionType = 'OTHER', auto = true, contactId?: string) {
    return this.prisma.activity.create({ data: { companyId, userId, summary, type, auto, contactId } });
  }
}

@Injectable()
export class Notifier {
  constructor(private prisma: PrismaService) {}
  async notify(userId: string | null | undefined, type: string, title: string, link?: string, exceptUserId?: string) {
    if (!userId || userId === exceptUserId) return;
    await this.prisma.notification.create({ data: { userId, type, title, link } });
  }
}
