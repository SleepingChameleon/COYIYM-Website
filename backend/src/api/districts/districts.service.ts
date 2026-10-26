
import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { eq, and, asc } from 'drizzle-orm';
import { randomUUID } from 'crypto';

import { DatabaseService } from '../../database/database.service';
import {
  districts,
  events,
  eventDistricts,
} from '../../database/schema';
import { CreateDistrictDto } from './dto/create-districts.dto';
import { UpdateDistrictDto } from './dto/update-districts.dto';
import { AssignEventDto } from '../events/dto/assign-events.dto';


@Injectable()
export class DistrictsService {
  constructor(
    private readonly databaseService: DatabaseService,
  ) {}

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
      throw new ConflictException(
        'A district with this name already exists.',
      );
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
      throw new NotFoundException(
        'District not found.',
      );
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
        throw new BadRequestException(
          'District name cannot be empty.',
        );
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
      .innerJoin(
        events,
        eq(eventDistricts.eventId, events.id),
      )
      .where(
        and(
          eq(eventDistricts.districtId, id),
          eq(events.status, "published"),
        ),
      )
      .orderBy(asc(events.startsAt));

    // Step 3: Return event details
    return districtEvents.map((item) => item.event);
  }

  
  async assignEventToDistrict(
    districtId: number,
    dto: AssignEventDto,
  ) {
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
    await this.databaseService.db
      .insert(eventDistricts)
      .values({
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
  
  async removeEventFromDistrict(
    districtId: number,
    eventId: number,
  ) {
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

}
