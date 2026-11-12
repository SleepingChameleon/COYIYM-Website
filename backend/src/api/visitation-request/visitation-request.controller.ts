import { Body, Controller, Post } from '@nestjs/common';
import { CreateVisitationRequestDto } from './dto/create-visitation-request.dto';
import { VisitationRequestsService } from './visitation-request.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Get, UseGuards, Patch, Param, ParseIntPipe } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

@Controller('visitation-requests')
export class VisitationRequestsController {
  constructor(
    private readonly visitationRequestsService: VisitationRequestsService,
  ) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  create(@Body() dto: CreateVisitationRequestDto) {
    return this.visitationRequestsService.create(dto);
  }

  @Get('pending')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  findPending() {
    return this.visitationRequestsService.findPending();
  }

  @Patch(':id/handle')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  markHandled(@Param('id', ParseIntPipe) id: number) {
    return this.visitationRequestsService.markHandled(id);
  }
}
