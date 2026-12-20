import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { and, asc, desc, eq, gte, or, isNull, lt } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { events, auditLogs, users } from '../../database/schema';
import { CreateEventDto } from './dto/create-events.dto';
import { ReviewEventDto } from './dto/review-events.dto';

@Injectable()
export class EventsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async create(dto: CreateEventDto, createdBy: number) {
    // Step 1: Retrieve the authenticated user's current role.
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        role: users.role,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.id, createdBy))
      .limit(1);

    if (!user || !user.isActive) {
      throw new ForbiddenException('Your account is inactive or unavailable.');
    }

    // Step 2: Determine the requested event type.
    const eventType = dto.eventType ?? 'regular';

    // Step 3: Only administrators can create church feasts.
    if (eventType === 'church_feast' && user.role !== 'admin') {
      throw new ForbiddenException(
        'Only administrators can create church feasts.',
      );
    }

    // Step 4: Continue with existing date validation.
    const startsAt = new Date(dto.startsAt);
    const endsAt =
      dto.endsAt === undefined || dto.endsAt === null
        ? undefined
        : new Date(dto.endsAt);

    if (!Number.isFinite(startsAt.getTime())) {
      throw new BadRequestException('The event start time is invalid.');
    }

    if (
      endsAt !== undefined &&
      (!Number.isFinite(endsAt.getTime()) || endsAt <= startsAt)
    ) {
      throw new BadRequestException(
        'The event end time must be later than its start time.',
      );
    }

    const slugBase = dto.title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const slug = `${slugBase}-${randomUUID().slice(0, 8)}`;

    const [event] = await this.databaseService.db
      .insert(events)
      .values({
        title: dto.title,
        slug,
        description: dto.description,
        location: dto.location,
        startsAt,
        endsAt,
        section: dto.section,
        eventType,
        createdBy,
        status: 'pending',
      })
      .returning();

    return event;
  }

  async findMine(userId: number) {
    return this.databaseService.db
      .select()
      .from(events)
      .where(eq(events.createdBy, userId))
      .orderBy(desc(events.createdAt));
  }

  async findPending() {
    return this.databaseService.db
      .select()
      .from(events)
      .where(eq(events.status, 'pending'))
      .orderBy(asc(events.startsAt));
  }

  async review(eventId: number, reviewerId: number, dto: ReviewEventDto) {
    return this.databaseService.db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .limit(1);

      if (!event) {
        throw new NotFoundException('Event not found.');
      }

      if (event.status !== 'pending') {
        throw new BadRequestException('Only pending events can be reviewed.');
      }

      const [updatedEvent] = await tx
        .update(events)
        .set({
          status: dto.decision,
          updatedAt: new Date(),
        })
        .where(and(eq(events.id, eventId), eq(events.status, 'pending')))
        .returning();

      if (!updatedEvent) {
        throw new BadRequestException('This event has already been reviewed.');
      }

      await tx.insert(auditLogs).values({
        actorId: reviewerId,
        action: `event.${dto.decision}`,
        entityType: 'event',
        entityId: eventId,
        details: {
          previousStatus: event.status,
          newStatus: dto.decision,
          comment: dto.comment ?? null,
        },
      });

      return {
        message: `Event ${dto.decision} successfully.`,
        event: updatedEvent,
      };
    });
  }

  async publish(eventId: number, publishedBy: number) {
    return this.databaseService.db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .limit(1);

      if (!event) {
        throw new NotFoundException('Event not found.');
      }

      if (event.status !== 'approved') {
        throw new BadRequestException('Only approved events can be published.');
      }

      const [publishedEvent] = await tx
        .update(events)
        .set({
          status: 'published',
          updatedAt: new Date(),
        })
        .where(and(eq(events.id, eventId), eq(events.status, 'approved')))
        .returning();

      if (!publishedEvent) {
        throw new BadRequestException(
          "This event's status has changed. Please try again.",
        );
      }

      await tx.insert(auditLogs).values({
        actorId: publishedBy,
        action: 'event.published',
        entityType: 'event',
        entityId: eventId,
        details: {
          previousStatus: event.status,
          newStatus: 'published',
        },
      });

      return {
        message: 'Event published successfully.',
        event: publishedEvent,
      };
    });
  }

  async findPublished() {
    return this.databaseService.db
      .select()
      .from(events)
      .where(eq(events.status, 'published'))
      .orderBy(asc(events.startsAt));
  }

  async findUpcoming() {
    const now = new Date();

    return this.databaseService.db
      .select()
      .from(events)
      .where(
        and(
          eq(events.status, 'published'),
          or(
            gte(events.endsAt, now),
            and(isNull(events.endsAt), gte(events.startsAt, now)),
          ),
        ),
      )
      .orderBy(asc(events.startsAt));
  }

  async findPastEvents(year?: number) {
    const now = new Date();

    const conditions = [
      eq(events.status, 'published'),
      or(
        lt(events.endsAt, now),
        and(isNull(events.endsAt), lt(events.startsAt, now)),
      ),
    ];

    if (year !== undefined && (year < 1900 || year > 2100)) {
      throw new BadRequestException('Year must be between 1900 and 2100.');
    }

    // Filter by year if one is provided
    if (year !== undefined) {
      const startOfYear = new Date(Date.UTC(year, 0, 1));

      const startOfNextYear = new Date(Date.UTC(year + 1, 0, 1));

      conditions.push(
        gte(events.startsAt, startOfYear),
        lt(events.startsAt, startOfNextYear),
      );
    }

    return this.databaseService.db
      .select()
      .from(events)
      .where(and(...conditions))
      .orderBy(desc(events.startsAt));
  }
}
