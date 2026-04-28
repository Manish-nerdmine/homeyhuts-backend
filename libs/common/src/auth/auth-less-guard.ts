import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { Observable, throwError } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { AUTH_SERVICE } from '../constants/services';
import { UserDto } from '../dto';

@Injectable()
export class FlexibleAuthGuard implements CanActivate {
  private readonly logger = new Logger(FlexibleAuthGuard.name);

  constructor(
    @Inject(AUTH_SERVICE) private readonly authClient: ClientProxy
  ) { }

  canActivate(context: ExecutionContext): boolean | Promise<boolean> | Observable<boolean> {
    const request = context.switchToHttp().getRequest();
    const passcode = request.cookies?.Authentication || request.headers?.authentication;

    // If no passcode is provided, allow unauthenticated access
    if (!passcode) {
      this.logger.log('No passcode found, proceeding as unauthenticated');
      request.user = null;  // No user, allow as unauthenticated
      return true;
    }

    // Try to authenticate if a passcode is provided
    return this.authClient
      .send<UserDto>('authenticate', {
        Authentication: passcode,
      })
      .pipe(
        tap((res) => {
          // check user access here
          context.switchToHttp().getRequest().user = res;
        }),
        map(() => true),
        catchError((err) => {
          this.logger.error(err);
          return throwError(() => new UnauthorizedException());
        }),
      );
  }
}
