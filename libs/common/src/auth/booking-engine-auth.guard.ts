import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Observable } from 'rxjs';

@Injectable()
export class BookingEngineAuthGuard implements CanActivate {
  private readonly logger = new Logger(BookingEngineAuthGuard.name);

  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> | Observable<boolean> {
    const request = context.switchToHttp().getRequest();
    const apiKey = request.headers?.['x-booking-engine-key'];

    this.logger.debug(`Received API key: ${apiKey ? 'present' : 'missing'}`);

    if (!apiKey) {
      this.logger.warn('Booking engine API key missing');
      throw new UnauthorizedException('API key is required');
    }

    const validApiKey = this.configService.get<string>('BOOKING_ENGINE_API_KEY');

    this.logger.debug(`Valid API key configured: ${validApiKey ? 'yes' : 'no'}`);

    if (!validApiKey) {
      this.logger.error('BOOKING_ENGINE_API_KEY not configured in environment');
      throw new UnauthorizedException('API key validation failed');
    }

    if (apiKey !== validApiKey) {
      this.logger.warn(`Invalid booking engine API key. Received length: ${apiKey.length}, Expected length: ${validApiKey.length}`);
      throw new UnauthorizedException('Invalid API key');
    }

    this.logger.debug('API key validated successfully');

    // Extract hostUserId from headers if provided
    const hostUserId = request.headers?.['x-host-user-id'];
    if (hostUserId) {
      request.hostUserId = hostUserId;
    }

    return true;
  }
}
