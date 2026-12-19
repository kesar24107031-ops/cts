import { Body, Controller, Get, HttpCode, Module, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { IsEmail, IsString } from 'class-validator';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';
import { Me, Public } from '../common/guard';
import { User } from '@prisma/client';

class LoginDto { @IsEmail() email: string; @IsString() password: string; }
export const publicUser = ({ passwordHash, ...u }: User) => u;

@Controller('auth')
class AuthController {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}
  @Public() @Post('login') @HttpCode(200)
  async login(@Body() dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    if (!user || !user.active || !(await bcrypt.compare(dto.password, user.passwordHash)))
      throw new UnauthorizedException('Incorrect email or password');
    await this.prisma.loginHistory.create({ data: { userId: user.id } });
    return { token: await this.jwt.signAsync({ sub: user.id }), user: publicUser(user) };
  }
  @Get('me') me(@Me() u: User) { return publicUser(u); }
}
@Module({ controllers: [AuthController] })
export class AuthModule {}
