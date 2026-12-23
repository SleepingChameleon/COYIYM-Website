import { Body, Controller, Post, BadRequestException, DefaultValuePipe, Query, ParseIntPipe } from '@nestjs/common';
import { CreateVisitationRequestDto } from './dto/create-visitation-request.dto';
import { VisitationRequestsService } from './visitation-request.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Get, UseGuards, Patch, Param } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { PgIntPipe } from '../../common/pipes/pg-int.pipe';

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

  @Get('handled')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  findHandled(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    if (limit < 1 || limit > 50) {
      throw new BadRequestException('limit must be between 1 and 50.');
    }

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger((page - 1) * limit)
    ) {
      throw new BadRequestException(
        'page must be a valid positive page number.',
      );
    }

    return this.visitationRequestsService.findHandled(page, limit);
  }
}
