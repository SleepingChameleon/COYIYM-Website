import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  UploadedFile,
  Param,
  Patch,
  UseGuards,
  Get,
  Header,
  UseInterceptors,
  Delete,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { MAX_RECORDING_AUDIO_BYTES } from '../storage/storage.service';
import { CreateRecordingDto } from './dto/create-recording.dto';
import { RecordingsService } from './recording.service';
import { PgIntPipe } from '../../common/pipes/pg-int.pipe';
import { UpdateRecordingDto } from './dto/update-recording.dto';

@Controller('recordings')
export class RecordingsController {
  constructor(private readonly recordingsService: RecordingsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: MAX_RECORDING_AUDIO_BYTES,
        files: 1,
      },
    }),
  )
  create(
    @Body() dto: CreateRecordingDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: { user: { id: number } },
  ) {
    if (!file) {
      throw new BadRequestException('Recording audio file is required.');
    }

    return this.recordingsService.create(dto, req.user.id, file);
  }

  @Patch(':id/publish')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  publish(
    @Param('id', PgIntPipe) id: number,
    @Req() req: { user: { id: number } },
  ) {
    return this.recordingsService.publish(id, req.user.id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  update(
    @Param('id', PgIntPipe) id: number,
    @Body() dto: UpdateRecordingDto,
    @Req() req: { user: { id: number } },
  ) {
    return this.recordingsService.update(id, dto, req.user.id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  archive(
    @Param('id', PgIntPipe) id: number,
    @Req() req: { user: { id: number } },
  ) {
    return this.recordingsService.archive(id, req.user.id);
  }

  @Get(':id/playback')
  @Header('Cache-Control', 'no-store')
  getPlayback(@Param('id', PgIntPipe) id: number) {
    return this.recordingsService.getPlayback(id);
  }

  @Get('public')
  findPublished() {
    return this.recordingsService.findPublished();
  }

  @Get('pending')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  findPending() {
    return this.recordingsService.findPending();
  }
}
