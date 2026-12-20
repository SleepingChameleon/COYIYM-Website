import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles, UserRole } from '../auth/decorators/roles.decorator';
import { CreatePostDto } from './dto/create-post.dto';
import { ReviewPostDto } from './dto/review-post.dto';
import { PostsService } from './posts.service';
import { UpdatePostDto } from './dto/update-post.dto';
import { PgIntPipe } from '../../common/pipes/pg-int.pipe';

interface AuthenticatedRequest extends Request {
  user: {
    id: number;
    fullName: string;
    email: string;
    role: UserRole;
    districtId: number | null;
  };
}

@Controller('posts')
@UseGuards(JwtAuthGuard)
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles('admin', 'contributor')
  create(@Body() dto: CreatePostDto, @Req() request: AuthenticatedRequest) {
    return this.postsService.create(dto, request.user);
  }

  @Get('mine')
  findMine(@Req() request: AuthenticatedRequest) {
    return this.postsService.findMine(request.user);
  }

  @Get('pending')
  @UseGuards(RolesGuard)
  @Roles('admin')
  findPending() {
    return this.postsService.findPending();
  }

  @Patch(':id/review')
  @UseGuards(RolesGuard)
  @Roles('admin')
  review(
    @Param('id', PgIntPipe) id: number,
    @Body() dto: ReviewPostDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.postsService.review(id, request.user.id, dto);
  }

  @Patch(':id/publish')
  @UseGuards(RolesGuard)
  @Roles('admin')
  publish(@Param('id', PgIntPipe) id: number) {
    return this.postsService.publish(id);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles('contributor')
  update(
    @Param('id', PgIntPipe) id: number,
    @Body() dto: UpdatePostDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.postsService.update(id, dto, request.user);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles('admin', 'contributor')
  remove(
    @Param('id', PgIntPipe) id: number,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.postsService.remove(id, request.user);
  }
}
