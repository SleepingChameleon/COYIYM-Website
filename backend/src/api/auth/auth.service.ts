import {
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { eq } from "drizzle-orm";
import * as argon2 from "argon2";
import { DatabaseService } from "../../database/database.service";
import { users } from "../../database/schema";
import { LoginDto } from "./dto/login.dto";

@Injectable()
export class AuthService {

  private readonly dummyHash = argon2.hash('timing-equalizer-password');

  constructor(
    private readonly database: DatabaseService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    
  ) {}

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const [user] = await this.database.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const hash = user?.isActive ? user.passwordHash : await this.dummyHash;
    
    const passwordMatches = await argon2.verify(hash, dto.password);

    if (!user || !user.isActive || !passwordMatches) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      accessToken,
      tokenType: "Bearer",
      expiresIn: this.configService.get<string>(
        "JWT_EXPIRES_IN",
        "15m",
      ),
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    };
  }
}