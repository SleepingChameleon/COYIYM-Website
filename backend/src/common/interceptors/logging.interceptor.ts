import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import type { Request, Response } from 'express';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    const method = request.method;
    const route = request.route?.path ?? request.path;
    const startTime = Date.now();

    response.once('finish', () => {
      const duration = Date.now() - startTime;

      this.logger.log(
        `${method} ${route} - ${response.statusCode} - ${duration}ms`,
      );
    });

    return next.handle();
  }
}
