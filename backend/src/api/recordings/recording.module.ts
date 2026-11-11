import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { StorageModule } from '../storage/storage.module';
import { RecordingsController } from './recording.controller';
import { RecordingsService } from './recording.service';

@Module({
  imports: [DatabaseModule, StorageModule],
  controllers: [RecordingsController],
  providers: [RecordingsService],
})
export class RecordingsModule {}