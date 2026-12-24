import {
  ConflictException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import * as argon2 from 'argon2';
import { DatabaseService } from '../../database/database.service';
import { users, districts, auditLogs } from '../../database/schema';
import { CreateUserDto } from './dto/create-user.dto';
import { AssignUserDistrictDto } from './dto/assign-user-district.dto';
import { randomBytes } from 'node:crypto';

@Injectable()
export class UsersService {
  constructor(private readonly database: DatabaseService) {}

  async create(dto: CreateUserDto, actorId: number) {
    const email = dto.email.trim().toLowerCase();

    const [existingUser] = await this.database.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingUser) {
      throw new ConflictException('An account with this email already exists.');
    }

    const passwordHash = await argon2.hash(dto.password);

    try {
      return await this.database.db.transaction(async (tx) => {
        const [createdUser] = await tx
          .insert(users)
          .values({
            fullName: dto.fullName.trim(),
            email,
            passwordHash,
            role: 'contributor',
            districtId: null,
            isActive: true,
          })
          .returning({
            id: users.id,
            fullName: users.fullName,
            email: users.email,
            role: users.role,
            isActive: users.isActive,
            createdAt: users.createdAt,
          });

        await tx.insert(auditLogs).values({
          actorId,
          action: 'user.created',
          entityType: 'user',
          entityId: createdUser.id,
          details: { role: createdUser.role },
        });

        return createdUser;
      });
    } catch (error) {
      const e = error as { code?: string; cause?: { code?: string } };
      if ((e.code ?? e.cause?.code) === '23505') {
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }
      throw error;
    }
  }

  async findAll() {
    return this.database.db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        districtId: users.districtId,
        districtName: districts.name,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .leftJoin(districts, eq(users.districtId, districts.id))
      .orderBy(users.id);
  }

  async deactivate(id: number, actorId: number) {
    const [user] = await this.database.db
      .select({ id: users.id, isActive: users.isActive, role: users.role })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    if (user.role === 'admin') {
      throw new ConflictException(
        'Administrator accounts cannot be deactivated through this endpoint.',
      );
    }

    if (!user.isActive) {
      throw new ConflictException('This account is already deactivated.');
    }

    return this.database.db.transaction(async (tx) => {
      const [updatedUser] = await tx
        .update(users)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          role: users.role,
          isActive: users.isActive,
        });

      await tx.insert(auditLogs).values({
        actorId,
        action: 'user.deactivated',
        entityType: 'user',
        entityId: id,
      });

      return updatedUser;
    });
  }

  async activate(id: number, actorId: number) {
    const [user] = await this.database.db
      .select({ id: users.id, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    if (user.isActive) {
      throw new ConflictException('This account is already active.');
    }

    return this.database.db.transaction(async (tx) => {
      const [updatedUser] = await tx
        .update(users)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          role: users.role,
          isActive: users.isActive,
        });

      await tx.insert(auditLogs).values({
        actorId,
        action: 'user.activated',
        entityType: 'user',
        entityId: id,
      });

      return updatedUser;
    });
  }

  async assignDistrict(
    userId: number,
    dto: AssignUserDistrictDto,
    actorId: number,
  ) {
    const [user] = await this.database.db
      .select({
        id: users.id,
        role: users.role,
        isActive: users.isActive,
        districtId: users.districtId,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    if (user.role !== 'contributor') {
      throw new BadRequestException(
        'Only contributor accounts can be assigned to districts.',
      );
    }

    if (!user.isActive) {
      throw new BadRequestException(
        'Cannot assign a district to a deactivated account.',
      );
    }

    const [district] = await this.database.db
      .select({ id: districts.id, name: districts.name })
      .from(districts)
      .where(eq(districts.id, dto.districtId))
      .limit(1);

    if (!district) {
      throw new NotFoundException('District not found.');
    }

    if (user.districtId === dto.districtId) {
      throw new ConflictException(
        'This contributor is already assigned to this district.',
      );
    }

    const updatedUser = await this.database.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(users)
        .set({ districtId: dto.districtId, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          role: users.role,
          districtId: users.districtId,
          isActive: users.isActive,
          updatedAt: users.updatedAt,
        });

      await tx.insert(auditLogs).values({
        actorId,
        action: 'user.district_assigned',
        entityType: 'user',
        entityId: userId,
        details: { from: user.districtId, to: dto.districtId },
      });

      return updated;
    });

    return {
      message: 'Contributor assigned to district successfully.',
      district: { id: district.id, name: district.name },
      user: updatedUser,
    };
  }

  async resetPassword(id: number, actorId: number) {
    const [user] = await this.database.db
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    if (user.role === 'admin') {
      throw new BadRequestException(
        'Only contributor passwords can be reset here. Admins change their own passwords.',
      );
    }

    const temporaryPassword = randomBytes(12).toString('base64url'); // 16 Characters, URL-safe

    const passwordHash = await argon2.hash(temporaryPassword);

    await this.database.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          passwordHash,
          passwordChangedAt: new Date(),
          mustChangePassword: true,
          updatedAt: new Date(),
          tokenVersion: sql`${users.tokenVersion} + 1`,
        })
        .where(eq(users.id, id));

      await tx
        .insert(auditLogs)
        .values({
          actorId,
          action: 'user.password_reset',
          entityType: 'user',
          entityId: id,
        });
    });

    return {
      message:
        'Temporary password set. Share it securely; the contributor must change it upon next login',
      temporaryPassword,
    };
  }
}
