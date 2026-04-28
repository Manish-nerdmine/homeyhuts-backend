import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import * as handlebars from 'handlebars';
import { ConfigService } from '@nestjs/config';
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { DEFAULT_FROM_USER_EMAIL, SMSConfig, sendResponse } from '@app/common';
import { MailService, MailDataRequired } from '@sendgrid/mail';

import { NotifySMSDto } from './dto/notifySMS.dto';
import { NotifyEmailDto } from './dto/notifyEmail.dto';
import { NotifyWhatsappDto } from './dto/notifyWhatapp.dto';

import { UserActivityResponseDto } from './dto/userActivity.dto';

import { MessageType } from '@app/common';

import { UsersActivityRepository, MessageTemplateRepository } from './notifications.repository';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly configService: ConfigService,
    private readonly usersActivityRepository: UsersActivityRepository,
    private readonly messageTemplateRepository: MessageTemplateRepository,
  ) { }

  private loadTemplate(templateName: string): handlebars.TemplateDelegate {
    const templatesFolderPath = path.join(__dirname, './templates/email');
    const templatePath = path.join(templatesFolderPath, templateName);

    const templateSource = fs.readFileSync(templatePath, 'utf8');
    return handlebars.compile(templateSource);
  }

  /**
   * Process user activities and send messages to the user
   * @param activity - The activity to process
   * @param context - The context of the activity
   * @returns The user activity response
   */
  async userActiviesProcessor(
    activity: string,
    context: Object,
  ): Promise<UserActivityResponseDto[]> {
    const userActivity = await this.usersActivityRepository.getUserActivity(activity);

    // Check if userActivity exists
    if (!userActivity) {
      console.warn(
        `UserActivity not found for code: ${activity}. Please ensure the activity exists in the database.`,
      );
      return [];
    }

    const emailTemplates = userActivity.messages.email.map((template) => template._id);
    const smsTemplates = userActivity.messages.sms.map((template) => template._id);
    const whatsAppTemplates = userActivity.messages.whatsapp.map((template) => template._id);

    const allTemplates = await this.messageTemplateRepository.getAllTemplate(
      emailTemplates.concat(smsTemplates).concat(whatsAppTemplates),
    );

    const messageToSend = [];
    for (const template of allTemplates) {
      switch (template.type) {
        case MessageType.SMS:
          messageToSend.push(
            this.usersActivityRepository.sendSMS(
              template.code,
              template.dataRequired,
              template.templateString,
              {
                ...context,
                ...template.context,
              },
            ),
          );
          break;
        case MessageType.EMAIL:
          messageToSend.push(
            this.usersActivityRepository.sendEmail(
              template.code,
              template.dataRequired,
              template.templateString,
              {
                ...context,
                ...template.context,
              },
            ),
          );
          break;
        case MessageType.WHATSAPP:
          messageToSend.push(
            this.usersActivityRepository.sendWhatsAppMessage(
              template.code,
              template.dataRequired,
              template.templateString,
              {
                ...context,
                ...template.context,
              },
            ),
          );
          break;
      }
    }
    // console.log('Total messages to send:', messageToSend.length);
    return await Promise.all(messageToSend);
  }

  async notifyEmail({ email, data, subject, templateName, text }: NotifyEmailDto) {
    const sendgridClient = new MailService();
    sendgridClient.setApiKey(process.env.SENDGRID_API_KEY);

    const sendEmailConfig: MailDataRequired = {
      from: `${DEFAULT_FROM_USER_EMAIL}`,
      to: email,
      subject: subject,
      html: '',
      text: 'homeyhuts.com',
    };

    if (templateName) {
      const getTemplate = this.loadTemplate(templateName);
      sendEmailConfig.html = getTemplate(data);
    } else {
      sendEmailConfig.text = text;
    }

    sendgridClient.send(sendEmailConfig).then(
      () => { },
      (error) => {
        if (error.response) {
          console.error(error.response.body);
        }
        throw new InternalServerErrorException(error, error.response.body);
      },
    );
    return true;
  }

  async notifySMS({ phone, otp, type }: NotifySMSDto) {
    const message = type ? SMSConfig.loginVerification(otp) : SMSConfig.loginVerification(otp); // We Will Change the Second Condition after new Template Approval

    const response = axios.get(SMSConfig.url, {
      params: {
        authkey: SMSConfig.AUTH_KEY,
        mobiles: phone,
        message,
        sender: SMSConfig.SENDER, // NEW SENDER KEY
        route: SMSConfig.route,
        country: SMSConfig.countryCode,
        DLT_TE_ID: SMSConfig.TEMPLATEID,
      },
    });

    return sendResponse('Otp is sent');
  }

  async notifyWhatsapp({ data }: NotifyWhatsappDto) {
    const WHATSAPP_PHONE_ID = this.configService.get('WHATSAPP_PHONE_ID');
    const WHATSAPP_ACCESS_TOKEN = this.configService.get('WHATSAPP_ACCESS_TOKEN');
    const HEADERS = {
      Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    };

    try {
      const response = await axios.post(`https://graph.facebook.com/v19.0/${WHATSAPP_PHONE_ID}/messages`, data, {
        headers: HEADERS,
      });
    } catch (error) {
      console.log(`Error sending WhatsApp Message`);
    }
  }

  async generatePdf(html: string): Promise<Buffer> {
    return await this.usersActivityRepository.generatePdf(html);
  }

  async generatePdfFast(html: string): Promise<Buffer> {
    return await this.usersActivityRepository.generatePdfFast(html);
  }
}
