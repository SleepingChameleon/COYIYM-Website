import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { desc, eq, and, ne } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { auditLogs, postReviews, posts } from '../../database/schema';
import { CreatePostDto } from './dto/create-post.dto';
import { ReviewPostDto } from './dto/review-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';

type Actor = {
  id: number;
  role: 'admin' | 'contributor';
  districtId: number | null;
};

@Injectable()
export class PostsService {
  constructor(private readonly database: DatabaseService) {}

  async create(dto: CreatePostDto, actor: Actor) {
    if (actor.role === 'contributor' && actor.districtId === null) {
      throw new BadRequestException(
        'Contributors must be associated with a district.',
      );
    }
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
        authorId: actor.id,
        districtId: actor.districtId,
        status: 'pending',
      })
      .returning();

    return createdPost;
  }

  private async getManageablePost(postId: number, actor: Actor) {
    const [post] = await this.database.db
      .select()
      .from(posts)
      .where(and(eq(posts.id, postId), ne(posts.status, 'archived')))
      .limit(1);

    const allowed =
      post &&
      (actor.role === 'admin' ||
        (actor.districtId !== null && post.districtId === actor.districtId));

    if (!allowed)
      throw new NotFoundException('Post not found or access denied.');
    return post;
  }

  async findMine(actor: Actor) {
    const scope =
      actor.role === 'contributor' && actor.districtId !== null
        ? eq(posts.districtId, actor.districtId)
        : eq(posts.authorId, actor.id);

    return this.database.db
      .select()
      .from(posts)
      .where(and(scope, ne(posts.status, 'archived')))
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

  async update(postId: number, dto: UpdatePostDto, actor: Actor) {
    if (
      dto.title === undefined &&
      dto.section === undefined &&
      dto.summary === undefined &&
      dto.body === undefined
    ) {
      throw new BadRequestException(
        'At least one field must be provided for update.',
      );
    }

    await this.getManageablePost(postId, actor);

    const [updated] = await this.database.db
      .update(posts)
      .set({
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.section !== undefined
          ? { section: dto.section.trim().toLowerCase() }
          : {}),
        ...(dto.summary !== undefined
          ? { summary: dto.summary?.trim() || null }
          : {}),
        ...(dto.body !== undefined ? { body: dto.body?.trim() || null } : {}),
        status: 'pending',
        reviewedBy: null,
        reviewedAt: null,
        publishedAt: null,
        updatedAt: new Date(),
      })
      .where(and(eq(posts.id, postId), ne(posts.status, 'archived')))
      .returning();

    if (!updated)
      throw new NotFoundException('Post not found or access denied.');
    return updated;
  }

  async remove(postId: number, actor: Actor) {
    const post = await this.getManageablePost(postId, actor);

    await this.database.db.transaction(async (tx) => {
      await tx
        .update(posts)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(eq(posts.id, postId));

      await tx.insert(auditLogs).values({
        actorId: actor.id,
        action: 'delete_post',
        entityId: postId,
        entityType: 'post',
        details: { districtId: post.districtId, title: post.title },
      });
    });
  }
}
