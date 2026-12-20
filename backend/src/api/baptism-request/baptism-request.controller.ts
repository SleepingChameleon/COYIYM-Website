import {
  Body,
  Controller,
  Post,
  Query,
  BadRequestException,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { CreateBaptismRequestDto } from './dto/create-baptism-request.dto';
import { BaptismRequestsService } from './baptism-request.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Get, UseGuards, Patch, Param } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { PgIntPipe } from '../../common/pipes/pg-int.pipe';

@Controller('baptism-requests')
export class BaptismRequestsController {
  constructor(
    private readonly baptismRequestsService: BaptismRequestsService,
  ) {}

  @Post()
  @UseGuards(ThrottlerGuard)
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
  markHandled(@Param('id', PgIntPipe) id: number) {
    return this.baptismRequestsService.markHandled(id);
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

    return this.baptismRequestsService.findHandled(page, limit);
  }
}
