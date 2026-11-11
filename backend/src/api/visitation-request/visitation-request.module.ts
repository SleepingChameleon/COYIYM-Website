import { Module } from '@nestjs/common';
import { VisitationRequestsController } from './visitation-request.controller';
import { VisitationRequestsService } from './visitation-request.service';

@Module({
  controllers: [VisitationRequestsController],
  providers: [VisitationRequestsService],
})
export class VisitationRequestsModule {}