
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { EventsService } from "./events.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";
import { CreateEventDto } from "./dto/create-events.dto";
import { ReviewEventDto } from "./dto/review-events.dto";

interface AuthenticatedRequest extends Request {
  user: {
    id: number;
    fullName: string;
    email: string;
    role: "admin" | "contributor";
  };
}

@Controller("events")
@UseGuards(JwtAuthGuard)
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  create(
    @Body() dto: CreateEventDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.eventsService.create(dto, req.user.id);
  }

  @Get("mine")
  findMine(@Req() req: AuthenticatedRequest) {
    return this.eventsService.findMine(req.user.id);
  }

  @Get("pending")
  @UseGuards(RolesGuard)
  @Roles("admin")
  findPending() {
    return this.eventsService.findPending();
  }

  @Patch(":id/review")
  @UseGuards(RolesGuard)
  @Roles("admin")
  review(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ReviewEventDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.eventsService.review(id, req.user.id, dto);
  }

  @Patch(":id/publish")
  @UseGuards(RolesGuard)
  @Roles("admin")
  publish(@Param("id", ParseIntPipe) id: number) {
    return this.eventsService.publish(id);
  }
}
