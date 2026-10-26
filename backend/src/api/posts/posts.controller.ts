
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
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles, UserRole } from "../auth/decorators/roles.decorator";
import { CreatePostDto } from "./dto/create-post.dto";
import { ReviewPostDto } from "./dto/review-post.dto";
import { PostsService } from "./posts.service";

interface AuthenticatedRequest extends Request {
  user: {
    id: number;
    fullName: string;
    email: string;
    role: UserRole;
  };
}

@Controller("posts")
@UseGuards(JwtAuthGuard)
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles("admin", "contributor")
  create(
    @Body() dto: CreatePostDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.postsService.create(dto, request.user.id);
  }

  @Get("mine")
  findMine(@Req() request: AuthenticatedRequest) {
    return this.postsService.findMine(request.user.id);
  }

  @Get("pending")
  @UseGuards(RolesGuard)
  @Roles("admin")
  findPending() {
    return this.postsService.findPending();
  }

  @Patch(":id/review")
  @UseGuards(RolesGuard)
  @Roles("admin")
  review(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ReviewPostDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.postsService.review(id, request.user.id, dto);
  }

  @Patch(":id/publish")
  @UseGuards(RolesGuard)
  @Roles("admin")
  publish(@Param("id", ParseIntPipe) id: number) {
   return this.postsService.publish(id);
  }
}
