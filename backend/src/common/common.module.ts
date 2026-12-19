import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from './prisma.service';
import { AuthGuard } from './guard';
import { ActivityLogger, AuditService, Notifier } from './services';

@Global()
@Module({
  imports: [JwtModule.register({ global: true, secret: process.env.JWT_SECRET ?? 'dev-secret', signOptions: { expiresIn: '8h' } })],
  providers: [PrismaService, AuditService, ActivityLogger, Notifier, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [PrismaService, AuditService, ActivityLogger, Notifier],
})
export class CommonModule {}
