import { AbstractRepository, UserActivity, MessageTemplate } from '@app/common';
import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import * as puppeteer from 'puppeteer';
import { Injectable, Logger } from '@nestjs/common';
import { MailService, MailDataRequired } from '@sendgrid/mail';
import { SMSConfig, whatsappTemplates } from '@app/common';

import axios from 'axios';
import * as Handlebars from 'handlebars';

import { UserActivityResponseDto, MessageType } from './dto/userActivity.dto';

@Injectable()
export class MessageTemplateRepository extends AbstractRepository<MessageTemplate> {
  protected readonly logger = new Logger(MessageTemplateRepository.name);

  constructor(@InjectModel(MessageTemplate.name) MessageTemplateModel: Model<MessageTemplate>) {
    super(MessageTemplateModel);
  }

  async getAllTemplate(templateID: Types.ObjectId[]): Promise<MessageTemplate[]> {
    return await this.model.find({ _id: { $in: templateID } });
  }
}

@Injectable()
export class UsersActivityRepository extends AbstractRepository<UserActivity> {
  protected readonly logger = new Logger(UsersActivityRepository.name);
  private static readonly PDF_RENDER_TIMEOUT_MS = 15000;

  constructor(@InjectModel(UserActivity.name) UserActivityModel: Model<UserActivity>) {
    super(UserActivityModel);
  }

  private normalizeEmailRecipients(recipients: Array<string | undefined | null>): string[] {
    return [...new Set(recipients.map((email) => email?.trim()).filter(Boolean))] as string[];
  }

  private hasPdfPayload(pdfData?: Record<string, unknown>): boolean {
    if (!pdfData) {
      return false;
    }

    return Object.values(pdfData).some((value) => typeof value === 'string' && value.trim() !== '');
  }

  async renderTemplate(template: string, context: Object): Promise<string> {
    const templateProcess = Handlebars.compile(template);
    return templateProcess(context);
  }

  async getUserActivity(activityCode: string) {
    return await this.model.findOne({ code: activityCode });
  }

