import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { eq, and, asc } from 'drizzle-orm';
import { randomUUID } from 'crypto';

import { DatabaseService } from '../../database/database.service';
import {
  districts,
  events,
  eventDistricts,
  users,
  districtScheduleSubmissions,
} from '../../database/schema';
import { CreateDistrictDto } from './dto/create-districts.dto';
import { UpdateDistrictDto } from './dto/update-districts.dto';
import { AssignEventDto } from '../events/dto/assign-events.dto';
import { SubmitDistrictScheduleDto } from '../events/dto/submit-district-schedule.dto';
import { ReviewDistrictScheduleDto } from './dto/review-districts.dto';

@Injectable()
export class DistrictsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async create(createDistrictDto: CreateDistrictDto) {
    const name = createDistrictDto.name.trim();

    // Convert the district name into a URL-friendly slug
    const baseSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    // Add a unique suffix to avoid duplicate slugs
    const slug = `${baseSlug}-${randomUUID().slice(0, 8)}`;

    // Check if a district with the same name already exists
    const existingDistrict = await this.databaseService.db
      .select()
      .from(districts)
      .where(eq(districts.name, name))
      .limit(1);

    if (existingDistrict.length > 0) {
      throw new ConflictException('A district with this name already exists.');
    }

    // Insert the district into PostgreSQL
    const [newDistrict] = await this.databaseService.db
      .insert(districts)
      .values({
        name,
        slug,
        description: createDistrictDto.description,
      })
      .returning();

