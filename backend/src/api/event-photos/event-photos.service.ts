import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { eq, desc, and, count } from 'drizzle-orm';

import { DatabaseService } from '../../database/database.service';
import { StorageService } from '../storage/storage.service';
import { events, eventPhotos } from '../../database/schema';

@Injectable()
export class EventPhotosService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly storageService: StorageService,
  ) {}

  async uploadPhoto(
    eventId: number,
    uploadedBy: number,
    file: {
      buffer: Buffer;
      mimetype: string;
      size: number;
    },
    caption?: string,
  ) {
    // Verify that the event exists
    const [event] = await this.databaseService.db
      .select({ id: events.id })
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1);

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    // Upload image to Supabase Storage
    const { imageUrl, storagePath } =
      await this.storageService.uploadEventPhoto(eventId, file);

    try {
      // Save image metadata in PostgreSQL
      const [photo] = await this.databaseService.db
        .insert(eventPhotos)
        .values({
          eventId,
          imageUrl,
          storagePath,
          caption: caption ?? null,
          uploadedBy,
        })
        .returning();

      return photo;
    } catch {
      // Remove the uploaded image if database insertion fails
      try {
        await this.storageService.deleteEventPhoto(storagePath);
      } catch {
        // Cleanup failure should be logged in production
      }

      throw new InternalServerErrorException('Failed to save event photo');
    }
  }
  async findByEvent(eventId: number) {
    // Verify that the event exists and is published
    const [event] = await this.databaseService.db
      .select({
        id: events.id,
        status: events.status,
      })
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1);

    if (!event || event.status !== 'published') {
      throw new NotFoundException('Published event not found');
    }

    // Retrieve photos belonging to the event
    const photos = await this.databaseService.db
      .select({
        id: eventPhotos.id,
        eventId: eventPhotos.eventId,
        imageUrl: eventPhotos.imageUrl,
        caption: eventPhotos.caption,
        createdAt: eventPhotos.createdAt,
      })
      .from(eventPhotos)
      .where(eq(eventPhotos.eventId, eventId))
      .orderBy(desc(eventPhotos.createdAt), desc(eventPhotos.id));

    return photos;
  }

  async deletePhoto(eventId: number, photoId: number) {
    // 1. Find the photo and verify its event
    const [photo] = await this.databaseService.db
      .select()
      .from(eventPhotos)
      .where(and(eq(eventPhotos.id, photoId), eq(eventPhotos.eventId, eventId)))
      .limit(1);

    if (!photo) {
      throw new NotFoundException('Event photo not found');
    }

    // 2. Delete the image from Supabase Storage
    await this.storageService.deleteEventPhoto(photo.storagePath);

    // 3. Delete its metadata from PostgreSQL
    try {
      await this.databaseService.db
        .delete(eventPhotos)
        .where(eq(eventPhotos.id, photoId));
    } catch {
      throw new InternalServerErrorException(
        'Image deleted from storage, but failed to remove database record',
      );
    }

    return {
      message: 'Event photo deleted successfully',
      photoId,
      eventId,
    };
  }

  async findPublicGallery(page = 1, limit = 12, eventId?: number) {
    const offset = (page - 1) * limit;

    const conditions =
      eventId === undefined
        ? eq(events.status, 'published')
        : and(eq(events.status, 'published'), eq(events.id, eventId));

    const [totalResult] = await this.databaseService.db
      .select({ total: count() })
      .from(eventPhotos)
      .innerJoin(events, eq(eventPhotos.eventId, events.id))
      .where(conditions);

    const photos = await this.databaseService.db
      .select({
        id: eventPhotos.id,
        eventId: eventPhotos.eventId,
        imageUrl: eventPhotos.imageUrl,
        caption: eventPhotos.caption,
        createdAt: eventPhotos.createdAt,
        eventTitle: events.title,
        eventSlug: events.slug,
        eventDate: events.startsAt,
      })
      .from(eventPhotos)
      .innerJoin(events, eq(eventPhotos.eventId, events.id))
      .where(conditions)
      .orderBy(
        desc(events.startsAt),
        desc(eventPhotos.createdAt),
        desc(eventPhotos.id),
      )
      .limit(limit)
      .offset(offset);

    const total = totalResult.total;

    return {
      data: photos,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    };
  }

  async uploadMultiplePhotos(
    eventId: number,
    uploadedBy: number,
    files: Express.Multer.File[],
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('At least one image is required');
    }

    if (files.length > 10) {
      throw new BadRequestException('Maximum of 10 images per upload');
    }

    // Validate the event before uploading any files.
    const [event] = await this.databaseService.db
      .select({ id: events.id })
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1);

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    const uploadedPhotos: Array<{
      id: number;
      storagePath: string;
    }> = [];

    for (const file of files) {
        await this.storageService.validateEventPhoto(file);
    }

    try {
      for (const file of files) {
        const photo = await this.uploadPhoto(eventId, uploadedBy, file);

        uploadedPhotos.push({
          id: photo.id,
          storagePath: photo.storagePath,
        });
      }

      return {
        message: 'Photos uploaded successfully',
        eventId,
        totalUploaded: uploadedPhotos.length,
        photoIds: uploadedPhotos.map((photo) => photo.id),
      };
    } catch (error) {
      // Remove photos saved earlier in this batch.
      for (const photo of uploadedPhotos.reverse()) {
        try {
          await this.storageService.deleteEventPhoto(photo.storagePath);

          await this.databaseService.db
            .delete(eventPhotos)
            .where(eq(eventPhotos.id, photo.id));
        } catch (cleanupError) {
          console.error(`Failed to clean up photo ${photo.id}`, cleanupError);
        }
      }

      throw error;
    }
  }
}
