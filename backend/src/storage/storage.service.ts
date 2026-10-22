import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { fileTypeFromBuffer } from 'file-type';

@Injectable()
export class StorageService {
  private readonly supabase: SupabaseClient;
  private readonly bucket: string;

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

    await this.validateEventPhoto(file);
    const allowedTypes: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };

    const extension = allowedTypes[file.mimetype];

    if (!extension) {
      throw new BadRequestException(
        'Only JPEG, PNG, and WebP images are allowed',
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException('Image must not exceed 5 MB');
    }

    if (file.size === 0 || file.buffer.length !== file.size) {
      throw new BadRequestException('Invalid image file');
    }

    const detectedType = await fileTypeFromBuffer(file.buffer);

    if (
      !detectedType ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(detectedType.mime)
    ) {
      throw new BadRequestException(
        'Invalid image content. Only JPEG, PNG, and WebP files are allowed',
      );
    }

    if (detectedType.mime !== file.mimetype) {
      throw new BadRequestException(
        'Image content does not match the declared file type',
      );
    }

    const storagePath = `events/${eventId}/${randomUUID()}.${extension}`;

    const { error } = await this.supabase.storage
      .from(this.bucket)
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });

    if (error) {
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

  async validateEventPhoto(file: Pick<Express.Multer.File, 'buffer' | 'mimetype' | 'size'>): Promise<void> {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Image file is required');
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
  }
}