    return newDistrict;
  }

  async findAll() {
    return this.databaseService.db
      .select()
      .from(districts)
      .orderBy(districts.name);
  }

  async findOne(id: number) {
    const [district] = await this.databaseService.db
      .select()
      .from(districts)
      .where(eq(districts.id, id))
      .limit(1);

    if (!district) {
      throw new NotFoundException('District not found.');
    }

    return district;
  }

  async update(id: number, updateDistrictDto: UpdateDistrictDto) {
    // Check whether the district exists
    const existingDistrict = await this.findOne(id);

    const updateData: {
      name?: string;
      slug?: string;
      description?: string;
    } = {};

    // Update the name if provided
    if (updateDistrictDto.name !== undefined) {
      const name = updateDistrictDto.name.trim();

      if (!name) {
        throw new BadRequestException('District name cannot be empty.');
      }

      // Only check duplicates if the name is changing
      if (name !== existingDistrict.name) {
        const [duplicateDistrict] = await this.databaseService.db
          .select()
          .from(districts)
          .where(eq(districts.name, name))
          .limit(1);

        if (duplicateDistrict) {
          throw new ConflictException(
            'A district with this name already exists.',
          );
        }

        // Generate a new slug for the updated name
        const baseSlug = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');

        updateData.name = name;
        updateData.slug = `${baseSlug}-${randomUUID().slice(0, 8)}`;
      }
    }

    // Update the description if provided
    if (updateDistrictDto.description !== undefined) {
      updateData.description = updateDistrictDto.description;
    }

    // Return the existing district if nothing changed
    if (Object.keys(updateData).length === 0) {
      return existingDistrict;
    }

    // Save changes to PostgreSQL
    const [updatedDistrict] = await this.databaseService.db
      .update(districts)
      .set(updateData)
      .where(eq(districts.id, id))
      .returning();

    if (!updatedDistrict) {
      throw new NotFoundException('District not found.');
    }

    return updatedDistrict;
  }

  async findEventsByDistrict(id: number) {
    // Step 1: Verify that the district exists
    await this.findOne(id);

    // Step 2: Retrieve published events belonging to this district
    const districtEvents = await this.databaseService.db
      .select({
        event: events,
      })
      .from(eventDistricts)
      .innerJoin(events, eq(eventDistricts.eventId, events.id))
      .where(
        and(eq(eventDistricts.districtId, id), eq(events.status, 'published')),
      )
      .orderBy(asc(events.startsAt));

    // Step 3: Return event details
    return districtEvents.map((item) => item.event);
  }

  async assignEventToDistrict(districtId: number, dto: AssignEventDto) {
    // Step 1: Check whether the district exists
    await this.findOne(districtId);

    // Step 2: Check whether the event exists
    const [event] = await this.databaseService.db
      .select()
      .from(events)
      .where(eq(events.id, dto.eventId))
      .limit(1);

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    // Step 3: Check whether the event is already assigned
    const [existingAssignment] = await this.databaseService.db
      .select()
      .from(eventDistricts)
      .where(
        and(
          eq(eventDistricts.districtId, districtId),
          eq(eventDistricts.eventId, dto.eventId),
        ),
      )
      .limit(1);

    if (existingAssignment) {
      throw new ConflictException(
        'This event is already assigned to this district.',
      );
    }

    // Step 4: Create the district-event relationship
    await this.databaseService.db.insert(eventDistricts).values({
      districtId,
      eventId: dto.eventId,
    });

    // Step 5: Return a success response
    return {
      message: 'Event assigned to district successfully.',
      districtId,
      eventId: dto.eventId,
    };
  }

  async removeEventFromDistrict(districtId: number, eventId: number) {
    // Step 1: Check whether the district exists
    await this.findOne(districtId);

    // Step 2: Remove the relationship
    const [deletedAssignment] = await this.databaseService.db
      .delete(eventDistricts)
      .where(
        and(
          eq(eventDistricts.districtId, districtId),
          eq(eventDistricts.eventId, eventId),
        ),
      )
      .returning();

    // Step 3: Check whether an assignment was removed
    if (!deletedAssignment) {
      throw new NotFoundException(
        'Event assignment not found for this district.',
      );
    }

    // Step 4: Return confirmation
    return {
      message: 'Event removed from district successfully.',
      districtId,
      eventId,
    };
  }

  async submitDistrictSchedule(userId: number, dto: SubmitDistrictScheduleDto) {
    // 1. Verify the authenticated user against PostgreSQL.
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        role: users.role,
        isActive: users.isActive,
        districtId: users.districtId,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user || !user.isActive) {
      throw new ForbiddenException('Your account is inactive or unavailable.');
    }

    if (user.role !== 'contributor') {
      throw new ForbiddenException(
        'Only district contributors can submit schedules.',
      );
    }

    if (user.districtId === null) {
      throw new ForbiddenException(
        'Your account is not assigned to a district.',
      );
    }

    // 2. Verify that the shared event exists and is published.
    const [event] = await this.databaseService.db
      .select({
        id: events.id,
        status: events.status,
        eventType: events.eventType,
      })
      .from(events)
      .where(eq(events.id, dto.eventId))
      .limit(1);

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (event.eventType !== 'church_feast') {
      throw new BadRequestException(
        'District schedules can only be submitted for church feasts.',
      );
    }

    if (event.status !== 'published') {
      throw new BadRequestException(
        'District schedules can only be submitted for published church feasts.',
      );
    }

    // 3. Validate the proposed schedule.
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    const venue = dto.venue.trim();

    if (
      !Number.isFinite(startsAt.getTime()) ||
      !Number.isFinite(endsAt.getTime()) ||
      endsAt <= startsAt
    ) {
      throw new BadRequestException(
        'The schedule end time must be later than its start time.',
      );
    }

    if (!venue) {
      throw new BadRequestException('Venue cannot be empty.');
    }

    // 4. Insert the proposed schedule.
    // The database unique index prevents duplicate pending
    // submissions, including concurrent requests.
    try {
      const [submission] = await this.databaseService.db
        .insert(districtScheduleSubmissions)
        .values({
          eventId: dto.eventId,
          districtId: user.districtId,
          startsAt,
          endsAt,
          venue,
          description: dto.description,
          submittedBy: user.id,
          status: 'pending',
        })
        .returning();

      return {
        message: 'District schedule submitted for admin review.',
        submission,
      };
    } catch (error: unknown) {
      // PostgreSQL unique_violation = 23505.
      // Some database drivers wrap the original error in "cause".
      const dbError = error as {
        code?: string;
        constraint?: string;
        cause?: {
          code?: string;
          constraint?: string;
        };
      };

      const code = dbError.code ?? dbError.cause?.code;
      const constraint = dbError.constraint ?? dbError.cause?.constraint;

      if (
        code === '23505' &&
        constraint === 'district_schedule_one_pending_idx'
      ) {
        throw new ConflictException(
          'A pending schedule already exists for this event and district.',
        );
      }

      throw error;
    }
  }

  async findPendingScheduleSubmissions() {
    return this.databaseService.db
      .select()
      .from(districtScheduleSubmissions)
      .where(eq(districtScheduleSubmissions.status, 'pending'))
      .orderBy(districtScheduleSubmissions.id);
  }

  async reviewScheduleSubmission(
    submissionId: number,
    reviewerId: number,
    dto: ReviewDistrictScheduleDto,
  ) {
    return this.databaseService.db.transaction(async (tx) => {
      const [submission] = await tx
        .update(districtScheduleSubmissions)
        .set({
          status: dto.decision,
          reviewedBy: reviewerId,
          reviewedAt: new Date(),
          reviewComment: dto.comment ?? null,
        })
        .where(
          and(
            eq(districtScheduleSubmissions.id, submissionId),
            eq(districtScheduleSubmissions.status, 'pending'),
          ),
        )
        .returning();

      if (!submission) {
        const [existing] = await tx
          .select({ id: districtScheduleSubmissions.id })
          .from(districtScheduleSubmissions)
          .where(eq(districtScheduleSubmissions.id, submissionId))
          .limit(1);

        if (!existing) {
          throw new NotFoundException(
            'District schedule submission not found.',
          );
        }

        throw new ConflictException(
          'This submission has already been reviewed.',
        );
      }

      if (dto.decision === 'approved') {
        const [eligibleEvent] = await tx
          .select({ id: events.id })
          .from(events)
          .where(
            and(
              eq(events.id, submission.eventId),
              eq(events.eventType, 'church_feast'),
              eq(events.status, 'published'),
            ),
          )
          .limit(1);

        if (!eligibleEvent) {
          throw new BadRequestException(
            'Only schedules for published church feasts can be approved.',
          );
        }
        const schedule = {
          startsAt: submission.startsAt,
          endsAt: submission.endsAt,
          venue: submission.venue,
          description: submission.description,
          status: 'published' as const,
        };

        await tx
          .insert(eventDistricts)
          .values({
            eventId: submission.eventId,
            districtId: submission.districtId,
            ...schedule,
          })
          .onConflictDoUpdate({
            target: [eventDistricts.eventId, eventDistricts.districtId],
            set: schedule,
          });
      }

      return { submission };
    });
  }

  async findPublishedSchedulesByDistrict(districtId: number) {
    await this.findOne(districtId);

    return this.databaseService.db
      .select({
        eventId: events.id,
        title: events.title,
        startsAt: eventDistricts.startsAt,
        endsAt: eventDistricts.endsAt,
        venue: eventDistricts.venue,
        description: eventDistricts.description,
      })
      .from(eventDistricts)
      .innerJoin(events, eq(eventDistricts.eventId, events.id))
      .where(
        and(
          eq(eventDistricts.districtId, districtId),
          eq(eventDistricts.status, 'published'),
          eq(events.status, 'published'),
          eq(events.eventType, 'church_feast'),
        ),
      )
      .orderBy(asc(eventDistricts.startsAt), asc(events.id));
  }
}
