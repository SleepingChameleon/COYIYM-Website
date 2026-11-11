import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { fileTypeFromBuffer } from 'file-type';

export const MAX_RECORDING_AUDIO_BYTES = 8_000_000;
@Injectable()
export class StorageService {
  private readonly supabase: SupabaseClient;
  private readonly bucket: string;
  private readonly logger = new Logger(StorageService.name);
  private readonly recordingsBucket = 'Recordings';

  constructor(private readonly configService: ConfigService) {
    const supabaseUrl = this.configService.getOrThrow<string>('SUPABASE_URL');

    const supabaseKey = this.configService.getOrThrow<string>(
      'SUPABASE_SERVICE_ROLE_KEY',
    );

    this.bucket = this.configService.getOrThrow<string>(
      'SUPABASE_STORAGE_BUCKET',
    );

    this.supabase = createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  async checkConnection() {
    const { data, error } = await this.supabase.storage.getBucket(this.bucket);

    if (error) {
      throw new Error(`Supabase Storage connection failed: ${error.message}`);
    }

    return {
      connected: true,
      bucket: data.name,
      public: data.public,
      message: 'Supabase Storage connection successful',
    };
  }

  async uploadEventPhoto(
    eventId: number,
    file: Pick<Express.Multer.File, 'buffer' | 'mimetype' | 'size'>,
  ) {
    const extension = await this.validateEventPhoto(file);

    const storagePath = `events/${eventId}/${randomUUID()}.${extension}`;

    const { error } = await this.supabase.storage
      .from(this.bucket)
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });

    if (error) {
      this.logger.error(
        `Supabase photo upload failed for event ${eventId}: ${error.message}`,
      );
      throw new InternalServerErrorException('Failed to upload event photo');
    }

    const { data } = this.supabase.storage
      .from(this.bucket)
      .getPublicUrl(storagePath);

    return {
      imageUrl: data.publicUrl,
      storagePath,
    };
  }

  async deleteEventPhoto(storagePath: string) {
    const { error } = await this.supabase.storage
      .from(this.bucket)
      .remove([storagePath]);

    if (error) {
      throw new InternalServerErrorException(
        'Failed to delete event photo from storage',
      );
    }
  }

  async validateEventPhoto(
    file: Pick<Express.Multer.File, 'buffer' | 'mimetype' | 'size'>,
  ): Promise<string> {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Image file is required');
    }

    if (file.buffer.length !== file.size) {
      throw new BadRequestException('Invalid image file');
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException('Image must not exceed 5MB');
    }

    if (!allowedTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        'Only JPEG, PNG, and WebP images are allowed',
      );
    }

    const detectedType = await fileTypeFromBuffer(file.buffer);

    if (!detectedType || !allowedTypes.includes(detectedType.mime)) {
      throw new BadRequestException('Invalid image content');
    }

    if (detectedType.mime !== file.mimetype) {
      throw new BadRequestException(
        'Image content does not match its MIME type',
      );
    }

    return detectedType.ext;
  }

  async uploadRecordingAudio(
    file: Pick<Express.Multer.File, 'buffer' | 'mimetype' | 'size'>,
  ) {
    if (file.buffer.length === 0 || file.buffer.length !== file.size) {
      throw new BadRequestException('Invalid recording audio file.');
    }

    if (file.size > MAX_RECORDING_AUDIO_BYTES) {
      throw new BadRequestException('Recording audio must not exceed 8 MB.');
    }

    const detectedType = await fileTypeFromBuffer(file.buffer);

    if (
      file.mimetype !== 'audio/mpeg' ||
      detectedType?.mime !== 'audio/mpeg' ||
      detectedType.ext !== 'mp3'
    ) {
      throw new BadRequestException('Only MP3 recordings are allowed.');
    }

    const storageKey = `${randomUUID()}.mp3`;
    const { error } = await this.supabase.storage
      .from(this.recordingsBucket)
      .upload(storageKey, file.buffer, {
        contentType: 'audio/mpeg',
        upsert: false,
      });

    if (error) {
      this.logger.error(`Supabase recording upload failed: ${error.message}`);
      throw new InternalServerErrorException(
        'Failed to upload recording audio.',
      );
    }

    return {
      storageKey,
      mimeType: 'audio/mpeg',
      sizeBytes: file.size,
    };
  }

  async deleteRecordingAudio(storageKey: string): Promise<void> {
    const { error } = await this.supabase.storage
      .from(this.recordingsBucket)
      .remove([storageKey]);

    if (error) {
      throw new Error(error.message);
    }
  }

  async createRecordingPlaybackUrl(storageKey: string): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from(this.recordingsBucket)
      .createSignedUrl(storageKey, 3600);

    if (error || !data?.signedUrl) {
      this.logger.error(
        `Supabase recording playback URL failed: ${error?.message ?? 'No signed URL returned'}`,
      );
      throw new InternalServerErrorException(
        'Failed to create recording playback link.',
      );
    }

    return data.signedUrl;
  }
}
