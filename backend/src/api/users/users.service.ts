import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { eq } from "drizzle-orm";
import * as argon2 from "argon2";
import { DatabaseService } from "../../database/database.service";
import { users } from "../../database/schema";
import { CreateUserDto } from "./dto/create-user.dto";

@Injectable()
export class UsersService {
  constructor(private readonly database: DatabaseService) {}

  async create(dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();

    const [existingUser] = await this.database.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingUser) {
      throw new ConflictException(
        "An account with this email already exists.",
      );
    }

    const passwordHash = await argon2.hash(dto.password);

    const [createdUser] = await this.database.db
      .insert(users)
      .values({
        fullName: dto.fullName.trim(),
        email,
        passwordHash,
        role: "contributor",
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

    return createdUser;
  }

  async findAll() {
    return this.database.db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users);
  }


  async deactivate(id: number) {
    const [user] = await this.database.db
      .select({ id: users.id, isActive: users.isActive, role: users.role })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user) {
      throw new NotFoundException("User not found.");
    }

    if (user.role === "admin") {
      throw new ConflictException(
        "Administrator accounts cannot be deactivated through this endpoint.",
      );
    }

    if (!user.isActive) {
      throw new ConflictException("This account is already deactivated.");
    }

    const [updatedUser] = await this.database.db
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

    return updatedUser;
  }

  async activate(id: number) {
    const [user] = await this.database.db
      .select({ id: users.id, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user) {
      throw new NotFoundException("User not found.");
    }

    if (user.isActive) {
      throw new ConflictException("This account is already active.");
    }

    const [updatedUser] = await this.database.db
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

    return updatedUser;
  }
}
