import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
  Header,
} from '@nestjs/common';
import { Request } from 'express';

import { CreateUserDto } from './dto/create-user.dto';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AssignUserDistrictDto } from './dto/assign-user-district.dto';
import { PgIntPipe } from '../../common/pipes/pg-int.pipe';

interface AuthenticatedRequest extends Request {
  user: { id: number };
}

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  create(@Body() dto: CreateUserDto, @Req() req: AuthenticatedRequest) {
    return this.usersService.create(dto, req.user.id);
  }

  @Get()
  findAll() {
    return this.usersService.findAll();
  }

  @Patch(':id/deactivate')
  deactivate(
    @Param('id', PgIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.deactivate(id, req.user.id);
  }

  @Patch(':id/activate')
  activate(
    @Param('id', PgIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.activate(id, req.user.id);
  }

  @Patch(':id/district')
  assignDistrict(
    @Param('id', PgIntPipe) id: number,
    @Body() dto: AssignUserDistrictDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.assignDistrict(id, dto, req.user.id);
  }

  @Patch(':id/reset-password')
  @Header('Cache-Control', 'no-store')
  resetPassword(
    @Param('id', PgIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.resetPassword(id, req.user.id);
  }
}