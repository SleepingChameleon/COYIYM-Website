import { Body, Controller, Post } from '@nestjs/common';
import { CreateBaptismRequestDto } from './dto/create-baptism-request.dto';
import { BaptismRequestsService } from './baptism-request.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Get, UseGuards, Patch, Param, ParseIntPipe } from '@nestjs/common';

@Controller('baptism-requests')
export class BaptismRequestsController {
  constructor(
    private readonly baptismRequestsService: BaptismRequestsService,
  ) {}

  @Post()
  create(@Body() dto: CreateBaptismRequestDto) {
    return this.baptismRequestsService.create(dto);
  }

  @Get('pending')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  findPending() {
    return this.baptismRequestsService.findPending();
  }

  @Patch(':id/handle')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  markHandled(@Param('id', ParseIntPipe) id: number) {
    return this.baptismRequestsService.markHandled(id);
  }
}
