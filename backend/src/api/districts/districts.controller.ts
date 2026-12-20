import {
  Body,
  Controller,
  Post,
  Get,
  UseGuards,
  Param,
  Patch,
  Req,
} from '@nestjs/common';

import { DistrictsService } from './districts.service';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateDistrictDto } from './dto/create-districts.dto';
import { UpdateDistrictDto } from './dto/update-districts.dto';
import { AssignEventDto } from '../events/dto/assign-events.dto';
import { SubmitDistrictScheduleDto } from '../events/dto/submit-district-schedule.dto';
import { ReviewDistrictScheduleDto } from './dto/review-districts.dto';
import { PgIntPipe } from '../../common/pipes/pg-int.pipe';

@Controller('districts')
export class DistrictsController {
  constructor(private readonly districtsService: DistrictsService) {}

  @Post('schedules/submit')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('contributor')
  submitDistrictSchedule(
    @Req()
    req: {
      user: {
        id: number;
        fullName: string;
        email: string;
        role: 'admin' | 'contributor';
      };
    },
    @Body() dto: SubmitDistrictScheduleDto,
  ) {
    return this.districtsService.submitDistrictSchedule(req.user.id, dto);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  create(@Body() createDistrictDto: CreateDistrictDto) {
    return this.districtsService.create(createDistrictDto);
  }

  @Get()
  findAll() {
    return this.districtsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', PgIntPipe) id: number) {
    return this.districtsService.findOne(id);
  }

  @Get(':id/events')
  findEventsByDistrict(@Param('id', PgIntPipe) id: number) {
    return this.districtsService.findEventsByDistrict(id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  update(
    @Param('id', PgIntPipe) id: number,
    @Body() updateDistrictDto: UpdateDistrictDto,
  ) {
    return this.districtsService.update(id, updateDistrictDto);
  }

  @Post(':id/events')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  assignEventToDistrict(
    @Param('id', PgIntPipe) id: number,
    @Body() dto: AssignEventDto,
  ) {
    return this.districtsService.assignEventToDistrict(id, dto);
  }

  @Get('schedules/pending')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  findPendingScheduleSubmissions() {
    return this.districtsService.findPendingScheduleSubmissions();
  }

  @Patch('schedules/:submissionId/review')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  reviewScheduleSubmission(
    @Param('submissionId', PgIntPipe) submissionId: number,
    @Body() dto: ReviewDistrictScheduleDto,
    @Req() req: { user: { id: number } },
  ) {
    return this.districtsService.reviewScheduleSubmission(
      submissionId,
      req.user.id,
      dto,
    );
  }

  @Get(':id/schedules')
  findPublishedSchedulesByDistrict(@Param('id', PgIntPipe) id: number) {
    return this.districtsService.findPublishedSchedulesByDistrict(id);
  }
}
