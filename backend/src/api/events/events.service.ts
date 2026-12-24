import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { and, asc, desc, eq, gte, or, isNull, lt, ne } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { events, auditLogs, users } from '../../database/schema';
import { CreateEventDto } from './dto/create-events.dto';
import { ReviewEventDto } from './dto/review-events.dto';
import { UpdateEventDto } from './dto/update-events.dto';

type Actor = { id: number; role: 'admin' | 'contributor' };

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
      .where(and(eq(events.createdBy, userId), ne(events.status, 'archived')))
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

  private async getManageableEvent(eventId: number, actor: Actor) {
    const [event] = await this.databaseService.db
      .select()
      .from(events)
      .where(and(eq(events.id, eventId), ne(events.status, 'archived')))
      .limit(1);

    const allowed =
      event && (actor.role === 'admin' || event.createdBy === actor.id);

    // 404 instead of 403 so event ID can't be probed
    if (!allowed) {
      throw new NotFoundException('Event not found.');
    }

    return event;
  }

  async update(eventId: number, dto: UpdateEventDto, actor: Actor) {
    if (
      dto.title === undefined &&
      dto.description === undefined &&
      dto.location === undefined &&
      dto.location === undefined &&
      dto.startsAt === undefined &&
      dto.endsAt === undefined &&
      dto.section === undefined
    ) {
      throw new BadRequestException('Provide at least one field to update.');
    }

    const event = await this.getManageableEvent(eventId, actor);

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : event.startsAt;

    const endsAt = dto.endsAt ? new Date(dto.endsAt) : event.endsAt;

    if (!Number.isFinite(startsAt.getTime())) {
      throw new BadRequestException('The event start time is invalid');
    }

    if (endsAt && (!Number.isFinite(endsAt.getTime()) || endsAt <= startsAt)) {
      throw new BadRequestException(
        'The event end time must be later than its start time.',
      );
    }

    return this.databaseService.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(events)
        .set({
          ...(dto.title !== undefined && { title: dto.title.trim() }),
          ...(dto.description !== undefined && {
            description: dto.description,
          }),
          ...(dto.location !== undefined && { location: dto.location }),
          ...(dto.section !== undefined && { section: dto.section }),
          startsAt,
          endsAt,
          // contributor edits need re-approval; admin edits keep the status
          ...(actor.role === 'contributor' && { status: 'pending' as const }),
          updatedAt: new Date(),
        })
        .where(and(eq(events.id, eventId), ne(events.status, 'archived')))
        .returning();

      if (!updated) {
        throw new NotFoundException('Event not found.');
      }

      await tx.insert(auditLogs).values({
        actorId: actor.id,
        action: 'event.updated',
        entityType: 'event',
        entityId: eventId,
        details: {
          previousStatus: event.status,
          newStatus: updated.status,
          fields: Object.keys(dto),
        },
      });

      return updated;
    });
  }

  async remove(eventId: number, actor: Actor) {
    const event = await this.getManageableEvent(eventId, actor);

    await this.databaseService.db.transaction(async (tx) => {
      const [archived] = await tx
        .update(events)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(and(eq(events.id, eventId), ne(events.status, 'archived')))
        .returning({ id: events.id });

      if (!archived) {
        throw new NotFoundException('Event not found.');
      }

      await tx.insert(auditLogs).values({
        actorId: actor.id,
        action: 'event.archived',
        entityType: 'event',
        entityId: eventId,
        details: { previousStatus: event.status, title: event.title },
      });
    });
  }
}
