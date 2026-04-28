import {
  Controller,
  Post,
  Body,
  UseGuards,
  Get,
  Query,
  BadRequestException,
  Param,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  PasscodeAuthGuard,
  UserDocument,
  RequestFormStatus,
  UPIAutoPayLimit,
  UPIAutoPayPaymentMethod,
  UPIAutoPayFrequency,
} from '@app/common';
import { Response } from 'express';
import { Types } from 'mongoose';

import { HostItYourselfUserService } from './hostItYourself.user.service';
import { HostItYourselfAdminService } from './hostItYourself.admin.service';
import { HostItYourselfWebhookService } from './hostItYourself.webhook.service';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';

import {
  RequestFormDto,
  VerifyRequestFormDto,
  RequestFormResponseDto,
  VerifyRequestFormResponseDto,
  GeneratePdfDto,
  RequestFormDataDtoForHostUser,
  RequestFormDataDto,
  PayDueDto,
  ToggleAutoPayDto,
  CreatePaymentLinkDto,
} from './dto';
import { MessagePattern } from '@nestjs/microservices';

const V1_APIS = 'v1';

@ApiTags('USER')
@Controller()
export class HostItYourselfUserController {
  constructor(
    private readonly hostItYourselfService: HostItYourselfUserService,
    private readonly hostItYourselfAdminService: HostItYourselfAdminService,
    private readonly hostItYourselfWebhookService: HostItYourselfWebhookService,
  ) { }

  @Post(`${V1_APIS}/request-host-it-yourself/`)
  async requestHostItYourself(
    @CurrentUser() user: UserDocument,
    @Body() requestFormData: RequestFormDto,
  ): Promise<RequestFormResponseDto> {
    let userAlreadyRequested = false;
    const checkFromAlreadyRequested = await this.hostItYourselfService.getHostRequestFormEmailAndPhone(requestFormData.formData.email, requestFormData.formData.mobile);
    if (checkFromAlreadyRequested) {
      throw new BadRequestException(
        'Form already submitted. For help, contact Homeyhuts Support: 906-3433-171',
      );
    }

    if (!user) {

      user = await this.hostItYourselfService.getUser(
        requestFormData.formData.mobile,
        requestFormData.formData.email,
      );
    }

    userAlreadyRequested = await this.hostItYourselfService.checkHostAlreadyRequested(user?._id);
    if (!user || !userAlreadyRequested) {
      return await this.hostItYourselfService.createHostRequestForm(user?._id, requestFormData);
    }
    throw new BadRequestException(
      'Form already submitted. For help, contact Homeyhuts Support: 906-3433-171',
    );
  }

