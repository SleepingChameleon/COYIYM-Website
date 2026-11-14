import {
  BadRequestException,
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { visitationRequests } from '../../database/schema';
import { CreateVisitationRequestDto } from './dto/create-visitation-request.dto';
import { asc, eq, and, desc } from 'drizzle-orm';

@Injectable()
export class VisitationRequestsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async create(dto: CreateVisitationRequestDto) {
    const preferredAt = dto.preferredAt ? new Date(dto.preferredAt) : null;

    if (preferredAt && !Number.isFinite(preferredAt.getTime())) {
      throw new BadRequestException('Preferred time is invalid.');
    }

    const [request] = await this.databaseService.db
      .insert(visitationRequests)
      .values({
        fullName: dto.fullName.trim(),
        phone: dto.phone.trim(),
        email: dto.email ?? null,
        preferredAt,
        message: dto.message?.trim() || null,
      })
      .returning({
        id: visitationRequests.id,
        status: visitationRequests.status,
        createdAt: visitationRequests.createdAt,
      });

    return request;
  }

  async findPending() {
    return this.databaseService.db
      .select()
      .from(visitationRequests)
      .where(eq(visitationRequests.status, 'new'))
      .orderBy(asc(visitationRequests.createdAt), asc(visitationRequests.id));
  }

  async markHandled(id: number) {
    const [request] = await this.databaseService.db
      .update(visitationRequests)
      .set({ status: 'handled' })
      .where(
        and(
          eq(visitationRequests.id, id),
          eq(visitationRequests.status, 'new'),
        ),
      )
      .returning({
        id: visitationRequests.id,
        status: visitationRequests.status,
      });

    if (request) {
      return request;
    }

    const [existing] = await this.databaseService.db
      .select({ id: visitationRequests.id })
      .from(visitationRequests)
      .where(eq(visitationRequests.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Visitation request not found.');
    }

    throw new ConflictException(
      'Only new visitation requests can be marked handled.',
    );
  }

  async findHandled(page: number, limit: number) {
    return this.databaseService.db
      .select()
      .from(visitationRequests)
      .where(eq(visitationRequests.status, 'handled'))
      .orderBy(desc(visitationRequests.createdAt), desc(visitationRequests.id))
      .limit(limit)
      .offset((page - 1) * limit);
  }
}
