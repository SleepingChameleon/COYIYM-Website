
import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../database/database.module';
import { StorageModule } from '../storage/storage.module';

import { EventPhotosController } from './event-photos.controller';
import { GalleryController } from './gallery.controller';
import { EventPhotosService } from './event-photos.service';

@Module({
  imports: [DatabaseModule, StorageModule],
  controllers: [
    EventPhotosController,
    GalleryController,
  ],
  providers: [EventPhotosService],
  exports: [EventPhotosService],
})
export class EventPhotosModule {}
