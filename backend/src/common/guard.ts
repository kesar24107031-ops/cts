import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import { PrismaService } from './prisma.service';

export const PUBLIC = 'public', PERM = 'perm', ADMIN_ONLY = 'adminOnly';
export const Public = () => SetMetadata(PUBLIC, true);
/** Employee needs this permission string; Admin always passes. */
export const Perm = (p: string) => SetMetadata(PERM, p);
export const AdminOnly = () => SetMetadata(ADMIN_ONLY, true);
export const Me = createParamDecorator((_: unknown, ctx: ExecutionContext): User => ctx.switchToHttp().getRequest().user);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private jwt: JwtService, private reflector: Reflector, private prisma: PrismaService) {}
  async canActivate(ctx: ExecutionContext) {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride(PUBLIC, targets)) return true;
    const req = ctx.switchToHttp().getRequest();
    const h: string = req.headers.authorization ?? '';
    if (!h.startsWith('Bearer ')) throw new UnauthorizedException();
    let sub: string;
    try { sub = (await this.jwt.verifyAsync(h.slice(7))).sub; } catch { throw new UnauthorizedException('Session expired'); }
    const user = await this.prisma.user.findUnique({ where: { id: sub } });
    if (!user || !user.active) throw new UnauthorizedException();
    req.user = user;
    if (user.role === 'ADMIN') return true;
    if (this.reflector.getAllAndOverride(ADMIN_ONLY, targets)) throw new ForbiddenException('Admin only');
    const need = this.reflector.getAllAndOverride<string | undefined>(PERM, targets);
    if (need && !user.permissions.includes(need)) throw new ForbiddenException(`Missing permission: ${need}`);
    return true;
  }
}
export const can = (u: User, p: string) => u.role === 'ADMIN' || u.permissions.includes(p);
