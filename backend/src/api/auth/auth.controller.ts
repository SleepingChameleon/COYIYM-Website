import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
  Patch,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { AllowWhenPasswordChangeRequired } from './guards/jwt-auth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @AllowWhenPasswordChangeRequired()
  getProfile(
    @Req()
    request: {
      user: {
        id: number;
        fullName: string;
        email: string;
        role: 'admin' | 'contributor';
      };
    },
  ) {
    return request.user;
  }
  @Patch('password')
  @UseGuards(JwtAuthGuard, ThrottlerGuard)
  @AllowWhenPasswordChangeRequired()
  @HttpCode(HttpStatus.OK)
  changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() request: { user: { id: number } },
  ) {
    return this.authService.changePassword(request.user.id, dto);
  }
}
