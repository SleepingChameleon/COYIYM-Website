import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { desc, eq, and } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { postReviews, posts } from '../../database/schema';
import { CreatePostDto } from './dto/create-post.dto';
import { ReviewPostDto } from './dto/review-post.dto';

@Injectable()
export class PostsService {
  constructor(private readonly database: DatabaseService) {}

  async create(dto: CreatePostDto, authorId: number) {
    const slugBase = dto.title
      .trim()
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 240)
      .replace(/-+$/g, '');

    const slug = `${slugBase || 'post'}-${randomUUID().slice(0, 8)}`;

    const [createdPost] = await this.database.db
      .insert(posts)
      .values({
        title: dto.title.trim(),
        slug,
        section: dto.section.trim().toLowerCase(),
        summary: dto.summary?.trim() || null,
        body: dto.body?.trim() || null,
        authorId,
        status: 'pending',
      })
      .returning();

    return createdPost;
  }

  async findMine(authorId: number) {
    return this.database.db
      .select()
      .from(posts)
      .where(eq(posts.authorId, authorId))
      .orderBy(desc(posts.createdAt));
  }

  async findPending() {
    return this.database.db
      .select()
      .from(posts)
      .where(eq(posts.status, 'pending'))
      .orderBy(desc(posts.createdAt));
  }

  async review(postId: number, reviewerId: number, dto: ReviewPostDto) {
    const [post] = await this.database.db
      .select()
      .from(posts)
      .where(and(eq(posts.id, postId)))
      .limit(1);

    if (!post) {
      throw new NotFoundException('Post not found.');
    }

    if (post.status !== 'pending') {
      throw new BadRequestException('Only pending posts can be reviewed.');
    }

    return this.database.db.transaction(async (tx) => {
      const [updatedPost] = await tx
        .update(posts)
        .set({
          status: dto.decision,
          reviewedBy: reviewerId,
          reviewedAt: new Date(),
          publishedAt: null,
          updatedAt: new Date(),
        })
        .where(and(eq(posts.id, postId), eq(posts.status, 'pending')))
        .returning();

      if (!updatedPost) {
        throw new BadRequestException('Only pending posts can be reviewed.');
      }

      await tx.insert(postReviews).values({
        postId,
        reviewerId,
        decision: dto.decision,
        comment: dto.comment?.trim() || null,
      });

      return updatedPost;
    });
  }

  async publish(postId: number) {
    const [post] = await this.database.db
      .select()
      .from(posts)
      .where(and(eq(posts.id, postId), eq(posts.status, 'approved')))
      .limit(1);

    if (!post) {
      throw new NotFoundException('Post not found.');
    }

    if (post.status !== 'approved') {
      throw new BadRequestException('Only approved posts can be published.');
    }

    const [publishedPost] = await this.database.db
      .update(posts)
      .set({
        status: 'published',
        publishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(posts.id, postId))
      .returning();

    if (!publishedPost) {
      throw new BadRequestException('Only approved posts can be published.');
    }

    return publishedPost;
  }

  async findPublished() {
    return this.database.db
      .select()
      .from(posts)
      .where(eq(posts.status, 'published'))
      .orderBy(desc(posts.publishedAt));
  }
}
