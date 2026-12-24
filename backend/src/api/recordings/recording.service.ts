import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  ConflictException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../database/database.service';
import { media, recordings, auditLogs } from '../../database/schema';
import { StorageService } from '../storage/storage.service';
import { CreateRecordingDto } from './dto/create-recording.dto';
import { asc, eq, and, desc, ne } from 'drizzle-orm';
import { UpdateRecordingDto } from './dto/update-recording.dto';

@Injectable()
export class RecordingsService {
  private readonly logger = new Logger(RecordingsService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly storageService: StorageService,
  ) {}

  async create(
    dto: CreateRecordingDto,
    createdBy: number,
    file: Pick<Express.Multer.File, 'buffer' | 'mimetype' | 'size'>,
  ) {
    const recordedAt = dto.recordedAt ? new Date(dto.recordedAt) : null;

    if (recordedAt && !Number.isFinite(recordedAt.getTime())) {
      throw new BadRequestException('Recording time is invalid.');
    }

    const title = dto.title.trim();
    const slugBase = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const slug = `${slugBase || 'recording'}-${randomUUID().slice(0, 8)}`;
    const audio = await this.storageService.uploadRecordingAudio(file);

    try {
      return await this.databaseService.db.transaction(async (tx) => {
        const [audioMedia] = await tx
          .insert(media)
          .values({
            type: 'audio',
            section: 'recordings',
            storageKey: audio.storageKey,
            mimeType: audio.mimeType,
            sizeBytes: audio.sizeBytes,
            uploadedBy: createdBy,
          })
          .returning({ id: media.id });

        const [recording] = await tx
          .insert(recordings)
          .values({
            title,
            slug,
            description: dto.description?.trim() || null,
            audioMediaId: audioMedia.id,
            recordedAt,
            createdBy,
          })
          .returning({
            id: recordings.id,
            title: recordings.title,
            slug: recordings.slug,
            status: recordings.status,
            createdAt: recordings.createdAt,
          });

        await tx.insert(auditLogs).values({
          actorId: createdBy,
          action: 'recording.created',
          entityType: 'recording',
          entityId: recording.id,
        });

        return recording;
      });
    } catch {
      try {
        await this.storageService.deleteRecordingAudio(audio.storageKey);
      } catch {
        this.logger.error(
          `Failed to clean up recording audio ${audio.storageKey}.`,
        );
      }

      throw new InternalServerErrorException('Failed to save recording.');
    }
  }

  async publish(id: number, actorId: number) {
    return this.databaseService.db.transaction(async (tx) => {
      const [recording] = await tx
        .update(recordings)
        .set({ status: 'published', updatedAt: new Date() })
        .where(and(eq(recordings.id, id), eq(recordings.status, 'pending')))
        .returning({
          id: recordings.id,
          audioMediaId: recordings.audioMediaId,
          status: recordings.status,
        });

      if (!recording) {
        const [existing] = await tx
          .select({ id: recordings.id })
          .from(recordings)
          .where(eq(recordings.id, id))
          .limit(1);

        if (!existing) {
          throw new NotFoundException('Recording not found.');
        }

        throw new ConflictException(
          'Only pending recordings can be published.',
        );
      }

      const [audio] = await tx
        .update(media)
        .set({ status: 'published' })
        .where(
          and(
            eq(media.id, recording.audioMediaId),
            eq(media.type, 'audio'),
            eq(media.status, 'pending'),
          ),
        )
        .returning({ id: media.id });

      if (!audio) {
        throw new ConflictException('Recording audio is not pending.');
      }

      await tx.insert(auditLogs).values({
        actorId,
        action: 'recording.published',
        entityType: 'recording',
        entityId: id,
      });

      return { id: recording.id, status: recording.status };
    });
  }

  async getPlayback(id: number) {
    const [recording] = await this.databaseService.db
      .select({
        id: recordings.id,
        storageKey: media.storageKey,
      })
      .from(recordings)
      .innerJoin(media, eq(recordings.audioMediaId, media.id))
      .where(
        and(
          eq(recordings.id, id),
          eq(recordings.status, 'published'),
          eq(media.type, 'audio'),
          eq(media.section, 'recordings'),
          eq(media.status, 'published'),
        ),
      )
      .limit(1);

    if (!recording) {
      throw new NotFoundException('Published recording not found.');
    }

    const audioUrl = await this.storageService.createRecordingPlaybackUrl(
      recording.storageKey,
    );

    return { id: recording.id, audioUrl };
  }

  async findPublished() {
    return this.databaseService.db
      .select({
        id: recordings.id,
        title: recordings.title,
        slug: recordings.slug,
        description: recordings.description,
        recordedAt: recordings.recordedAt,
      })
      .from(recordings)
      .innerJoin(media, eq(recordings.audioMediaId, media.id))
      .where(
        and(
          eq(recordings.status, 'published'),
          eq(media.type, 'audio'),
          eq(media.section, 'recordings'),
          eq(media.status, 'published'),
        ),
      )
      .orderBy(desc(recordings.createdAt), desc(recordings.id));
  }

  async findPending() {
    return this.databaseService.db
      .select({
        id: recordings.id,
        title: recordings.title,
        status: recordings.status,
        createdAt: recordings.createdAt,
      })
      .from(recordings)
      .where(eq(recordings.status, 'pending'))
      .orderBy(asc(recordings.createdAt), asc(recordings.id));
  }

  async update(id: number, dto: UpdateRecordingDto, actorId: number) {
    if (
      dto.title === undefined &&
      dto.description === undefined &&
      dto.recordedAt === undefined
    ) {
      throw new BadRequestException('Provide at least one field to update.');
    }

    const recordedAt = dto.recordedAt ? new Date(dto.recordedAt) : undefined;

    if (recordedAt && !Number.isFinite(recordedAt.getTime())) {
      throw new BadRequestException('Recording time is invalid.');
    }

    return this.databaseService.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(recordings)
        .set({
          ...(dto.title !== undefined && { title: dto.title.trim() }),
          ...(dto.description !== undefined && {
            description: dto.description.trim() || null,
          }),
          ...(recordedAt !== undefined && { recordedAt }),
          updatedAt: new Date(),
        })
        .where(and(eq(recordings.id, id), ne(recordings.status, 'archived')))
        .returning({
          id: recordings.id,
          title: recordings.title,
          slug: recordings.slug,
          description: recordings.description,
          recordedAt: recordings.recordedAt,
          status: recordings.status,
        });

      if (!updated) {
        throw new NotFoundException('Recording not found.');
      }

      await tx.insert(auditLogs).values({
        actorId,
        action: 'recording.updated',
        entityType: 'recording',
        entityId: id,
        details: { fields: Object.keys(dto) },
      });

      return updated;
    });
  }

  async archive(id: number, actorId: number) {
    await this.databaseService.db.transaction(async (tx) => {
      const [recording] = await tx
        .update(recordings)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(and(eq(recordings.id, id), ne(recordings.status, 'archived')))
        .returning({
          id: recordings.id,
          audioMediaId: recordings.audioMediaId,
        });

      if (!recording) {
        throw new NotFoundException('Recording not found.');
      }

      await tx
        .update(media)
        .set({ status: 'archived' })
        .where(eq(media.id, recording.audioMediaId));

      await tx
        .insert(auditLogs)
        .values({
          actorId,
          action: 'recording.archived',
          entityType: 'recording',
          entityId: id,
        });
    });
  }
}
