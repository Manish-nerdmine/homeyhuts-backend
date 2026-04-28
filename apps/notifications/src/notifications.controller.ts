import { Controller, Post, Body } from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import { EventPattern, MessagePattern, Payload } from '@nestjs/microservices';
import { NotifyEmailDto } from './dto/notifyEmail.dto';
import { NotifyWhatsappDto } from './dto/notifyWhatapp.dto';
import { NotifySMSDto } from './dto/notifySMS.dto';
import { NotificationsService } from './notifications.service';

@Controller('')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @MessagePattern('triggerActivity')
  async triggerActivity(@Payload() data: { activity: string; context: Object }) {
    return await this.notificationsService.userActiviesProcessor(data.activity, data.context);
  }

  @ApiBody({})
  @Post('sendMessage')
  async login(@Body() data: { activity: string; context: Object }) {
    return await this.notificationsService.userActiviesProcessor(data.activity, data.context);
  }

  @EventPattern('notify_email')
  async notifyEmail(@Payload() data: NotifyEmailDto) {
    this.notificationsService.notifyEmail(data);
  }

  @EventPattern('notify_sms')
  async notifySMS(@Payload() data: NotifySMSDto) {
    this.notificationsService.notifySMS(data);
  }

  @EventPattern('notify_whatsapp')
  async notifyWhatsapp(@Payload() data: NotifyWhatsappDto) {
    this.notificationsService.notifyWhatsapp(data);
  }

  @MessagePattern('generatePdf')
  async generatePdf(@Payload() data: { html: string }): Promise<Buffer> {
    console.log('=== [Notifications] generatePdf message pattern received ===');
    console.log('HTML length:', data?.html?.length || 0);
    const result = await this.notificationsService.generatePdf(data.html);
    console.log('PDF generated, buffer size:', result?.length || 0);
    return result;
  }

  @MessagePattern('generatePdfFast')
  async generatePdfFast(@Payload() data: { html: string }): Promise<Buffer> {
    console.log('=== [Notifications] generatePdfFast message pattern received ===');
    console.log('HTML length:', data?.html?.length || 0);
    const result = await this.notificationsService.generatePdfFast(data.html);
    console.log('PDF generated (fast), buffer size:', result?.length || 0);
    return result;
  }
}
