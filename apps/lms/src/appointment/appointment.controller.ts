import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Req,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { AppointmentService } from './appointment.service';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { CurrentUser, PasscodeAuthGuard, UserDocument, ICalendyWebhook } from '@app/common';
import crypto from 'crypto';
import { LmsService } from '../lms.service';

export type LanguageType = 'en' | 'hi';

@Controller('appointment')
@ApiTags('Appointment')
export class AppointmentController {
  constructor(
    private readonly appointmentService: AppointmentService,
    private readonly lmsService: LmsService,
  ) {}

  @Post('/create-schedule-link/:lang')
  @ApiParam({ type: String, name: 'lang' })
  @UseGuards(PasscodeAuthGuard)
  async createScheduleLink(
    @CurrentUser() user: UserDocument,
    @Param() params: { lang: 'en' | 'hi' },
  ) {
    const checkUserSubscription = await this.lmsService.checkUserSubscription(user);

    const isUserSubscribed = !!checkUserSubscription;

    if (!isUserSubscribed) {
      throw new BadRequestException('You are not accessable to this API');
    }

    if (!user.isAdmin && !isUserSubscribed) {
      throw new UnauthorizedException();
    }

    return await this.appointmentService.createScheduleLink(user._id, params.lang);
  }

  @Post('/listen-calendly-event')
  @ApiBody({ type: Object })
  listenCalendlyWebhookEvent(@Body() data: ICalendyWebhook, @Req() req: any) {
    const webhookSigningKey = process.env.CALENDLY_SIGNING_KEY;
    const calendlySignature = req.get('Calendly-Webhook-Signature');

    const { t, signature } = calendlySignature.split(',').reduce(
      (acc, currentValue) => {
        const [key, value] = currentValue.split('=');

        if (key === 't') {
          acc.t = value;
        }

        if (key === 'v1') {
          acc.signature = value;
        }

        return acc;
      },
      {
        t: '',
        signature: '',
      },
    );

    if (!t || !signature) throw new Error('Invalid Signature');

    const webHookData = t + '.' + JSON.stringify(data);

    const expectedSignature = crypto
      .createHmac('sha256', webhookSigningKey)
      .update(webHookData, 'utf8')
      .digest('hex');

    if (expectedSignature !== signature) {
      throw new Error('Invalid Signature');
    }

    const threeMinutes = 180000;
    const tolerance = threeMinutes;
    const timestampMilliseconds = Number(t) * 1000;

    if (timestampMilliseconds < Date.now() - tolerance) {
      throw new Error(
        "Invalid Signature. The signature's timestamp is outside of the tolerance zone.",
      );
    }

    return this.appointmentService.listenCalendlyWebhookEvent(data);
  }

  @Get('')
  @UseGuards(PasscodeAuthGuard)
  getAllApointments(@CurrentUser() user: UserDocument) {
    return this.appointmentService.getAllApointments(user._id);
  }
}
