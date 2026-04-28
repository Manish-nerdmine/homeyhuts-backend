import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { SentryExceptionCaptured } from '@sentry/nestjs';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  @SentryExceptionCaptured()
  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest();

    // Handle and format the exception response
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const message =
      exception.response?.data?.data?.status ||
      exception.response?.message ||
      exception.message ||
      'Internal server error';

    // LOG TO CONSOLE IN DEVELOPMENT
    const isProduction = process.env.ENV === 'production';
    const isDevelopment = process.env.ENV === 'development';
    const isUAT = process.env.ENV === 'uat';
    if (isDevelopment) {
      // Detailed logging in development
      console.error('\n' + '='.repeat(80));
      console.error('🔴 EXCEPTION CAUGHT');
      console.error('='.repeat(80));
      console.error('Timestamp:', new Date().toISOString());
      console.error('Method:', request.method);
      console.error('URL:', request.url);
      console.error('Status:', status);
      console.error('Message:', message);
      console.error('Exception Type:', exception.constructor.name);
      
      // Log stack trace for server errors
      if (status >= 500 && exception.stack) {
        console.error('\nStack Trace:');
        console.error(exception.stack);
      }
      
      // Log validation errors details
      if (exception.response?.message && Array.isArray(exception.response.message)) {
        console.error('\nValidation Errors:');
        exception.response.message.forEach((err: string, index: number) => {
          console.error(`  ${index + 1}. ${err}`);
        });
      }
      
      // Log full exception object for debugging
      if (status >= 500) {
        console.error('\nFull Exception Object:');
        console.error(JSON.stringify(exception, Object.getOwnPropertyNames(exception), 2));
      }
      
      console.error('='.repeat(80) + '\n');
    } else {
      // Minimal logging in production
      this.logger.error(`${request.method} ${request.url} - ${status} - ${message}`);
      if (status >= 500 && exception.stack) {
        this.logger.error(exception.stack);
      }
    }

    response.status(status).json({
      statusCode: status,
      message,
      ...(exception?.response?.data ? exception?.response?.data : {}),
    });
  }
}
