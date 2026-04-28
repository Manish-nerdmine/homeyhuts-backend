import {
  HostRequestFormRepository,
  HostDueRepository,
  NOTIFICATIONS_SERVICE,
  AUTH_SERVICE,
  whatsappTemplates,
  OtpType,
  UserDocument,
  pdfTemplate,
  pdfGenerator,
  PayPerBookingPlanRepository,
  SubscriptionPlanRepository,
  HostPlanSettingRepository,
  DueTypes,
  ChannelManagerPlanRepository,
} from '@app/common';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';
import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import { Injectable, Inject, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import * as handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';
import dayjs from 'dayjs';
import { HostItYourselfWebhookService } from './hostItYourself.webhook.service';
import { HostItYourselfAdminService } from './hostItYourself.admin.service';

import {
  RequestFormDto,
  RequestFormResponseDto,
  VerifyRequestFormDto,
  RequestFormDataDto,
} from './dto/hostRequestForm.dto';

@Injectable()
export class HostItYourselfUserService {
  constructor(
    @Inject('HostItYourselfRepositories')
    private readonly repositories: {
      hostRequestFormRepository: HostRequestFormRepository;
      hostDueRepository: HostDueRepository;
      payPerBookingPlanRepository: PayPerBookingPlanRepository;
      subscriptionPlanRepository: SubscriptionPlanRepository;
      hostPlanSettingRepository: HostPlanSettingRepository;
      channelManagerPlanRepository: ChannelManagerPlanRepository;
    },
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(AUTH_SERVICE) private readonly authService: ClientProxy,
    private readonly hostWebhookService: HostItYourselfWebhookService,
    private readonly hostItYourselfAdminService: HostItYourselfAdminService,
    private readonly configService: ConfigService,
    private readonly razorpayService: RazorpayService,
  ) { }

  private loadTemplate(templateName: string): Handlebars.TemplateDelegate {
    const templatesFolderPath = path.resolve(__dirname, './templates');

    const templatePath = path.join(templatesFolderPath, templateName);

    const templateSource = fs.readFileSync(templatePath, 'utf8');
    return handlebars.compile(templateSource);
  }

  async createHostRequestForm(
    user: Types.ObjectId,
    requestFormData: RequestFormDto,
  ): Promise<RequestFormResponseDto> {
    const OTP =
      this.configService.get('ENV') === 'development' || this.configService.get('ENV') === 'uat'
        ? '123456'
        : Math.floor(100000 + Math.random() * 900000).toString();
    const data = await this.repositories.hostRequestFormRepository.createHostRequestForm(
      user,
      requestFormData.planType,
      requestFormData.formData,
      {},
      OTP,
    );

    try {
      await lastValueFrom(
        this.notificationService.emit('notify_sms', {
          phone: requestFormData.formData.mobile,
          otp: OTP,
          type: OtpType.Verification,
        }),
      );
    } catch (error) {
      console.log('error', error);
    }

    return {
      id: data._id,
      planType: data.planType,
      formData: data.formData as RequestFormDataDto,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  async sendOtpFromRequestForm(phone: string) {
    const OTP =
      this.configService.get('ENV') === 'development' || this.configService.get('ENV') === 'uat'
        ? '123456'
        : Math.floor(100000 + Math.random() * 900000).toString();

    const hostRequestForm = await this.repositories.hostRequestFormRepository.getHostFromByPhone(phone, OTP);

    // Log SMS OTP notification
    try {
      await lastValueFrom(
        this.notificationService.emit('notify_sms', {
          phone: phone,
          otp: OTP,
          type: OtpType.Verification,
        }),
      );

      // Log successful SMS notification
    } catch (error) {
      console.log('error', error);

      // Log failed SMS notificatio
    }

    // Log WhatsApp OTP notification
    try {
      const notifications = this.notificationService.send('triggerActivity', {
        activity: 'OTP_SEND_USER',
        context: {
          toGuestWANumber: phone,
          template: {
            name: whatsappTemplates.otp_send_user.templateName,
            language: {
              code: whatsappTemplates.language,
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: OTP.toString(),
                  },
                ],
              },
              {
                "type": "button",
                "sub_type": "url",
                "index": "0",
                "parameters": [
                  {
                    "type": "text",
                    "text": OTP.toString()
                  }
                ]
              }
            ],
          },
        },
      });
      await lastValueFrom(notifications);

      // Log successful WhatsApp notificatio
    } catch (error) {
      console.log("error", error);

      // Log failed WhatsApp notification
    }
  }



  async verifyHostRequestForm(data: VerifyRequestFormDto) {
    const response = await this.repositories.hostRequestFormRepository.verifyHostRequestForm(
      new Types.ObjectId(data.id),
      data.otp,
    );
    if (!response) {
      throw new BadRequestException('Invalid OTP!');
    }

    try {
      const fromData = response.formData as RequestFormDataDto;
      const fullName = fromData.fullName;
      const email = fromData.email;
      const notifications = this.notificationService.send('triggerActivity', {
        activity: 'LIST_FROM_MAIL',
        context: {
          toMail: email,
          hostName: fullName,
          subject: 'Your Homeyhuts Account is Ready'
        },
      });
      await lastValueFrom(notifications);
      // Notification logging will be done after due is created in planCreate/planCreatePayPerBooking
    } catch (error) {
      console.log("error", error);
    }

    return {
      response,
    };

  }

  async updateRequestForm(
    id: Types.ObjectId,
    formData: any,
    data: { user: string | Types.ObjectId; formStatus: string; otpVerified: boolean },
  ) {
    try {
      await this.repositories.hostRequestFormRepository.updateHostRequestForm(id, {
        user: data.user instanceof Types.ObjectId ? data.user : new Types.ObjectId(data.user),
        formStatus: data.formStatus,
        otpVerified: data.otpVerified,
      });
      const response = await this.repositories.hostRequestFormRepository.getHostRequestForm(id);

      if (response.planType === 'SUBSCRIPTION') {
        await this.updateUserAsHost(response.user, response.planType);
        await this.hostItYourselfAdminService.planCreate(response.user);
      }

      if (response.planType === 'PAY_PER_BOOKING') {
        await this.updateUserAsHost(response.user, response.planType);
        await this.hostItYourselfAdminService.planCreatePayPerBooking(response.user);
      }

      return true;
    } catch (error) {
      console.log('error', error);
    }
  }

  async getOrCreateUser(phone: string, email: string, fullName: string) {
    const nameArray = fullName.split(' ');
    const firstName = nameArray[0];
    const lastName = nameArray.slice(1).join(' ');
    const userData = await lastValueFrom(
      this.authService.send('get-or-create-user', {
        phone,
        email,
        firstName,
        lastName,
        countryCode: '+91',
      }),
    );
    // if (userData.isCreated) {
    //   try {
    //     const userWelcomeEmail = this.notificationService.send('triggerActivity', {
    //       activity: 'USER_REGISTER_MAIL',
    //       context: {
    //         toMail: userData?.email,
    //         toPhone: userData?.phone,
    //         userName: `${userData.firstName}`,
    //         verificationUrl: `${this.configService.get('USER_PORTAL')}
    //         /account/profile-info`,
    //         toGuestWANumber: userData?.countryCode + userData?.phone,
    //         template: {
    //           name: whatsappTemplates.newGuestUserSignup.templateName,
    //           language: {
    //             code: whatsappTemplates.language,
    //           },
    //           components: [
    //             {
    //               type: 'body',
    //               parameters: [
    //                 {
    //                   type: 'text',
    //                   text: `${userData?.firstName}`,
    //                 },
    //                 {
    //                   type: 'text',
    //                   text: this.configService.get('USER_PORTAL'),
    //                 },
    //               ],
    //             },
    //           ],
    //         },
    //       },
    //     });
    //     await lastValueFrom(userWelcomeEmail);
    //   } catch (error) {
    //     console.error('Error sending user welcome email:', error);
    //   }
    // }
    return userData;
  }

  async getUser(phone: string, email: string) {
    return await lastValueFrom(this.authService.send('checkEmailorPhone', { phone, email }));
  }

  async createHostUser(email: string, phone: string, fullName: string, planType: string) {
    const nameParts = fullName.split(' ');
    const firstName = nameParts[0];
    const lastName = nameParts.slice(1).join(' ');
    let userData;
    try {
      userData = await lastValueFrom(
        this.authService.send('create-host-user', {
          email,
          phone,
          firstName,
          lastName,
          countryCode: '+91',
        }),
      );
      if (userData) {
        await lastValueFrom(
          this.authService.send('create-host-user', { userId: userData._id, planType: planType }),
        );
      }
      return userData;
    } catch (error) {
      console.log('error', error);
      return userData;
    }
  }

  async checkHostAlreadyRequested(user: Types.ObjectId) {
    // return (await this.repositories.hostRequestFormRepository.checkHostRequestedAlready(user))
    //   ? true
    //   : false;
    const result =
      await this.repositories.hostRequestFormRepository.checkHostRequestedAlready(user);
    console.log('result', result);
    if (result) {
      return true;
    }
    return false;
  }

  async getHostRequestForm(user: Types.ObjectId) {
    return await this.repositories.hostRequestFormRepository.getHostRequestForm(user);
  }

  async getDues(
    host: Types.ObjectId,
    page: number,
    pageSize: number,
    startDate: Date,
    endDate: Date,
    dueStatus: string,
    dueFromDate: Date,
    dueToDate: Date,
    billDate: Date,
    paymentId: string,
    paymentStatus: string,
  ) {
    return await this.repositories.hostDueRepository.getHostSpecificDueList(
      page,
      pageSize,
      startDate,
      endDate,
      host,
      dueStatus,
      dueFromDate,
      dueToDate,
      billDate,
      paymentId,
      paymentStatus,
    );
  }

  async generatePdf(
    dueId: Types.ObjectId,
    type: 'invoice' | 'receipt',
    res: any,
    user?: UserDocument,
  ) {
    const dueInfo = await this.repositories.hostDueRepository.getHostDueById(dueId);
    let htmlContent;
    if (!dueInfo) {
      throw new BadRequestException('Due not found');
    }
    let userInfo;
    try {
      userInfo = await lastValueFrom(
        this.authService.send('get-host-user-with-bank', dueInfo.host),
      );
    } catch (error) {
      console.log('Error', error);
    }
    const gstNumber = userInfo?.bankDetails?.gstNumber || '';



    const totalAmountPropertySubscription =
      Number(dueInfo.totalAmount) - Number(dueInfo.channelManagerAmount);
    const totalPropertyListCount = dueInfo.propertyListCount;
    let perListingPrice = totalAmountPropertySubscription / totalPropertyListCount;
    if (isNaN(perListingPrice)) {
      perListingPrice = 0;
    }


    if (dueInfo.propertyListCount > 0) {
      perListingPrice = totalAmountPropertySubscription / dueInfo.propertyListCount;
    } else {
      perListingPrice = 0;
    }
    if (type === 'invoice') {
      let getTemplate;
      if (dueInfo.dueType === DueTypes.CHANNEL_MANAGER_DUE) {
        getTemplate = this.loadTemplate(pdfTemplate.subscriptionInvoice);
        htmlContent = getTemplate({
          dueId: dueInfo._id,
          dueDate: dayjs(dueInfo?.dueDate).format('DD, MMM, YYYY'),
          hostName: dueInfo.hostName,
          invoiceNumber: dueInfo.invoiceId,
          receiptNumber: dueInfo.receiptId,
          propertySubscriptionAmount:
            Number(dueInfo.totalAmount) - Number(dueInfo.channelManagerAmount),
          channelManagerAmount: dueInfo.channelManagerAmount.toString(),
          channelManagerTax: dueInfo.channelManagerTax.toString(),
          invoiceDate: dayjs(dueInfo?.billDate).format('DD, MMM, YYYY'),
          amount: dueInfo.amount.toString(),
          totalAmount: dueInfo.totalAmount.toString(),
          accountId: userInfo?.user.accountId || '', // optional
          CustomerGSTIN: gstNumber || '', // optional
          planType: 'Host It Yourself-Subscription',
          billingPeriod: `${dayjs(dueInfo.dueFromDate).format('DD MMM YYYY')} - ${dayjs(dueInfo.dueToDate).format('DD MMM YYYY')}`,
          propertyListCount: dueInfo.propertyListCount,
          totalAmountPropertySubscription:
            Number(totalAmountPropertySubscription) - Number(totalPropertyListCount),
          perListingPrice: perListingPrice.toString(),
        });
      } else if (dueInfo.dueType === DueTypes.CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE) {
        getTemplate = this.loadTemplate(pdfTemplate.subscriptionInvoice);
        htmlContent = getTemplate({
          dueId: dueInfo._id,
          dueDate: dayjs(dueInfo?.dueDate).format('DD, MMM, YYYY'),
          hostName: dueInfo.hostName,
          invoiceNumber: dueInfo.invoiceId,
          receiptNumber: dueInfo.receiptId,
          propertySubscriptionAmount:
            Number(dueInfo.totalAmount) - Number(dueInfo.channelManagerAmount),
          channelManagerAmount: dueInfo.channelManagerAmount.toString(),
          channelManagerTax: dueInfo.channelManagerTax.toString(),
          invoiceDate: dayjs(dueInfo?.billDate).format('DD, MMM, YYYY'),
          amount: dueInfo.amount.toString(),
          totalAmount: dueInfo.totalAmount.toString(),
          accountId: userInfo?.user.accountId || '', // optional
          CustomerGSTIN: gstNumber || '', // optional
          planType: 'Host It Yourself-Subscription',
          billingPeriod: `${dayjs(dueInfo.dueFromDate).format('DD MMM YYYY')} - ${dayjs(dueInfo.dueToDate).format('DD MMM YYYY')}`,
          propertyListCount: dueInfo.propertyListCount,
          channelManagerCount: dueInfo.propertiesUnderChannelManager.length,
          totalAmountPropertySubscription:
            Number(totalAmountPropertySubscription) - Number(totalPropertyListCount),
          perListingPrice: perListingPrice.toString(),
        });
      } else {
        getTemplate = this.loadTemplate(pdfTemplate.subscriptionInvoice);

        htmlContent = getTemplate({
          dueId: dueInfo._id,
          dueDate: dayjs(dueInfo?.dueDate).format('DD MMM  YYYY'),
          hostName: dueInfo.hostName,
          invoiceNumber: dueInfo.invoiceId,
          receiptNumber: dueInfo.receiptId,
          invoiceDate: dayjs(dueInfo?.billDate).format('DD  MMM  YYYY'),
          amount: dueInfo.amount.toString(),
          totalAmount: dueInfo.totalAmount.toString(),
          accountId: userInfo?.user.accountId || '', // optional
          CustomerGSTIN: gstNumber || '', // optional
          planType: 'Host It Yourself-Subscription',
          billingPeriod: `${dayjs(dueInfo.dueFromDate).format('DD MMM YYYY')} - ${dayjs(dueInfo.dueToDate).format('DD MMM YYYY')}`,
          propertyListCount: dueInfo.propertiesUnderSubscription.length,
          perListingPrice: dueInfo?.totalAmount?.toString() || '',
        });
      }
    }

    // if (type === 'receipt') {
    //   let getTemplate;
    //   if (dueInfo.dueType === DueTypes.CHANNEL_MANAGER_DUE) {
    //     getTemplate = this.loadTemplate(pdfTemplate.channelManagerReceipt);
    //     htmlContent = getTemplate({
    //       dueId: dueInfo._id,
    //       dueDate: dayjs(dueInfo?.dueDate).format('DD, MMM, YYYY'),
    //       hostName: dueInfo.hostName,
    //       invoiceNumber: dueInfo.invoiceId,
    //       receiptNumber: dueInfo.receiptId,
    //       propertySubscriptionAmount:
    //         Number(dueInfo.totalAmount) - Number(dueInfo.channelManagerAmount),
    //       channelManagerAmount: dueInfo.channelManagerAmount.toString(),
    //       channelManagerTax: dueInfo.channelManagerTax.toString(),
    //       invoiceDate: dayjs(dueInfo?.billDate).format('DD, MMM, YYYY'),
    //       amount: dueInfo.amount.toString(),
    //       totalAmount: dueInfo.totalAmount.toString(),
    //       accountId: userInfo?.user.accountId || '', // optional
    //       CustomerGSTIN: gstNumber || '', // optional
    //       planType: 'Host It Yourself-Subscription',
    //       billingPeriod: `${dayjs(dueInfo.dueFromDate).format('DD MMM YYYY')} - ${dayjs(dueInfo.dueToDate).format('DD MMM YYYY')}`,
    //       propertyListCount: dueInfo.propertiesUnderSubscription.length,
    //       channelManagerCount: dueInfo.propertiesUnderChannelManager.length,
    //       totalAmountPropertySubscription:
    //         Number(totalAmountPropertySubscription) - Number(totalPropertyListCount),
    //       perListingPrice: perListingPrice.toString(),
    //       channelManagerPerListingPrice: channelManagerPerListingPrice.toString(),
    //     });
    //   } else if (dueInfo.dueType === DueTypes.CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE) {
    //     getTemplate = this.loadTemplate(pdfTemplate.subscriptionAndChannelManagerReceipt);
    //     htmlContent = getTemplate({
    //       dueId: dueInfo._id,
    //       dueDate: dayjs(dueInfo?.dueDate).format('DD MMM YYYY'),
    //       hostName: dueInfo.hostName,
    //       invoiceNumber: dueInfo.invoiceId,
    //       receiptNumber: dueInfo.receiptId,
    //       propertySubscriptionAmount:
    //         Number(dueInfo.totalAmount) - Number(dueInfo.channelManagerAmount),
    //       channelManagerAmount: Number(dueInfo.channelManagerAmount),
    //       channelManagerTax: dueInfo.channelManagerTax.toString(),
    //       invoiceDate: dayjs(dueInfo?.billDate).format('DD MMM YYYY'),
    //       amount: dueInfo.amount.toString(),
    //       totalAmount: dueInfo.totalAmount.toString(),
    //       accountId: userInfo?.user.accountId || '', // optional
    //       CustomerGSTIN: gstNumber || '', // optional
    //       planType: 'Host It Yourself-Subscription And Channel Manager',
    //       billingPeriod: `${dayjs(dueInfo.dueFromDate).format('DD MMM YYYY')} - ${dayjs(dueInfo.dueToDate).format('DD MMM YYYY')}`,
    //       propertyListCount: dueInfo.propertyListCount,
    //       channelManagerCount: dueInfo.propertiesUnderChannelManager.length,
    //       totalAmountPropertySubscription:
    //         Number(totalAmountPropertySubscription),
    //       perListingPrice: perListingPrice.toString(),
    //       channelManagerPerListingPrice: channelManagerPerListingPrice.toString(),
    //     });

    //   } else {
    //     getTemplate = this.loadTemplate(pdfTemplate.subscriptionReceipt);
    //     htmlContent = getTemplate({
    //       hostName: dueInfo.hostName,
    //       receiptNumber: dueInfo.receiptId,
    //       invoiceDate: dayjs(dueInfo?.updatedAt).format('DD, MMM, YYYY'),
    //       amount: dueInfo.amount.toString(),
    //       dueDate: dayjs(dueInfo?.dueDate).format('DD, MMM, YYYY'),
    //       totalAmount: dueInfo.totalAmount.toString(),
    //       accountId: userInfo?.user.accountId || '', // optional
    //       CustomerGSTIN: gstNumber || '', // optional
    //       planType: 'Host It Yourself-Subscription',
    //       billingPeriod: `${dayjs(dueInfo.dueFromDate).format('DD MMM YYYY')} - ${dayjs(dueInfo.dueToDate).format('DD MMM YYYY')}`,
    //       propertyListCount: dueInfo.propertiesUnderSubscription.length,
    //       perListingPrice: dueInfo?.totalAmount?.toString() || '',
    //       totalAmountPaid: dueInfo?.totalAmount?.toString() || '',
    //       // paymentMethod: dueInfo?.paymentData?.payment?.entity?.method || '',
    //       paymentDate: dayjs(dueInfo?.paymentDate).format('DD, MMM, YYYY HH , MM'),
    //       dueAmount: dueInfo?.amount.toString(),
    //     });
    //   }
    // }
    if (res) {
      await pdfGenerator(htmlContent, res);
    } else {
      throw new BadRequestException('Unable to generate PDF');
    }
  }

  /**
   * Download PDF directly - optimized version using wkhtmltopdf via notification service.
   * ~5-10x faster than the HTML response approach.
   */
  async downloadPdf(
    dueId: Types.ObjectId,
    type: 'invoice' | 'receipt',
    res: any,
    user?: UserDocument,
  ) {
    const startTime = Date.now();

    // Build HTML content using the same template logic
    const htmlContent = await this.buildInvoiceHtml(dueId, type, user);
    // return htmlContent;
    // Generate PDF via notification service using fast wkhtmltopdf method
    const pdfResponse = await lastValueFrom(
      this.notificationService.send('generatePdfFast', { html: htmlContent }),
    );

    // Handle Buffer from microservice response (TCP serializes buffers)
    let pdfBuffer: Buffer;
    if (Buffer.isBuffer(pdfResponse)) {
      pdfBuffer = pdfResponse;
    } else if (pdfResponse?.type === 'Buffer' && Array.isArray(pdfResponse?.data)) {
      pdfBuffer = Buffer.from(pdfResponse.data);
    } else {
      throw new InternalServerErrorException('Failed to generate PDF');
    }

    console.log(`[downloadPdf] Completed in ${Date.now() - startTime}ms`);

    // Get due info for filename
    const dueInfo = await this.repositories.hostDueRepository.getHostDueById(dueId);
    const filename = `${type}-${dueInfo?.invoiceId || dueId}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  }

  /**
   * Build invoice/receipt HTML content - extracted from generatePdf for reuse.
   */
  private async buildInvoiceHtml(
    dueId: Types.ObjectId,
    type: 'invoice' | 'receipt',
    user?: UserDocument,
  ): Promise<string> {
    console.log('=== [buildInvoiceHtml] Starting ===');
    console.log('dueId:', dueId);
    console.log('type:', type);

    const dueInfo = await this.repositories.hostDueRepository.getHostDueById(dueId);
    if (!dueInfo) {
      throw new BadRequestException('Due not found');
    }
    console.log('=== [buildInvoiceHtml] dueInfo ===');
    console.log('hostName:', dueInfo.hostName);
    console.log('invoiceId:', dueInfo.invoiceId);
    console.log('dueType:', dueInfo.dueType);
    console.log('totalAmount:', dueInfo.totalAmount);
    console.log('propertyListCount:', dueInfo.propertyListCount);

    let userInfo;
    try {
      userInfo = await lastValueFrom(
        this.authService.send('get-host-user-with-bank', dueInfo.host),
      );
    } catch (error) {
      console.log('Error fetching user info:', error);
    }
    console.log('=== [buildInvoiceHtml] userInfo ===');
    console.log('accountId:', userInfo?.user?.accountId);
    console.log('gstNumber:', userInfo?.bankDetails?.gstNumber);

    const gstNumber = userInfo?.bankDetails?.gstNumber || '';

    const totalAmountPropertySubscription =
      Number(dueInfo.totalAmount) - Number(dueInfo.channelManagerAmount);
    const totalPropertyListCount = dueInfo.propertyListCount;
    let perListingPrice = totalAmountPropertySubscription / totalPropertyListCount;
    if (isNaN(perListingPrice)) {
      perListingPrice = 0;
    }

    if (dueInfo.propertyListCount > 0) {
      perListingPrice = totalAmountPropertySubscription / dueInfo.propertyListCount;
    } else {
      perListingPrice = 0;
    }

    let htmlContent: string;

    if (type === 'invoice') {
      let getTemplate;
      if (dueInfo.dueType === DueTypes.CHANNEL_MANAGER_DUE) {
        getTemplate = this.loadTemplate(pdfTemplate.subscriptionInvoice);
        htmlContent = getTemplate({
          dueId: dueInfo._id,
          dueDate: dayjs(dueInfo?.dueDate).format('DD, MMM, YYYY'),
          hostName: dueInfo.hostName,
          invoiceNumber: dueInfo.invoiceId,
          receiptNumber: dueInfo.receiptId,
          propertySubscriptionAmount:
            Number(dueInfo.totalAmount) - Number(dueInfo.channelManagerAmount),
          channelManagerAmount: dueInfo.channelManagerAmount.toString(),
          channelManagerTax: dueInfo.channelManagerTax.toString(),
          invoiceDate: dayjs(dueInfo?.billDate).format('DD, MMM, YYYY'),
          amount: dueInfo.amount.toString(),
          totalAmount: dueInfo.totalAmount.toString(),
          accountId: userInfo?.user.accountId || '',
          CustomerGSTIN: gstNumber || '',
          planType: 'Host It Yourself-Subscription',
          billingPeriod: `${dayjs(dueInfo.dueFromDate).format('DD MMM YYYY')} - ${dayjs(dueInfo.dueToDate).format('DD MMM YYYY')}`,
          propertyListCount: dueInfo.propertyListCount,
          totalAmountPropertySubscription:
            Number(totalAmountPropertySubscription) - Number(totalPropertyListCount),
          perListingPrice: perListingPrice.toString(),
        });
      } else if (dueInfo.dueType === DueTypes.CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE) {
        getTemplate = this.loadTemplate(pdfTemplate.subscriptionInvoice);
        htmlContent = getTemplate({
          dueId: dueInfo._id,
          dueDate: dayjs(dueInfo?.dueDate).format('DD, MMM, YYYY'),
          hostName: dueInfo.hostName,
          invoiceNumber: dueInfo.invoiceId,
          receiptNumber: dueInfo.receiptId,
          propertySubscriptionAmount:
            Number(dueInfo.totalAmount) - Number(dueInfo.channelManagerAmount),
          channelManagerAmount: dueInfo.channelManagerAmount.toString(),
          channelManagerTax: dueInfo.channelManagerTax.toString(),
          invoiceDate: dayjs(dueInfo?.billDate).format('DD, MMM, YYYY'),
          amount: dueInfo.amount.toString(),
          totalAmount: dueInfo.totalAmount.toString(),
          accountId: userInfo?.user.accountId || '',
          CustomerGSTIN: gstNumber || '',
          planType: 'Host It Yourself-Subscription',
          billingPeriod: `${dayjs(dueInfo.dueFromDate).format('DD MMM YYYY')} - ${dayjs(dueInfo.dueToDate).format('DD MMM YYYY')}`,
          propertyListCount: dueInfo.propertyListCount,
          channelManagerCount: dueInfo.propertiesUnderChannelManager.length,
          totalAmountPropertySubscription:
            Number(totalAmountPropertySubscription) - Number(totalPropertyListCount),
          perListingPrice: perListingPrice.toString(),
        });
      } else {
        getTemplate = this.loadTemplate(pdfTemplate.subscriptionInvoice);
        htmlContent = getTemplate({
          dueId: dueInfo._id,
          dueDate: dayjs(dueInfo?.dueDate).format('DD MMM  YYYY'),
          hostName: dueInfo.hostName,
          invoiceNumber: dueInfo.invoiceId,
          receiptNumber: dueInfo.receiptId,
          invoiceDate: dayjs(dueInfo?.billDate).format('DD  MMM  YYYY'),
          amount: dueInfo.amount.toString(),
          totalAmount: dueInfo.totalAmount.toString(),
          accountId: userInfo?.user.accountId || '',
          CustomerGSTIN: gstNumber || '',
          planType: 'Host It Yourself-Subscription',
          billingPeriod: `${dayjs(dueInfo.dueFromDate).format('DD MMM YYYY')} - ${dayjs(dueInfo.dueToDate).format('DD MMM YYYY')}`,
          propertyListCount: dueInfo.propertiesUnderSubscription.length,
          perListingPrice: dueInfo?.totalAmount?.toString() || '',
        });
      }
    } else {
      // For receipt type - currently same as invoice, can be extended
      const getTemplate = this.loadTemplate(pdfTemplate.subscriptionInvoice);
      htmlContent = getTemplate({
        dueId: dueInfo._id,
        dueDate: dayjs(dueInfo?.dueDate).format('DD MMM YYYY'),
        hostName: dueInfo.hostName,
        invoiceNumber: dueInfo.invoiceId,
        receiptNumber: dueInfo.receiptId,
        invoiceDate: dayjs(dueInfo?.billDate).format('DD MMM YYYY'),
        amount: dueInfo.amount.toString(),
        totalAmount: dueInfo.totalAmount.toString(),
        accountId: userInfo?.user.accountId || '',
        CustomerGSTIN: gstNumber || '',
        planType: 'Host It Yourself-Subscription',
        billingPeriod: `${dayjs(dueInfo.dueFromDate).format('DD MMM YYYY')} - ${dayjs(dueInfo.dueToDate).format('DD MMM YYYY')}`,
        propertyListCount: dueInfo.propertiesUnderSubscription?.length || 0,
        perListingPrice: dueInfo?.totalAmount?.toString() || '',
      });
    }

    console.log('=== [buildInvoiceHtml] HTML generated, length:', htmlContent.length, '===');
    return htmlContent;
  }

  async getPlanType(userId: Types.ObjectId) {
    const hostData = await lastValueFrom(this.authService.send('get-host-by-user', userId));
    if (!hostData) {
      return {
        hostData: hostData?.planType,
        isChannelManagerActive: false,
        user: userId,
      };
    }
    const hostPlanSetting =
      await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(hostData._id);
    if (hostPlanSetting) {
      return {
        hostData: hostData?.planType,
        isChannelManagerActive: false,
        user: userId,
      };
    }
    return {
      hostData: hostData?.planType,
      isChannelManagerActive: false,
      user: userId,
    };
  }

  async getDefaultPlan(planType: string) {
    if (planType === 'SUBSCRIPTION') {
      return await this.repositories.subscriptionPlanRepository.getDefaultPlan();
    }

    if (planType === 'PAY_PER_BOOKING') {
      return await this.repositories.payPerBookingPlanRepository.getDefaultPlan();
    }

    if (planType === 'CHANNEL_MANAGER') {
      return await this.repositories.channelManagerPlanRepository.getDefaultPlan();
    }

    return {};
  }

  async checkChannelManagerPurchased(host: Types.ObjectId) {
    return await this.repositories.hostPlanSettingRepository.checkChannelManagerPurchased(host);
  }

  async checkUserHaveChannelManager(userId: Types.ObjectId) {
    let hostData;
    try {
      try {
        hostData = await lastValueFrom(this.authService.send('get-host-by-user', userId));
      } catch (error) {
        console.log('error', error);
        return {
          isChannelManagerActive: false,
        };
      }
      if (!hostData) {
        return {
          isChannelManagerActive: false,
        };
      }
      const hostPlanSetting =
        await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(hostData._id);
      if (!hostPlanSetting || !hostPlanSetting.channelManagerAsPlans) {
        return {
          isChannelManagerActive: false,
        };
      }
      if (hostPlanSetting && hostPlanSetting.channelManagerAsPlans) {
        return {
          isChannelManagerActive: true,
        };
      }
      return {
        isChannelManagerActive: false,
      };
    } catch (error) {
      console.log('error', error);
      return {
        isChannelManagerActive: false,
      };
    }
  }

  async checkUserHaveChannelManagerPlanType(userId: Types.ObjectId[], hostId: Types.ObjectId[]) {
    const hostPlanSetting =
      await this.repositories.hostPlanSettingRepository.checkChannelManagerPurchase(hostId);

    // Get host data for each user to map userId to hostId
    const hostDataPromises = userId.map((id) =>
      lastValueFrom(this.authService.send('get-host-by-user', id)),
    );
    const hostDataArray = await Promise.all(hostDataPromises);

    return {
      data: userId.map((id, index) => {
        const userHostId = hostDataArray[index]?._id;
        const planSetting = Array.isArray(hostPlanSetting)
          ? hostPlanSetting.find((setting) => setting.hostId.toString() === userHostId?.toString())
          : null;

        return {
          userId: id,
          isChannelManagerActive: planSetting ? planSetting.hasChannelManager : false,
        };
      }),
    };
  }

  async isPropertyOwner(userId: Types.ObjectId) {
    const userSubType = await lastValueFrom(this.authService.send('is-property-owner', userId));
    return userSubType;
  }

  async getHostRequestFormEmailAndPhone(email: string, phone: string) {
    const hostRequestForm =
      await this.repositories.hostRequestFormRepository.getHostRequestFormEmailAndPhone(
        email,
        phone,
      );
    if (hostRequestForm) {
      return true;
    }
    return false;
  }

  async getHostRequestFormEmailAndPhoneByUserId(email: string, phone: string) {
    const hostRequestForm =
      await this.repositories.hostRequestFormRepository.getHostRequestFormEmailAndPhone(
        email,
        phone,
      );
    return hostRequestForm;
  }

  async updateUserAsHost(_id: Types.ObjectId, planType: string) {
    const hostUserSubType = await lastValueFrom(
      this.authService.send('get-host-user-sub-type', {}),
    );
    await lastValueFrom(this.authService.send('update-host-user', { _id, planType }));
    return await lastValueFrom(
      this.authService.send('update-user-role', {
        _id,
        userSubTypeId: hostUserSubType._id,
        userType: hostUserSubType.userType,
      }),
    );
  }

  async sendOtpToHost(phone: string) {

    try {
      await lastValueFrom(
        this.authService.send('send-otp', {
          phone: phone,
          type: OtpType.Login,
          isEmailOrPhone: false,
        }),
      );
    } catch (error) {
      console.log('error', error);
    }
  }

  async userRequestedChannelManager(user: UserDocument) {
    try {
      const userCompletedRequestForm = this.notificationService.send('triggerActivity', {
        activity: 'CHANNEL_MANAGER_REQUESTED',
        context: {
          toMail: user.email,
          name: user.firstName,
          phone: user.phone,
          email: user.email,
        },
      });
      await lastValueFrom(userCompletedRequestForm);
    } catch (error) {
      console.log('error', error);
    }
    return {
      message: 'Channel manager requested successfully',
    }
  }

  async getHostPlanSettingByRequestFormId(hostRequestFormId: Types.ObjectId) {
    return await this.repositories.hostPlanSettingRepository.getHostPlanSetting(hostRequestFormId);
  }

  async updateHostPlanSetting(hostPlanSettingId: Types.ObjectId, data: any) {
    return await this.repositories.hostPlanSettingRepository.updateHostPlanSettingRazorpayCustomer(hostPlanSettingId, data);
  }

  async getHostRequestFormByUserIdAndPlanType(id: Types.ObjectId, planType: string) {
    return await this.repositories.hostRequestFormRepository.getHostRequestFormByUserIdAndPlanType(id, planType);
  }

  async updateHostRequestFormByUserId(userId: Types.ObjectId, data: any) {
    console.log('data', data);
    return await this.repositories.hostRequestFormRepository.updateHostRequestFormByUserId(userId, data);
  }

  async createPaymentLink(userId: Types.ObjectId, dueId?: string) {
    return await this.hostItYourselfAdminService.createPaymentLinkForExistingUser(userId, dueId);
  }

  async toggleAutoPay(userId: Types.ObjectId, enabled: boolean) {
    const host = await this.hostWebhookService.getHost(userId);
    if (!host) {
      throw new BadRequestException('Host not found');
    }

    const hostPlanSetting = await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(host._id);
    if (!hostPlanSetting) {
      throw new BadRequestException('Plan setting not found');
    }

    if (enabled) {
      // Check if user has a valid mandate
      const hasValidMandate = hostPlanSetting.razorpaySubscriptionStatus === 'active' ||
        hostPlanSetting.razorpaySubscriptionStatus === 'authenticated' ||
        (hostPlanSetting.razorpayTokenAndPayments && hostPlanSetting.razorpayTokenAndPayments.some(t => t.tokenId));

      if (!hasValidMandate) {
        // Generate setup link if no valid mandate exists
        const setupLinkData = await this.hostItYourselfAdminService.createPaymentLinkForExistingUser(userId);

        return {
          message: 'Auto-pay setup required',
          isAutoPayEnabled: false,
          setupLink: setupLinkData.paymentLink,
          requiresSetup: true
        };
      }
    }

    await this.repositories.hostPlanSettingRepository.updateHostPlanSettingRazorpayCustomer(
      hostPlanSetting._id,
      { isAutoPayEnabled: enabled }
    );

    return {
      message: `Auto-pay ${enabled ? 'enabled' : 'disabled'} successfully`,
      isAutoPayEnabled: enabled,
      requiresSetup: false
    };
  }

  async payDue(dueId: string) {
    

    const due = await this.repositories.hostDueRepository.getHostDueById(new Types.ObjectId(dueId));
    if (!due) {
      throw new BadRequestException('Due not found');
    }


    if (due.dueStatus === 'PAID') {
      throw new BadRequestException('Due is already paid');
    }

    // Check if link already exists and is not expired
    if (due.paymentLink) {
      const paymentData = (due.paymentData as any) || {};
      let isValid = true;

      if (paymentData.status === 'expired' || paymentData.status === 'cancelled') {
        isValid = false;
      }

      if (isValid && paymentData.created_at) {
        const createdAt = new Date(paymentData.created_at * 1000);
        const expiryDate = new Date(createdAt);
        expiryDate.setDate(expiryDate.getDate() + 15); // 15 days validity

        if (new Date() > expiryDate) {
          isValid = false;
        }
      } else if (paymentData.expire_by) {
        const expireBy = new Date(paymentData.expire_by * 1000);
        if (new Date() > expireBy) {
          isValid = false;
        }
      }

      if (isValid) {
        return {
          paymentLink: due.paymentLink,
          paymentLinkId: due.razorpayPaymentLinkId,
          amount: due.totalAmount,
          message: 'Existing valid payment link returned'
        };
      }
      console.log('Existing link for due is expired or invalid. Status:', paymentData.status);
    }

    // Create Razorpay Link
    const paymentLink = await this.razorpayService.createStandardPaymentLink({
      amount: Number(due.totalAmount),
      customer: {
        name: due.hostName,
        email: due.hostEmail,
        contact: due.hostPhone,
      },
      orderId: `${due._id}_${Date.now()}`,
      callbackUrl: `${this.configService.get('USER_PORTAL')}/host-it-yourself/dashboard`,
      description: `Payment for invoice ${due.invoiceId}`,
      notes: {
        dueId: due._id.toString(),
        type: 'MANUAL_DUE_PAYMENT',
      },
    });

    // Save the new link to the due
    await this.repositories.hostDueRepository.updateHostDue(
      due._id,
      'PENDING',
      paymentLink.id,
      new Date(),
      paymentLink,
      paymentLink.status,
      paymentLink.short_url,
      paymentLink.id,
    );

    return {
      paymentLink: paymentLink.short_url,
      paymentLinkId: paymentLink.id,
      amount: due.totalAmount,
      message: 'Payment link created successfully'
    };
  }

   async updatePropertyListCountForHost(
      hostId: Types.ObjectId,
      activePropertyCount: number
    ) {
      return await this.repositories.hostDueRepository.updatePropertyListCountForHost(
        hostId,
        activePropertyCount
      );
    }
}
