import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  ParseIntPipe,
  Post,
  Req,
  Query,
  UseGuards,
  Delete,
} from '@nestjs/common';
import { Request } from 'express';
import { EventsService } from './events.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateEventDto } from './dto/create-events.dto';
import { ReviewEventDto } from './dto/review-events.dto';
import { UpdateEventDto } from './dto/update-events.dto';
import { PgIntPipe } from '../../common/pipes/pg-int.pipe';

interface AuthenticatedRequest extends Request {
  user: {
    id: number;
    fullName: string;
    email: string;
    role: 'admin' | 'contributor';
  };
}

@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'contributor')
  create(@Body() dto: CreateEventDto, @Req() req: AuthenticatedRequest) {
    return this.eventsService.create(dto, req.user.id);
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  findMine(@Req() req: AuthenticatedRequest) {
    return this.eventsService.findMine(req.user.id);
  }

  @Get('pending')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  findPending() {
    return this.eventsService.findPending();
  }

  @Patch(':id/review')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  review(
    @Param('id', PgIntPipe) id: number,
    @Body() dto: ReviewEventDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.eventsService.review(id, req.user.id, dto);
  }

  @Patch(':id/publish')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  publish(
    @Param('id', PgIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.eventsService.publish(id, req.user.id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'contributor')
  update(
    @Param('id', PgIntPipe) id: number,
    @Body() dto: UpdateEventDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.eventsService.update(id, dto, req.user);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'contributor')
  remove(@Param('id', PgIntPipe) id: number, @Req() req: AuthenticatedRequest) {
    return this.eventsService.remove(id, req.user);
  }

  @Get('past')
  findPastEvents(
    @Query('year', new ParseIntPipe({ optional: true }))
    year?: number,
  ) {
    return this.eventsService.findPastEvents(year);
  }

  @Get('upcoming')
  findUpcoming() {
    return this.eventsService.findUpcoming();
  }
}
