
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from "./api/auth/auth.module";
import { UsersModule } from "./api/users/users.module";
import { PostsModule } from "./api/posts/posts.module";
import { EventsModule } from "./api/events/events.module";
import { DistrictsModule } from './api/districts/districts.module';
import { StorageModule } from './api/storage/storage.module';
import { EventPhotosModule } from './api/event-photos/event-photos.module';
import { BaptismRequestsModule } from "./api/baptism-request/baptism-request.module";
import { VisitationRequestsModule } from "./api/visitation-request/visitation-request.module";
import { RecordingsModule } from "./api/recordings/recording.module";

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
    BaptismRequestsModule,
    VisitationRequestsModule,
    RecordingsModule,
  ],
})
export class AppModule {}
