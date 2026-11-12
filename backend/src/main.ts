import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import helmet from 'helmet';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const isProduction = process.env.NODE_ENV === 'production';

  app.use(
    helmet({
      strictTransportSecurity: isProduction
        ? { maxAge: 31_536_000, includeSubDomains: false }
        : false,
      contentSecurityPolicy: {
        directives: {
          upgradeInsecureRequests: isProduction ? [] : null,
        },
      },
    }),
  );

  // Global validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Global exception handling
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global HTTP request logging
  app.useGlobalInterceptors(new LoggingInterceptor());

  // Start the server after configuration
  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
