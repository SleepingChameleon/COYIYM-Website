
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { PostsModule } from "./posts/posts.module";
import { EventsModule } from "./events/events.module";
import { DistrictsModule } from './districts/districts.module';
import { StorageModule } from './storage/storage.module';
import { EventPhotosModule } from './event-photos/event-photos.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DatabaseModule,
    AuthModule,
    UsersModule,
    PostsModule,
    EventsModule,
    DistrictsModule,
    StorageModule,
    EventPhotosModule,
  ],
})
export class AppModule {}
