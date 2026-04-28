import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Inject,
} from '@nestjs/common';

import { PasscodeService } from '../../passcode/passcode.service';
import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { Reflector } from '@nestjs/core';
import { UsersService } from '../../users/users.service';
import { Permissions } from '@app/common';
import { Types } from 'mongoose';
@Injectable()
export class PasscodeAuthGuard implements CanActivate {
  constructor(
    private readonly passcodeService: PasscodeService,
    private readonly userService: UsersService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    private reflector: Reflector,
  ) {}

  //It will check the whole User
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const passcode = this.getPasscodeFromRequest(request);

    if (!passcode) {
      throw new UnauthorizedException();
    }

    try {
      const passcodeInfo = await this.passcodeService.getPasscodeUserId({ passcode });

      if (!passcodeInfo) {
        throw new UnauthorizedException();
      }

      const userDetails = await this.getUserDetails(passcodeInfo?.user);
      request.user = userDetails;

      return this.hasAccess(context, userDetails);
    } catch (err) {
      throw new UnauthorizedException(err);
    }
  }

  private getPasscodeFromRequest(request: any): string | undefined {
    return (
      request.Authentication ||
      request.authentication ||
      request.headers?.authentication ||
      request.headers?.Authentication
    );
  }

  private isTransientCacheError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return /LOADING|ECONNRESET|ETIMEDOUT|EAI_AGAIN|Connection is closed|NR_CLOSED/i.test(message);
  }

  private async getUserDetails(userId: Types.ObjectId): Promise<any> {
    let userDetails: any = null;

    try {
      userDetails = await this.cacheManager.get(`USER:${userId}`);
    } catch (err) {
      if (!this.isTransientCacheError(err)) throw err;
    }

    if (!userDetails) {
      userDetails = await this.userService.getUserDataForCache(userId);
      try {
        await this.cacheManager.set(`USER:${userId}`, userDetails, 604800);
      } catch (err) {
        if (!this.isTransientCacheError(err)) throw err;
      }
    }

    return userDetails;
  }

  private hasAccess(context: ExecutionContext, userDetails: any): boolean {
    const [feature, access] =
      this.reflector.get<string>(Permissions, context.getHandler())?.split(':') || [];

    if (feature && access) {
      return userDetails?.userSubType?.permissions?.some(
        (userPermission) =>
          userPermission?.permissionType?.code === feature &&
          userPermission?.permissions?.some((option) => option?.code === access),
      );
    }

    return true;
  }
}
