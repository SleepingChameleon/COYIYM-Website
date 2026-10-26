import {
  BadRequestException,
  Body,
  Controller,
  Param,
  ParseIntPipe,
  Post,
  Get,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Delete,
  UploadedFiles,
} from '@nestjs/common';

import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Request } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { EventPhotosService } from './event-photos.service';

type AuthenticatedRequest = Request & {
  user: {
    id: number;
    role: string;
  };
};

@Controller('events/:eventId/photos')
export class EventPhotosController {
  constructor(private readonly eventPhotosService: EventPhotosService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
      fileFilter: (_req, file, callback) => {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

        if (!allowedTypes.includes(file.mimetype)) {
          return callback(
            new BadRequestException(
              'Only JPEG, PNG, and WebP images are allowed',
            ),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  async uploadPhoto(
    @Param('eventId', ParseIntPipe) eventId: number,
    @UploadedFile() file: Express.Multer.File,
    @Body('caption') caption: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file) {
      throw new BadRequestException('Image file is required');
    }

    return this.eventPhotosService.uploadPhoto(
      eventId,
      request.user.id,
      file,
      caption,
    );
  }

  @Get()
  async findByEvent(@Param('eventId', ParseIntPipe) eventId: number) {
    return this.eventPhotosService.findByEvent(eventId);
  }

  @Delete(':photoId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  async deletePhoto(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Param('photoId', ParseIntPipe) photoId: number,
  ) {
    return this.eventPhotosService.deletePhoto(eventId, photoId);
  }

  @Post('bulk')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 10,
      },
      fileFilter: (_req, file, callback) => {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

        if (!allowedTypes.includes(file.mimetype)) {
          return callback(
            new BadRequestException(
              'Only JPEG, PNG, and WebP images are allowed',
            ),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  async uploadMultiplePhotos(
    @Param('eventId', ParseIntPipe) eventId: number,
    @UploadedFiles() files: Express.Multer.File[],
    @Req() request: AuthenticatedRequest,
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('At least one image is required');
    }

    return this.eventPhotosService.uploadMultiplePhotos(
      eventId,
      request.user.id,
      files,
    );
  }
}
