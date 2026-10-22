import { BadRequestException, Controller, Get, Query } from '@nestjs/common';

import { EventPhotosService } from './event-photos.service';

@Controller('event-photos')
export class GalleryController {
  constructor(private readonly eventPhotosService: EventPhotosService) {}

  @Get('gallery')
  findPublicGallery(
    @Query('page') pageQuery?: string,
    @Query('limit') limitQuery?: string,
    @Query('eventId') eventIdQuery?: string,
  ) {
    const page = pageQuery === undefined ? 1 : Number(pageQuery);
    const limit = limitQuery === undefined ? 12 : Number(limitQuery);

    if (!Number.isSafeInteger(page) || page < 1) {
      throw new BadRequestException('page must be a positive integer');
    }

    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException(
        'limit must be an integer between 1 and 50',
      );
    }

    let eventId: number | undefined;

    if (eventIdQuery !== undefined) {
      eventId = Number(eventIdQuery);

      if (
        eventIdQuery.trim() === '' ||
        !Number.isSafeInteger(eventId) ||
        eventId < 1
      ) {
        throw new BadRequestException('eventId must be a positive integer');
      }
    }

    return this.eventPhotosService.findPublicGallery(page, limit, eventId);
  }
}
