import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { CommonModule } from './common/common.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { LookupsModule } from './lookups/lookups.module';
import { CompaniesModule } from './companies/companies.module';
import { FollowupsModule } from './followups/followups.module';
import { MeetingsModule } from './meetings/meetings.module';
import { ActivitiesModule } from './activities/activities.module';
import { NotificationsModule } from './notifications/notifications.module';
import { JobsModule } from './jobs/jobs.module';

@Module({
  imports: [
    BullModule.forRoot({ connection: { host: process.env.REDIS_HOST ?? 'localhost', port: +(process.env.REDIS_PORT ?? 6379) } }),
    CommonModule, AuthModule, UsersModule, LookupsModule, CompaniesModule,
    FollowupsModule, MeetingsModule, ActivitiesModule, NotificationsModule, JobsModule,
  ],
})
export class AppModule {}
