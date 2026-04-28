import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { Observable } from 'rxjs';

@Injectable()
export class AdminAuthGuard implements CanActivate {
  private readonly logger = new Logger(AdminAuthGuard.name);

  canActivate(context: ExecutionContext): boolean | Promise<boolean> | Observable<boolean> {
    const user = context.switchToHttp().getRequest().user;

    if (user && user.isAdmin === true) {
      return true; // User is admin, allow access
    } else {
      throw new BadRequestException(
        'You are not permitted to use this API; please contact customer support',
      );
    }
  }
}
