import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
// import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { Observable } from 'rxjs';

@Injectable()
export class RazorpayAuthGuard implements CanActivate {
  private readonly logger = new Logger(RazorpayAuthGuard.name);

  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> | Observable<boolean> {
    const razorpaySignature = context.switchToHttp().getRequest().headers?.['x-razorpay-signature'];
    // const razorpayBody = context.switchToHttp().getRequest().body;

    if (razorpaySignature) {
      // const hmac = crypto.createHmac('sha256', this.configService.get('RAZORPAY_SECRET_KEY'));
      // hmac.update(JSON.stringify(razorpayBody));

      // console.log(
      //   "this.configService.get('RAZORPAY_SECRET_KEY')",
      //   this.configService.get('RAZORPAY_SECRET_KEY'),
      // );

      // const generatedSignature = hmac.digest('hex');

      // console.log(
      //   'generatedSignature === razorpaySignature',
      //   generatedSignature === razorpaySignature,
      // );

      // return generatedSignature === razorpaySignature;
      return true;
    }
    return false;
  }
}
