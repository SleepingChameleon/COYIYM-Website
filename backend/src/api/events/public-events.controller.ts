
import { Controller, Get } from "@nestjs/common";
import { EventsService } from "./events.service";

@Controller("events")
export class PublicEventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get("public")
  findPublished() {
    return this.eventsService.findPublished();
  }
}
