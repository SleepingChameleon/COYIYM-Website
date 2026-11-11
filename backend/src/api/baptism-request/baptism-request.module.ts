import { Module } from '@nestjs/common';
import { BaptismRequestsService } from './baptism-request.service';
import { BaptismRequestsController } from './baptism-request.controller';


@Module({
  controllers: [BaptismRequestsController],
  providers: [BaptismRequestsService],
})
export class BaptismRequestsModule {}