import { Logger, type ArgumentsHost } from '@nestjs/common';
import { DrizzleQueryError } from 'drizzle-orm';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('omits submitted values from database error logs and responses', () => {
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const response = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          path: '/baptism-requests',
          originalUrl: '/baptism-requests',
        }),
        getResponse: () => response,
      }),
    } as unknown as ArgumentsHost;

    const error = new DrizzleQueryError(
      'insert into baptism_letter_requests (email) values ($1)',
      ['private-test@example.com'],
    );

    new HttpExceptionFilter().catch(error, host);

    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(
      'POST /baptism-requests - 500 - Database query failed',
    );
    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Internal server error',
      error: 'INTERNAL_SERVER_ERROR',
      timestamp: expect.any(String),
      path: '/baptism-requests',
    });
  });
});