  async getExistingKeyValuePairs(object: Object, keys: Array<string>): Promise<any> {
    return keys.reduce((result, key) => {
      if (key in object) {
        result[key] = object[key];
      }
      return result;
    }, {});
  }
  /**
   * Original PDF generation using Puppeteer.
   * Slower but supports modern CSS/JS rendering
   */
  async generatePdf(html: string): Promise<Buffer> {
    let browser;
    try {
      const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH
        || (process.platform === 'linux' ? '/usr/bin/chromium-browser' : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined);

      console.log('Puppeteer using executable:', executablePath || 'bundled');

      browser = await puppeteer.launch({
        headless: true,
        executablePath,
        // ignoreHTTPSErrors: true,
        dumpio: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--disable-gpu',
        ],
      });
      const page = await browser.newPage();
      await page.setRequestInterception(true);
      page.on('request', (request) => {
        if (
          request.resourceType() === 'font' ||
          request.url().includes('fonts.googleapis.com') ||
          request.url().includes('fonts.gstatic.com')
        ) {
          void request.abort();
          return;
        }

        void request.continue();
      });
      page.setDefaultNavigationTimeout(UsersActivityRepository.PDF_RENDER_TIMEOUT_MS);
      await page.setContent(html, {
        waitUntil: 'domcontentloaded',
        timeout: UsersActivityRepository.PDF_RENDER_TIMEOUT_MS,
      });
      await page.emulateMediaType('screen');
      await new Promise((resolve) => setTimeout(resolve, 500));
      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '0px', right: '0px', bottom: '0px', left: '0px' },
      });

      return Buffer.from(pdfBuffer);
    } catch (error) {
      console.error('Error in generatePdf:', error);
      throw error;
    } finally {
      if (browser) {
        await browser.close();
        console.log('Browser closed successfully.');
      }
    }
  }

  /**
   * Fast PDF generation using wkhtmltopdf.
   * ~5-10x faster and lower memory than Puppeteer.
   * Use message pattern 'generatePdfFast' to call this.
   */
  async generatePdfFast(html: string): Promise<Buffer> {
    const startTime = Date.now();
    const wkhtmltopdf = require('wkhtmltopdf');
    
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];

      const stream = wkhtmltopdf(html, {
        pageSize: 'A4',
        marginTop: '0mm',
        marginBottom: '0mm',
        marginLeft: '0mm',
        marginRight: '0mm',
        encoding: 'UTF-8',
        enableLocalFileAccess: true,
        disableSmartShrinking: true, // Fix for content shrinking
        printMediaType: true,        // Use print media type
        // viewportSize: '1280x1024',   // Ensure wide viewport
        loadErrorHandling: 'ignore', // Don't fail on missing external assets
        loadMediaErrorHandling: 'ignore',

        // Add these options to fix content shrinking
        // zoomFactor: 1.0,             // Use original size (1.0 = 100%)
        minimumFontSize: 12,         // Ensure minimum font size
        noBackground: false,         // Keep background colors
        enableJavascript: true,      // Enable JavaScript for dynamic content
        javascriptDelay: 800,       // Wait 1 second for JS to render
        runInSandBox: false,         // Disable sandbox for better rendering
        noStopSlowScripts: true,     // Don't stop scripts that take too long
      });

      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('end', () => {
        console.log(`[generatePdfFast] wkhtmltopdf completed in ${Date.now() - startTime}ms`);
        resolve(Buffer.concat(chunks));
      });
      stream.on('error', (err: Error) => {
        console.error(`[generatePdfFast] Error after ${Date.now() - startTime}ms:`, err);
        reject(err);
      });
    });
  }

  async refineContextData(context, dataRequired, messageType): Promise<Array<any>> {
    // Validate all required fields exist

    let toAddress;
    let toPdf = [];
    let toSubjectContent = [];
    switch (messageType) {
      case MessageType.EMAIL:
        toAddress = ['toMail', 'toAdminMail', 'toHostMail', 'toPropertyOwnerMail', 'toGuestMail'];
        toSubjectContent = [
          'subject',
          'toHostSubject',
          'toPropertyOwnerSubject',
          'toGuestSubject',
          'toAdminSubject',
        ];
        toPdf = ['toGuestPDF', 'toOwnerPdf'];
        break;
      case MessageType.SMS:
        toAddress = ['toGuestSMSNumber'];
        break;
      case MessageType.WHATSAPP:
        toAddress = [
          'toHostWANumber',
          'toPropertyOwnerWANumber',
          'toGuestWANumber',
          'toAdminWANumber',
        ];
        break;
    }
    const refinedContextData: Object = await this.getExistingKeyValuePairs(context, dataRequired);
    let pdfData: string;
    if (toPdf.length > 0) {
      // Extract PDF data directly from context, not from refinedContextData.
      // PDF-related fields (e.g. toGuestPDF, toOwnerPdf) are treated as optional and are
      // therefore intentionally not included in dataRequired / missing-fields validation.
      pdfData = await this.getExistingKeyValuePairs(context, toPdf);
    }
    const toMail: object = await this.getExistingKeyValuePairs(refinedContextData, toAddress);
    const toSubject: object = await this.getExistingKeyValuePairs(
      refinedContextData,
      toSubjectContent,
    );
    return [refinedContextData, Object.values(toMail), Object.values(toSubject), pdfData];
  }

  async sendEmail(
    code: string,
    dataRequired: Array<string>,
    template: string,
    context: any,
  ): Promise<UserActivityResponseDto> {
    const sendgridClient = new MailService();
    sendgridClient.setApiKey(process.env.SENDGRID_API_KEY);

    const refinedData: Array<any> = await this.refineContextData(
      context,
      dataRequired,
      MessageType.EMAIL,
    );
    const data: Object = refinedData[0];
    const toMail: Array<string> = this.normalizeEmailRecipients(refinedData[1] || []);
    const pdfData = refinedData[3] as Record<string, unknown> | undefined;
    const toSubject: string = refinedData[2].length > 0 ? refinedData[2][0] : '';

    if (toMail.length === 0) {
      const response = {
        type: MessageType.EMAIL,
        code: code,
        message: 'Message sending unsuccessfull!',
        status: false,
        error: 'No email recipients resolved from context',
      };
      console.error('❌ Email skipped: no valid recipients', {
        code,
        dataRequired,
        availableRecipientFields: {
          toMail: context?.toMail,
          toHostMail: context?.toHostMail,
          toGuestMail: context?.toGuestMail,
          toPropertyOwnerMail: context?.toPropertyOwnerMail,
          toAdminMail: context?.toAdminMail,
        },
      });
      return response;
    }

    const sendEmailConfig: MailDataRequired = {
      from: context.fromMail,
      to: toMail,
      subject: await this.renderTemplate(toSubject, context),
      html: await this.renderTemplate(template, context),
      text: 'homeyhuts.com',
    };

    // Conditionally add attachment if `context.pdfData` is provided

    if (this.hasPdfPayload(pdfData)) {
      let pdfHtmlContent: string | undefined;

      // Determine which PDF content to use based on available keys
      const guestPdfHtml = pdfData?.['toGuestPDF'];
      const ownerPdfHtml = pdfData?.['toOwnerPdf'];

      if (typeof guestPdfHtml === 'string' && guestPdfHtml.trim() !== '') {
        pdfHtmlContent = guestPdfHtml; // Extract the HTML content for the guest PDF
      } else if (typeof ownerPdfHtml === 'string' && ownerPdfHtml.trim() !== '') {
        pdfHtmlContent = ownerPdfHtml; // Extract the HTML content for the owner PDF
      }

      // If we have PDF HTML content, generate and attach the PDF
      if (pdfHtmlContent) {
        console.log('pdfHtmlContent exists, length:', pdfHtmlContent?.length);
        try {
          // Generate the PDF from the extracted HTML content
          const pdfBuffer = await this.generatePdf(pdfHtmlContent);
          console.log('PDF generated successfully, buffer size:', pdfBuffer?.length);

          // Generate a clean filename using property name and current date
          const sanitizedPropertyName = (context.propertyName || 'Booking')
            .replace(/[^a-zA-Z0-9\s]/g, '')
            .replace(/\s+/g, '_')
            .substring(0, 30); // Limit length
          const dateStr = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
          
          // Attach the PDF to the email
          sendEmailConfig.attachments = [
            {
              content: pdfBuffer.toString('base64'), // Convert buffer to Base64
              filename: `${sanitizedPropertyName}_Booking_Invoice_${dateStr}.pdf`,
              type: 'application/pdf',
              disposition: 'attachment',
            },
          ];
          console.log('PDF attachment added to email config');
        } catch (error) {
          console.error('Error generating PDF:', error);
        }
      } else {
        console.log('No pdfHtmlContent found, skipping PDF attachment');
      }
    }

    let response: UserActivityResponseDto;
    await sendgridClient.send(sendEmailConfig).then(
      () => {
        response = {
          type: MessageType.EMAIL,
          code: code,
          message: 'Message send successfully!',
          status: true,
        };
        console.log('✅ Email sent successfully:', response);
      },


      (error) => {

        response = {
          type: MessageType.EMAIL,
          code: code,
          message: 'Message sending unsuccessfull!',
          status: false,
          error: error.response?.body,
        };
        console.error('❌ Error sending email:', response);
      },
    );
    console.log('response', response?.error?.errors, response);
    return response;
  }

  async sendSMS(
    code: string,
    dataRequired: Array<string>,
    template: string,
    context: any,
  ): Promise<UserActivityResponseDto> {
    let response: UserActivityResponseDto;

    const refinedData: Array<any> = await this.refineContextData(
      context,
      dataRequired,
      MessageType.SMS,
    );
    const data: Object = refinedData[0];
    const toNumber: Array<string> = refinedData[1];
    await axios
      .get(SMSConfig.url, {
        params: {
          authkey: SMSConfig.AUTH_KEY,
          mobiles: toNumber,
          message: await this.renderTemplate(template, context),
          sender: SMSConfig.SENDER, // NEW SENDER KEY
          route: SMSConfig.route,
          country: SMSConfig.countryCode,
          DLT_TE_ID: context.templateID,
        },
      })
      .then(function (data) {
        response = {
          type: MessageType.SMS,
          code: code,
          message: 'Message send successfully!',
          status: true,
        };
      })
      .catch(function (error) {
        response = {
          type: MessageType.SMS,
          code: code,
          message: 'Message sendind unsuccessfull!',
          status: false,
          error: error.response.data,
        };
      });
    return response;
  }

  async sendWhatsAppMessage(
    code: string,
    dataRequired: Array<string>,
    template: string,
    context: any,
  ): Promise<UserActivityResponseDto> {
    let response: UserActivityResponseDto;

    const refinedData: Array<any> = await this.refineContextData(
      context,
      dataRequired,
      MessageType.WHATSAPP,
    );
    const data: Object = refinedData[0];
    const toNumber: Array<string> = refinedData[1];
    
    console.log('=== [Repository] WhatsApp API Request ===');
    console.log('To Numbers:', toNumber);
    console.log('Template Name:', context.template?.name || 'NO TEMPLATE NAME');
    console.log('Template Body Params Count:', context.template?.components?.[0]?.parameters?.length || 0);
    
    // Validate phone numbers exist
    if (!toNumber || toNumber.length === 0 || toNumber.every(num => !num)) {
      console.error('⚠️ [Repository] WhatsApp SKIPPED: No phone numbers found!');
      console.error('   SOLUTION: Add "toGuestWANumber" or "toHostWANumber" to dataRequired array in MessageTemplate/UserActivity DB document');
      console.error('   Context toGuestWANumber:', context.toGuestWANumber || 'NOT IN CONTEXT');
      console.error('   Context toHostWANumber:', context.toHostWANumber || 'NOT IN CONTEXT');
      console.error('   Data Required fields:', dataRequired);
      return {
        type: MessageType.WHATSAPP,
        code: code,
        message: 'WhatsApp skipped: No phone numbers in dataRequired',
        status: false,
        error: 'Missing toGuestWANumber or toHostWANumber in dataRequired array',
      };
    }
    
    // console.log('Full Request Payload:', JSON.stringify({
    //   messaging_product: 'whatsapp',
    //   to: toNumber,
    //   type: whatsappTemplates.type,
    //   template: context.template,
    // }, null, 2).substring(0, 1500));
    
    try {
      const res = await axios.post(
        `https://graph.facebook.com/v19.0/${whatsappTemplates.whatAppConfig.phone_Id}/messages`,
        {
          messaging_product: 'whatsapp',
          to: toNumber,
          type: whatsappTemplates.type,
          template: context.template,
        },
        {
          headers: {
            Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
            'Content-Type': 'application/json',
          },
        },
      );
      console.log('✅ [Repository] WhatsApp API SUCCESS:', res.status, JSON.stringify(res.data).substring(0, 200));
      response = {
        type: MessageType.WHATSAPP,
        code: code,
        message: 'Message send successfully!',
        status: true,
      };
    } catch (error) {
      console.error('❌ [Repository] WhatsApp API ERROR:', error.response?.status, JSON.stringify(error.response?.data || error.message));
      response = {
        type: MessageType.WHATSAPP,
        code: code,
        message: 'Message send unsuccessfull!',
        status: false,
        error: error.response?.data || error.message,
      };
      return response;
    }
    return response;
  }
}
