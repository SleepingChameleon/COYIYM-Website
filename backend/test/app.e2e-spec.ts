import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { AuthService } from '../src/api/auth/auth.service';
import { JwtService } from '@nestjs/jwt';
import { JwtStrategy } from '../src/api/auth/strategies/jwt.strategy';

describe('Authentication (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AuthService)
      .useValue({
        login: () => {
          throw new UnauthorizedException('Invalid email or password');
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  it('rejects GET /auth/me without a bearer token', () => {
    return request(app.getHttpServer()).get('/auth/me').expect(401);
  });

  it('blocks the sixth login attempt from the same IP', async () => {
    const credentials = {
      email: 'rate-limit-test@example.com',
      password: 'InvalidTestPassword123!',
    };

    for (let attempt = 0; attempt < 5; attempt++) {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send(credentials)
        .expect(401);
    }

    await request(app.getHttpServer())
      .post('/auth/login')
      .send(credentials)
      .expect(429);
  });

  it('blocks the eleventh attempt for the same email across IPs', async () => {
    app.getHttpAdapter().getInstance().set('trust proxy', 'loopback');

    const credentials = {
      email: 'rate-limit-test@example.com',
      password: 'InvalidTestPassword123!',
    };

    for (let ip = 1; ip <= 10; ip++) {
      await request(app.getHttpServer())
        .post('/auth/login')
        .set('X-Forwarded-For', `192.0.2.${ip}`)
        .send(credentials)
        .expect(401);
    }

    await request(app.getHttpServer())
      .post('/auth/login')
      .set('X-Forwarded-For', '192.0.2.11')
      .send({ ...credentials, email: credentials.email.toUpperCase() })
      .expect(429);

    await request(app.getHttpServer())
      .post('/auth/login')
      .set('X-Forwarded-For', '192.0.2.11')
      .send({ ...credentials, email: 'other-test@example.com' })
      .expect(401);
  });

  it('rate-limits each public request form independently', async () => {
    const routes = ['/baptism-requests', '/visitation-requests'];

    for (const route of routes) {
      for (let attempt = 0; attempt < 5; attempt++) {
        await request(app.getHttpServer()).post(route).send({}).expect(400);
      }

      await request(app.getHttpServer()).post(route).send({}).expect(429);
    }
  });

  it('requires authentication for staff request routes', async () => {
    const routes = ['/baptism-requests', '/visitation-requests'];

    for (const route of routes) {
      await request(app.getHttpServer()).get(`${route}/pending`).expect(401);
      await request(app.getHttpServer()).patch(`${route}/1/handle`).expect(401);
      await request(app.getHttpServer()).get(`${route}/handled`).expect(401);
    }
  });

  it('blocks contributors from reading or handling staff requests', async () => {
    const contributor = {
      id: 42,
      fullName: 'Test Contributor',
      email: 'contributor-test@example.com',
      role: 'contributor' as const,
    };

    jest.spyOn(app.get(JwtStrategy), 'validate').mockResolvedValue(contributor);

    const token = await app.get(JwtService).signAsync({
      sub: contributor.id,
      email: contributor.email,
      role: contributor.role,
    });

    for (const route of ['/baptism-requests', '/visitation-requests']) {
      await request(app.getHttpServer())
        .get(`${route}/pending`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      await request(app.getHttpServer())
        .patch(`${route}/1/handle`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      await request(app.getHttpServer())
        .get(`${route}/handled`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403); // End of the test
    }
  });

  afterEach(async () => {
    await app.close();
  });
});
