import { Injectable, Module, OnModuleInit } from '@nestjs/common';
import { BullModule, InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../common/prisma.service';
import { Notifier } from '../common/services';

const fmt = (d: Date) => d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\//g, '-');

@Processor('jobs')
class JobsProcessor extends WorkerHost {
  constructor(private prisma: PrismaService, private notifier: Notifier) { super(); }
  async process(job: Job) {
    if (job.name === 'reminders') return this.reminders();
    if (job.name === 'purge-bin') return this.purge();
  }

  /** In-app reminders: before due (default 24h), on due, and overdue (24h+). */
  private async reminders() {
    const now = new Date(), horizon = new Date(now.getTime() + 7 * 86400000);
    const open = await this.prisma.followUp.findMany({
      where: { completedAt: null, dueAt: { lte: horizon }, OR: [{ remindedBefore: false }, { remindedDue: false }, { remindedOverdue: false }] },
      include: { company: { select: { id: true, name: true, deletedAt: true } } },
    });
    for (const f of open) {
      if (f.company.deletedAt) continue;
      const link = `/companies/${f.companyId}`, due = f.dueAt.getTime(), t = now.getTime();
      if (!f.remindedBefore && due > t && due - f.remindBeforeHrs * 3600000 <= t) {
        await this.notifier.notify(f.assigneeId, 'followup.reminder', `Follow-up due ${fmt(f.dueAt)}: ${f.company.name}`, link);
        await this.prisma.followUp.update({ where: { id: f.id }, data: { remindedBefore: true } });
      }
      if (!f.remindedDue && due <= t) {
        await this.notifier.notify(f.assigneeId, 'followup.due', `Follow-up due now: ${f.company.name}`, link);
        await this.prisma.followUp.update({ where: { id: f.id }, data: { remindedDue: true, remindedBefore: true } });
      }
      if (!f.remindedOverdue && due <= t - 86400000) {
        await this.notifier.notify(f.assigneeId, 'followup.overdue', `Overdue follow-up: ${f.company.name}`, link);
        await this.prisma.followUp.update({ where: { id: f.id }, data: { remindedOverdue: true } });
      }
    }
  }

  /** Recycle Bin retention: permanently remove companies deleted more than 90 days ago. */
  private async purge() {
    const cutoff = new Date(Date.now() - 90 * 86400000);
    const old = await this.prisma.company.findMany({ where: { deletedAt: { lt: cutoff } }, select: { id: true, name: true } });
    for (const c of old) {
      await this.prisma.company.delete({ where: { id: c.id } });
      await this.prisma.auditLog.create({ data: { action: 'company.purge.auto', target: 'Company', targetId: c.id, meta: { name: c.name } } });
    }
  }
}

@Injectable()
class Scheduler implements OnModuleInit {
  constructor(@InjectQueue('jobs') private q: Queue) {}
  async onModuleInit() {
    await this.q.add('reminders', {}, { repeat: { every: 15 * 60 * 1000 }, removeOnComplete: true, removeOnFail: 50 });
    await this.q.add('purge-bin', {}, { repeat: { pattern: '0 2 * * *', tz: 'Asia/Kolkata' }, removeOnComplete: true, removeOnFail: 50 });
  }
}

@Module({ imports: [BullModule.registerQueue({ name: 'jobs' })], providers: [JobsProcessor, Scheduler] })
export class JobsModule {}
