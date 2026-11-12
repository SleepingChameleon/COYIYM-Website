import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CreateBaptismRequestDto } from './dto/create-baptism-request.dto';
import { baptismRequests } from '../../database/schema';
import { asc, eq, and, desc } from 'drizzle-orm';

@Injectable()
export class BaptismRequestsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async create(dto: CreateBaptismRequestDto) {
    const [request] = await this.databaseService.db
      .insert(baptismRequests)
      .values({
        fullName: dto.fullName.trim(),
        email: dto.email,
        phone: dto.phone?.trim() || null,
        message: dto.message?.trim() || null,
      })
      .returning({
        id: baptismRequests.id,
        status: baptismRequests.status,
        createdAt: baptismRequests.createdAt,
      });

    return request;
  }

  async findPending() {
    return this.databaseService.db
      .select()
      .from(baptismRequests)
      .where(eq(baptismRequests.status, 'new'))
      .orderBy(asc(baptismRequests.createdAt), asc(baptismRequests.id));
  }

  async markHandled(id: number) {
    const [request] = await this.databaseService.db
      .update(baptismRequests)
      .set({ status: 'handled' })
      .where(and(eq(baptismRequests.id, id), eq(baptismRequests.status, 'new')))
      .returning({
        id: baptismRequests.id,
        status: baptismRequests.status,
      });

    if (request) {
      return request;
    }

    const [existing] = await this.databaseService.db
      .select({ id: baptismRequests.id })
      .from(baptismRequests)
      .where(eq(baptismRequests.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Baptism request not found.');
    }

    throw new ConflictException(
      'Only new baptism requests can be marked handled.',
    );
  }

  async findHandled(page: number, limit: number) {
    return this.databaseService.db
      .select()
      .from(baptismRequests)
      .where(eq(baptismRequests.status, 'handled'))
      .orderBy(desc(baptismRequests.createdAt), desc(baptismRequests.id))
      .limit(limit)
      .offset((page - 1) * limit);
  }
}