  @Post(`${V1_APIS}/create-host-user/`)
  async createHostUser(@CurrentUser() user: UserDocument, @Body() requestFormData: RequestFormDataDtoForHostUser) {
    try {
      const checkFromAlreadyRequested = await this.hostItYourselfService.getHostRequestFormEmailAndPhone(requestFormData.formData.email, requestFormData.formData.mobile);
      const hostRequestFormResponse = await this.hostItYourselfService.getHostRequestFormEmailAndPhoneByUserId(requestFormData.formData.email, requestFormData.formData.mobile);

      let userData = null;
      userData = await this.hostItYourselfService.getUser(
        requestFormData.formData.mobile,
        requestFormData.formData.email,
      );
      if (userData) {
        const isPropertyOwner = await this.hostItYourselfService.isPropertyOwner(userData?.userSubType);
        if (isPropertyOwner) {
          return {
            message: 'You already have “Property Owner” role assigned, please contact Homeyhuts Support to continue. (WhatsApp link for +91-906-3433-171) ',
            isPropertyOwner: true,
          };
        }
        if (userData?.userSubType?.code === 'HHHost') {
          await this.hostItYourselfService.sendOtpToHost(requestFormData.formData.mobile);
          return {
            message: 'OTP sent to your mobile number',
            user: userData,
          };
        }
        if (!checkFromAlreadyRequested) {
          // Convert RequestFormDataDtoForHostUser to RequestFormDto
          const convertedRequestFormData: RequestFormDto = {
            planType: requestFormData.planType,
            formData: {
              fullName: requestFormData.formData.fullName,
              mobile: requestFormData.formData.mobile,
              email: requestFormData.formData.email,
              isChannelmanagerIncluded: requestFormData.formData.isChannelmanagerIncluded,
            } as RequestFormDataDto,
          };
          const hostRequestForm = await this.hostItYourselfService.createHostRequestForm(userData?._id, convertedRequestFormData);
          await this.hostItYourselfService.sendOtpFromRequestForm(requestFormData.formData.mobile);
          return {
            userAlreadyRequested: true,
            user: userData,
            id: hostRequestForm.id,
            message: 'OTP sent to your mobile number',
          };

        } else {

          if (hostRequestFormResponse && hostRequestFormResponse.planType !== requestFormData.planType) {
            await this.hostItYourselfService.getHostRequestFormByUserIdAndPlanType(hostRequestFormResponse._id, requestFormData.planType);
          }
          await this.hostItYourselfService.sendOtpFromRequestForm(requestFormData.formData.mobile);
          return {
            userAlreadyRequested: true,
            user: userData,
            id: hostRequestFormResponse._id,
          };
        }
      }


      // if user already requested and form is verified then return the user data
      if (checkFromAlreadyRequested) {
        const hostRequestForm = await this.hostItYourselfService.getHostRequestFormEmailAndPhoneByUserId(requestFormData.formData.email, requestFormData.formData.mobile);
        if (hostRequestForm.formStatus === RequestFormStatus.INITIATED) {
          await this.hostItYourselfService.sendOtpFromRequestForm(requestFormData.formData.mobile);
          return {
            hostRequestForm: hostRequestForm.formStatus,
            id: hostRequestForm._id,
            message: 'OTP sent to your mobile number',
            user: {
              _id: userData?._id,
              role: userData?.userSubType?.name,
              email: userData?.email,
              phone: userData?.phone,
              fullName: userData?.fullName,
              isChannelmanagerIncluded: userData?.isChannelmanagerIncluded,
            },
          };
        }

        return {
          userAlreadyRequested: true,
          hostRequestForm: hostRequestForm.formStatus,
          user: userData,
        };
      }

      // If no user data or no existing request, create new user and request
      if (!userData || !checkFromAlreadyRequested) {
        userData = await this.hostItYourselfService.getOrCreateUser(
          requestFormData.formData.mobile,
          requestFormData.formData.email,
          requestFormData.formData.fullName,
        );

        // Convert RequestFormDataDtoForHostUser to RequestFormDto
        const convertedRequestFormData: RequestFormDto = {
          planType: requestFormData.planType,
          formData: {
            fullName: requestFormData.formData.fullName,
            mobile: requestFormData.formData.mobile,
            email: requestFormData.formData.email,
            isChannelmanagerIncluded: requestFormData.formData.isChannelmanagerIncluded,
          } as RequestFormDataDto,
        };
        return await this.hostItYourselfService.createHostRequestForm(userData?._id, convertedRequestFormData);
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  @Post(`${V1_APIS}/verify-requested-host-it-yourself/`)
  async verifyRequestedHostItYourself(
    @Body() RequestFormData: VerifyRequestFormDto,
  ): Promise<VerifyRequestFormResponseDto> {
    let userData = null;
    const userRequestedForm =
      await this.hostItYourselfService.verifyHostRequestForm(RequestFormData);
    if (!userRequestedForm) {
      throw new BadRequestException('Invalid OTP!');
    }
    let user = userRequestedForm.response.user;
    const formData = userRequestedForm.response.formData as RequestFormDataDto;
    userData = await this.hostItYourselfService.getOrCreateUser(
      formData.mobile,
      formData.email,
      formData.fullName,
    );
    if (!user) {
      userData = await this.hostItYourselfService.getOrCreateUser(
        formData.mobile,
        formData.email,
        formData.fullName,
      );
      user = userData._id;
    }
    await this.hostItYourselfService.updateRequestForm(userRequestedForm.response._id, formData, {
      user: userData.user._id,
      formStatus: RequestFormStatus.APPROVED,
      otpVerified: true,
    });
    // Create ₹1 order after OTP verification
    return {
      userVerified: true,
      userData: userData,

    };
  }

  @Get(`${V1_APIS}/check-user-already-requested/`)
  @UseGuards(PasscodeAuthGuard)
  async checkUserAlreadyRequested(@CurrentUser() user: UserDocument) {
    const userAlreadyRequested = await this.hostItYourselfService.checkHostAlreadyRequested(
      user._id,
    );
    return { userRequested: userAlreadyRequested };
  }

  @Get(`${V1_APIS}/get-plan/`)
  @UseGuards(PasscodeAuthGuard)
  async getUserPlan(@CurrentUser() user: UserDocument) {
    const host = await this.hostItYourselfWebhookService.getHost(user._id);
    const result = await this.hostItYourselfAdminService.getHostPlanSettingByHost(host._id);
    return {
      id: result.id,
      host: result.host,
      startDate: result.startDate,
      billingDate: result.billDate,
      dueDate: result.dueDate,
      hostRequestForm: result.hostRequestForm,
      razorpaySubscription: result.razorpaySubscription,
      razorpaySubscriptionId: result.razorpaySubscriptionId,
      razorpaySubscriptionData: result.razorpaySubscriptionData,
      razorpaySubscriptionURL: result.razorpaySubscriptionURL,
      razorpaySubscriptionStatus: result.razorpaySubscriptionStatus,
      subscriptionAsPlans: result.subscriptionAsPlans,
      subscriptionAsAddOns: result.subscriptionAsAddOns,
      channelManagerAsPlans: result.channelManagerAsPlans,
      channelManagerAsAddOns: result.channelManagerAsAddOns,
      trialEndDate: result.trialEndDate,
      isAutoPayEnabled: result.isAutoPayEnabled,
    };
  }

  @Get(`${V1_APIS}/get-dues/`)
  @UseGuards(PasscodeAuthGuard)
  async getDues(
    @CurrentUser() user: UserDocument,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('startDate') startDate?: Date,
    @Query('endDate') endDate?: Date,
    @Query('dueStatus') dueStatus?: string,
    @Query('dueFromDate') dueFromDate?: Date,
    @Query('dueToDate') dueToDate?: Date,
    @Query('billDate') billDate?: Date,
    @Query('paymentId') paymentId?: string,
    @Query('paymentStatus') paymentStatus?: string,
  ) {
    const host = await this.hostItYourselfWebhookService.getHost(user._id);
    console.log('host', host);
    if (!host) {
      return {
        dues: [],
        total: 0,
        page: 1,
        pageSize: 10,
      }
    }
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfService.getDues(
      host._id,
      page,
      pageSize,
      startDate,
      endDate,
      dueStatus,
      dueFromDate,
      dueToDate,
      billDate,
      paymentId,
      paymentStatus,
    );
  }

  @Post(`${V1_APIS}/generate-pdf`)
  @UseGuards(PasscodeAuthGuard)
  async generatePdf(
    @Body() body: GeneratePdfDto,
    @Res() res: Response,
    @CurrentUser() user: UserDocument,
  ) {
    const { dueId, type } = body;

    await this.hostItYourselfService.generatePdf(new Types.ObjectId(dueId), type, res, user);
  }

  @Post(`${V1_APIS}/download-pdf`)
  @UseGuards(PasscodeAuthGuard)
  async downloadPdf(
    @Body() body: GeneratePdfDto,
    @Res() res: Response,
    @CurrentUser() user: UserDocument,
  ) {
    const { dueId, type } = body;
    await this.hostItYourselfService.downloadPdf(new Types.ObjectId(dueId), type, res, user);
  }

  @Post(`${V1_APIS}/user-requested-channel-manager/`)
  @UseGuards(PasscodeAuthGuard)
  async userRequestedChannelManager(@CurrentUser() user: UserDocument) {
    return await this.hostItYourselfService.userRequestedChannelManager(user);
  }

  @Post(`${V1_APIS}/create-payment-link`)
  @UseGuards(PasscodeAuthGuard)
  async createPaymentLink(
    @CurrentUser() user: UserDocument,
    @Body() body: CreatePaymentLinkDto,
  ) {
    return await this.hostItYourselfService.createPaymentLink(user._id, body.dueId);
  }

  @Get(`${V1_APIS}/check-user-have-channel-manager/`)
  @UseGuards(PasscodeAuthGuard)
  async checkUserHaveChannelManager(@CurrentUser() user: UserDocument) {
    return await this.hostItYourselfService.checkUserHaveChannelManager(user._id);
  }

  @Get(`${V1_APIS}/get-plan-type/`)
  @UseGuards(PasscodeAuthGuard)
  async getPlanType(@CurrentUser() user: UserDocument) {
    return await this.hostItYourselfService.getPlanType(user._id);
  }

  @Get(`${V1_APIS}/get-default-plan/:planType`)
  async getDefaultPlan(@Param('planType') planType: string) {
    return await this.hostItYourselfService.getDefaultPlan(planType);
  }

  @MessagePattern('get-default-plan')
  async getDefaultPlanMessage(planType: string) {
    return await this.hostItYourselfService.getDefaultPlan(planType);
  }

  @MessagePattern('get-plan-user')
  async getPlanTypeMessageUserId(data: { planType: string; userId: Types.ObjectId }) {
    return await this.hostItYourselfAdminService.getPlanTypeUserIdBooking(data.planType, data.userId);
  }

  @MessagePattern('property-plan-type')
  async getPlanTypeForproperty(userId: Types.ObjectId) {
    return await this.hostItYourselfAdminService.getPlanType(userId);
  }

  @MessagePattern('add-property-to-plan')
  async addPropertyToPlan(host: any) {
    return await this.hostItYourselfAdminService.addPropertyToPlan(host.userId, host.propertyId);
  }

  @MessagePattern('remove-property-from-plan')
  async removePropertyFromPlan(host: any) {
    return await this.hostItYourselfAdminService.removePropertyFromPlan(
      host.userId,
      host.propertyId,
    );
  }

  @MessagePattern('add-channel-manager-to-plan')
  async addChannelManagerToPlan(host: any) {
    return await this.hostItYourselfAdminService.addChannelManagerToPlan(
      host.userId,
      host.propertyId,
    );
  }

  @MessagePattern('remove-channel-manager-from-plan')
  async removeChannelManagerFromPlan(host: any) {
    return await this.hostItYourselfAdminService.removeChannelManagerFromPlan(
      host.userId,
      host.propertyId,
    );
  }

  @MessagePattern('check-channel-manager-purchased')
  async checkChannelManagerPurchased(host: Types.ObjectId) {
    return await this.hostItYourselfService.checkChannelManagerPurchased(host);
  }

  @MessagePattern('deactivate-channel-manager-subscription')
  async deactivateChannelManagerIfNoProperties(host: Types.ObjectId) {
    return await this.hostItYourselfAdminService.deactivateChannelManagerIfNoProperties(host);
  }

  @MessagePattern('check-user-have-channel-manager-plan-type')
  async checkUserHaveChannelManagerPlanType(data: { userId: Types.ObjectId[], hostId: Types.ObjectId[] }) {
    return await this.hostItYourselfService.checkUserHaveChannelManagerPlanType(data.userId, data.hostId);
  }


  @MessagePattern('update-host-request-form')
  async updateHostRequestForm(data: { userId: Types.ObjectId, data: any }) {
    console.log('data', data);
    return await this.hostItYourselfService.updateHostRequestFormByUserId(data.userId, data.data);
  }

  // @MessagePattern('update-property-list-count')
  // async updatePropertyListCount(data: { hostId: Types.ObjectId, activePropertyCount: number }) {
  //   return await this.hostItYourselfAdminService.updatePropertyListCountForHost(
  //     data.hostId,
  //     data.activePropertyCount
  //   );
  // }

  @Post(`${V1_APIS}/toggle-autopay`)
  @UseGuards(PasscodeAuthGuard)
  async toggleAutoPay(
    @CurrentUser() user: UserDocument,
    @Body() body: ToggleAutoPayDto,
  ) {
    return await this.hostItYourselfService.toggleAutoPay(user._id, body.enabled);
  }

  @Post(`${V1_APIS}/pay-due`)
  @UseGuards(PasscodeAuthGuard)
  async payDue(
    @CurrentUser() user: UserDocument,
    @Body() body: PayDueDto,
  ) {
    return await this.hostItYourselfService.payDue(body.dueId);
  }
}
