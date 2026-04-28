import {
  Controller,
  Post,
  Put,
  Patch,
  Delete,
  Get,
  Query,
  Param,
  Body,
  UseGuards,
  BadRequestException,
  NotFoundException,
  Res,
} from '@nestjs/common';

import { ApiTags, ApiQuery, ApiParam, ApiOperation, ApiBody } from '@nestjs/swagger';


import {
  PlanTypes,
  RequestFormStatus,
  AdminAuthGuard,
  PasscodeAuthGuard,
  CurrentUser,
  UserDocument,
  DueTypes,
  PaymentLinkStatus,
  DueStatus,
} from '@app/common';

import { Types } from 'mongoose';
import { Response } from 'express';

import { HostItYourselfAdminService } from './hostItYourself.admin.service';
import { HostItYourselfWebhookService } from './hostItYourself.webhook.service';

import {
  PaginatedRequestFormListAdminResponseDto,
  SubscriptionPlanResponseListDto,
  SubscriptionPlanRequestDto,
  SubscriptionPlanResponseDto,
  TenureRequestDto,
  TenureResponseDto,
  PriceRuleRequestDto,
  PriceRuleResponseDto,
  PayPerBookingPriceRuleRequestDto,
  PayPerBookingPriceRuleResponseDto,
  PlanRequestDto,
  RequestFormDto,
  GeneratePdfDto,
  AddNotesDto,
  PayPerPlanRequestDto
} from './dto';

const V1_APIS = 'v1';
const ADMIN_APIS = 'admin';

@UseGuards(PasscodeAuthGuard, AdminAuthGuard)
@Controller()
export class HostItYourselfAdminController {
  constructor(
    private readonly hostItYourselfAdminService: HostItYourselfAdminService,
    private readonly webhookService: HostItYourselfWebhookService
  ) { }

  @ApiTags('ADMIN - REQUEST FORM')
  @Get(`${V1_APIS}/${ADMIN_APIS}/requested-users/`)
  @ApiQuery({ name: 'planType', enum: PlanTypes })
  async getAllRequestAPI(
    @Query('planType') planType: PlanTypes.SUBCRIPTION,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('formStatus') formStatus?: string,
    @Query('search') search?: string,
  ): Promise<PaginatedRequestFormListAdminResponseDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.requestFormList(
      planType,
      page,
      pageSize,
      formStatus,
      search,
    );
  }

  @ApiTags('ADMIN - REQUEST FORM')
  @Get(`${V1_APIS}/${ADMIN_APIS}/requested-user/:hostRequestFormId/`)
  @ApiParam({
    name: 'hostRequestFormId',
    type: Types.ObjectId,
    description: 'Host request form ID',
  })
  async requestFormGetAPI(
    @CurrentUser() user: UserDocument,
    @Param('hostRequestFormId') hostRequestFormId: Types.ObjectId,
  ) {
    const requestForm = await this.hostItYourselfAdminService.requestFormGet(hostRequestFormId);
    return {
      id: requestForm.id,
      user: requestForm.user,
      formStatus: requestForm.formStatus,
      planType: requestForm.planType,
      formData: requestForm.formData,
      originalFormData: requestForm.originalFormData,
      modifiedAt: requestForm.modifiedAt,
      modifiedBy: requestForm.modifiedBy,
      notes: requestForm.notes,
      userMetadata: requestForm.userMetadata,
      otpVerified: requestForm.otpVerified,
      createdAt: requestForm.createdAt,
      updatedAt: requestForm.updatedAt,
      createdBy: requestForm.createdBy,
      updatedBy: requestForm.updatedBy,
      IsPaidHost: requestForm.IsPaidHost,
    };
  }

  @ApiTags('ADMIN - REQUEST FORM')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/requested-user/:hostRequestFormId/`)
  @ApiParam({
    name: 'hostRequestFormId',
    type: Types.ObjectId,
    description: 'Host request form ID',
  })
  async requestFormUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('hostRequestFormId') hostRequestFormId: Types.ObjectId,
    @Body() formData: RequestFormDto,
  ) {
    const requestForm = await this.hostItYourselfAdminService.requestFormUpdate(
      hostRequestFormId,
      formData,
      user._id,
    );
    if (requestForm.matchedCount > 0) {
      return { message: 'Request status updated successfully!' };
    }
    throw new BadRequestException({ message: 'Request status update failed!' });
  }

  @ApiTags('ADMIN - REQUEST FORM')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/requested-user/:hostRequestFormId/status-update/`)
  @ApiParam({
    name: 'hostRequestFormId',
    type: Types.ObjectId,
    description: 'Host request form ID',
  })
  async requestFormStatusUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('hostRequestFormId') hostRequestFormId: Types.ObjectId,
    @Body() formData: { formStatus: RequestFormStatus },
  ) {
    await this.hostItYourselfAdminService.requestFormStatusUpdate(hostRequestFormId, {
      updatedBy: user._id,
      ...formData,
    });
    return { message: 'Request status updated successfully!' };
  }

  @ApiTags('ADMIN - REQUEST FORM')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/requested-user/:hostRequestFormId/note/`)
  @ApiParam({
    name: 'hostRequestFormId',
    type: Types.ObjectId,
    description: 'Host request form ID',
  })
  async requestFormNoteUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('hostRequestFormId') hostRequestFormId: Types.ObjectId,
    @Body() addNotesDto: AddNotesDto,
  ) {
    await this.hostItYourselfAdminService.requestFormNoteUpdate(hostRequestFormId, {
      createdBy: user._id,
      note: addNotesDto.note,
    });
    return { message: 'Note updated successfully!' };
  }

  @ApiTags('ADMIN - REQUEST FORM')
  @Get(`${V1_APIS}/${ADMIN_APIS}/requested-user/`)
  @ApiParam({ name: 'hostRequestFormId', type: String, description: 'Host request form ID' })
  async getAllRequest(
    @Query('planType') planType: PlanTypes.SUBCRIPTION,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('formStatus') formStatus?: string,
    @Query('search') search?: string,
  ): Promise<PaginatedRequestFormListAdminResponseDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.requestFormList(
      planType,
      page,
      pageSize,
      formStatus,
      search,
    );
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/subscription-plans/`)
  async subscriptionPlanListAPI(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.subscriptionPlanList(page, pageSize);
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/`)
  async subscriptionPlanCreateAPI(
    @CurrentUser() user: UserDocument,
    @Body() subscriptionPlanData: SubscriptionPlanRequestDto,
  ): Promise<SubscriptionPlanResponseDto> {
    const data = await this.hostItYourselfAdminService.subscriptionPlanCreate(
      user,
      subscriptionPlanData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Put(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  async subscriptionPlanUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Body() subscriptionPlanData: SubscriptionPlanRequestDto,
  ): Promise<SubscriptionPlanResponseDto> {
    const data = await this.hostItYourselfAdminService.subscriptionPlanUpdate(
      subscriptionPlanId,
      user,
      subscriptionPlanData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/set-default/`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  async subscriptionPlanSetDefaultAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.subscriptionPlanSetDeafult(subscriptionPlanId, user);
    return { message: 'Subscription plan set as default!' };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/change-status/`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  async subscriptionPlanSetInActiveAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.subscriptionPlanStatusUpdate(subscriptionPlanId, user);
    return { message: 'Subscription plan status updated!' };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Delete(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  async subscriptionPlanDeleteAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.subscriptionPlanDelete(subscriptionPlanId, user);
    return { message: 'Subscription plan deleted!' };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/tenures/`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  async subscriptionPlanTenureListAPI(
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.subscriptionPlanTenureList(
      subscriptionPlanId,
      page,
      pageSize,
    );
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/tenure/`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  async subscriptionPlanTenureCreateAPI(
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @CurrentUser() user: UserDocument,
    @Body() tenureData: TenureRequestDto,
  ) {
    const data = await this.hostItYourselfAdminService.subscriptionPlanTenureCreate(
      subscriptionPlanId,
      user,
      tenureData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantity: data.quantity,
      tensureType: data.tensureType,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Put(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/tenure/:tenureId`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async subscriptionPlanTenureUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
    @Body() tenureData: TenureRequestDto,
  ): Promise<TenureResponseDto> {
    const data = await this.hostItYourselfAdminService.subscriptionPlanTenureUpdate(
      subscriptionPlanId,
      tenureId,
      user,
      tenureData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantity: data.quantity,
      tensureType: data.tensureType,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/tenure/:tenureId/set-default/`,
  )
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async subscriptionPlanTenureSetDefaultAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.subscriptionPlanTenureSetDeafult(
      subscriptionPlanId,
      tenureId,
      user,
    );
    return { message: 'Subscription plan tenure set as default!' };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/tenure/:tenureId/change-status/`,
  )
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async subscriptionPlanTenureSetInActiveAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.subscriptionPlanTenureStatusUpdate(
      subscriptionPlanId,
      tenureId,
      user,
    );
    return { message: 'Subscription plan tenure status updated!' };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Delete(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/tenure/:tenureId/`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async subscriptionPlanTenureDeleteAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.subscriptionPlanTenureDelete(
      subscriptionPlanId,
      tenureId,
      user,
    );
    return { message: 'Subscription plan tenure deleted!' };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/price-rules/`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  async subscriptionPlanPriceRuleListAPI(
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.subscriptionPlanPriceRuleList(
      subscriptionPlanId,
      page,
      pageSize,
    );
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/price-rule/`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  async subscriptionPlanPriceRuleCreateAPI(
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @CurrentUser() user: UserDocument,
    @Body() priceRuleData: PriceRuleRequestDto,
  ) {
    const data = await this.hostItYourselfAdminService.subscriptionPlanPriceRuleCreate(
      subscriptionPlanId,
      user,
      priceRuleData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantityFrom: data.quantityFrom,
      quantityTo: data.quantityTo,
      perDayIncludesTax: data.perDayIncludesTax,
      perDayGstPercentage: data.perDayGstPercentage,
      perDayGstAmount: data.perDayGstAmount,
      perDayAmount: data.perDayAmount,
      perDayTotalAmount: data.perDayTotalAmount,
      includesTax: data.includesTax,
      gstPercentage: data.gstPercentage,
      gstAmount: data.gstAmount,
      amount: data.amount,
      totalAmount: data.totalAmount,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Put(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/price-rule/:priceRuleId`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async subscriptionPlanPriceRuleUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
    @Body() priceRuleData: PriceRuleRequestDto,
  ): Promise<PriceRuleResponseDto> {
    const data = await this.hostItYourselfAdminService.subscriptionPlanPriceRuleUpdate(
      subscriptionPlanId,
      priceRuleId,
      user,
      priceRuleData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantityFrom: data.quantityFrom,
      quantityTo: data.quantityTo,
      perDayIncludesTax: data.perDayIncludesTax,
      perDayGstPercentage: Number(data.perDayGstPercentage),
      perDayGstAmount: Number(data.perDayGstAmount),
      perDayAmount: Number(data.perDayAmount),
      perDayTotalAmount: Number(data.perDayTotalAmount),
      includesTax: data.includesTax,
      gstPercentage: Number(data.gstPercentage),
      gstAmount: Number(data.gstAmount),
      amount: Number(data.amount),
      totalAmount: Number(data.totalAmount),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/price-rule/:priceRuleId/set-default/`,
  )
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async subscriptionPlanPriceRuleSetDefaultAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.subscriptionPlanPriceRuleSetDeafult(
      subscriptionPlanId,
      priceRuleId,
      user,
    );
    return { message: 'Subscription plan price rule set as default!' };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/price-rule/:priceRuleId/change-status/`,
  )
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async subscriptionPlanPriceRuleSetInActiveAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.subscriptionPlanPriceRuleStatusUpdate(
      subscriptionPlanId,
      priceRuleId,
      user,
    );
    return { message: 'Subscription plan price rule status updated!' };
  }

  @ApiTags('ADMIN - SUBSCRIPTION PLAN')
  @Delete(`${V1_APIS}/${ADMIN_APIS}/subscription-plan/:subscriptionPlanId/price-rule/:priceRuleId/`)
  @ApiParam({ name: 'subscriptionPlanId', type: String, description: 'Subscription plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async subscriptionPlanPriceRuleDeleteAPI(
    @CurrentUser() user: UserDocument,
    @Param('subscriptionPlanId') subscriptionPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.subscriptionPlanPriceRuleDelete(
      subscriptionPlanId,
      priceRuleId,
      user,
    );
    return { message: 'Subscription plan price rule deleted!' };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plans/`)
  async payPerBookingPlanListAPI(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.payPerBookingPlanList(page, pageSize);
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/`)
  async payPerBookingPlanCreateAPI(
    @CurrentUser() user: UserDocument,
    @Body() payPerBookingPlanData: SubscriptionPlanRequestDto,
  ): Promise<SubscriptionPlanResponseDto> {
    const data = await this.hostItYourselfAdminService.payPerBookingPlanCreate(
      user,
      payPerBookingPlanData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Put(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Subscription plan ID' })
  async payPerBookingPlanUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Body() payPerBookingPlanData: SubscriptionPlanRequestDto,
  ): Promise<SubscriptionPlanResponseDto> {
    const data = await this.hostItYourselfAdminService.payPerBookingPlanUpdate(
      payPerBookingPlanId,
      user,
      payPerBookingPlanData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/set-default/`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Subscription plan ID' })
  async payPerBookingPlanSetDefaultAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.payPerBookingPlanSetDeafult(payPerBookingPlanId, user);
    return { message: 'Pay Per Booking plan set as default!' };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/change-status/`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  async payPerBookingPlanSetInActiveAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.payPerBookingPlanStatusUpdate(payPerBookingPlanId, user);
    return { message: 'Pay Per Booking plan status updated!' };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Delete(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  async payPerBookingPlanDeleteAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.payPerBookingPlanDelete(payPerBookingPlanId, user);
    return { message: 'Pay Per Booking plan deleted!' };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/tenures/`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  async payPerBookingPlanTenureListAPI(
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.payPerBookingPlanTenureList(
      payPerBookingPlanId,
      page,
      pageSize,
    );
  }


  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/tenure/`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  async payPerBookingPlanTenureCreateAPI(
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @CurrentUser() user: UserDocument,
    @Body() tenureData: TenureRequestDto,
  ) {
    const data = await this.hostItYourselfAdminService.payPerBookingPlanTenureCreate(
      payPerBookingPlanId,
      user,
      tenureData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantity: data.quantity,
      tensureType: data.tensureType,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Put(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/tenure/:tenureId`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async payPerBookingPlanTenureUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
    @Body() tenureData: TenureRequestDto,
  ): Promise<TenureResponseDto> {
    const data = await this.hostItYourselfAdminService.payPerBookingPlanTenureUpdate(
      payPerBookingPlanId,
      tenureId,
      user,
      tenureData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantity: data.quantity,
      tensureType: data.tensureType,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/tenure/:tenureId/set-default/`,
  )
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async payPerBookingPlanTenureSetDefaultAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.payPerBookingPlanTenureSetDeafult(
      payPerBookingPlanId,
      tenureId,
      user,
    );
    return { message: 'Pay Per Booking plan tenure set as default!' };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/tenure/:tenureId/change-status/`,
  )
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async payPerBookingPlanTenureSetInActiveAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.payPerBookingPlanTenureStatusUpdate(
      payPerBookingPlanId,
      tenureId,
      user,
    );
    return { message: 'Pay Per Booking plan tenure status updated!' };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Delete(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/tenure/:tenureId/`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async payPerBookingPlanTenureDeleteAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.payPerBookingPlanTenureDelete(
      payPerBookingPlanId,
      tenureId,
      user,
    );
    return { message: 'Pay Per Booking plan tenure deleted!' };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/price-rules/`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  async payPerBookingPlanPriceRuleListAPI(
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.payPerBookingPlanPriceRuleList(
      payPerBookingPlanId,
      page,
      pageSize,
    );
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/price-rule/`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  async payPerBookingPlanPriceRuleCreateAPI(
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @CurrentUser() user: UserDocument,
    @Body() priceRuleData: PayPerBookingPriceRuleRequestDto,
  ) {
    const data = await this.hostItYourselfAdminService.payPerBookingPlanPriceRuleCreate(
      payPerBookingPlanId,
      user,
      priceRuleData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantityFrom: data.quantityFrom,
      quantityTo: data.quantityTo,
      isPercentage: data.isPercentage,
      value: data.value,
      includesTax: data.includesTax,
      gstPercentage: data.gstPercentage,
      gstAmount: data.gstAmount,
      amount: data.amount,
      totalAmount: data.totalAmount,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Put(`${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/price-rule/:priceRuleId`)
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async payPerBookingPlanPriceRuleUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
    @Body() priceRuleData: PayPerBookingPriceRuleRequestDto,
  ): Promise<PayPerBookingPriceRuleResponseDto> {
    const data = await this.hostItYourselfAdminService.payPerBookingPlanPriceRuleUpdate(
      payPerBookingPlanId,
      priceRuleId,
      user,
      priceRuleData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantityFrom: data.quantityFrom,
      quantityTo: data.quantityTo,
      isPercentage: data.isPercentage,
      value: Number(data.value),
      includesTax: data.includesTax,
      gstPercentage: Number(data.gstPercentage),
      gstAmount: Number(data.gstAmount),
      amount: Number(data.amount),
      totalAmount: Number(data.totalAmount),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/price-rule/:priceRuleId/set-default/`,
  )
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async payPerBookingPlanPriceRuleSetDefaultAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.payPerBookingPlanPriceRuleSetDeafult(
      payPerBookingPlanId,
      priceRuleId,
      user,
    );
    return { message: 'Pay Per Booking plan price rule set as default!' };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/price-rule/:priceRuleId/change-status/`,
  )
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async payPerBookingPlanPriceRuleSetInActiveAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.payPerBookingPlanPriceRuleStatusUpdate(
      payPerBookingPlanId,
      priceRuleId,
      user,
    );
    return { message: 'Pay Per Booking plan price rule status updated!' };
  }

  @ApiTags('ADMIN - PAY PER BOOKING PLAN')
  @Delete(
    `${V1_APIS}/${ADMIN_APIS}/pay-per-booking-plan/:payPerBookingPlanId/price-rule/:priceRuleId/`,
  )
  @ApiParam({ name: 'payPerBookingPlanId', type: String, description: 'Pay Per Booking plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async payPerBookingPlanPriceRuleDeleteAPI(
    @CurrentUser() user: UserDocument,
    @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.payPerBookingPlanPriceRuleDelete(
      payPerBookingPlanId,
      priceRuleId,
      user,
    );
    return { message: 'Pay Per Booking plan price rule deleted!' };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plans/`)
  async channelManagerPlanListAPI(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.channelManagerPlanList(page, pageSize);
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/`)
  async channelManagerPlanCreateAPI(
    @CurrentUser() user: UserDocument,
    @Body() channelManagerPlanData: SubscriptionPlanRequestDto,
  ): Promise<SubscriptionPlanResponseDto> {
    const data = await this.hostItYourselfAdminService.channelManagerPlanCreate(
      user,
      channelManagerPlanData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Put(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/`)
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  async channelManagerPlanUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Body() channelManagerPlanData: SubscriptionPlanRequestDto,
  ): Promise<SubscriptionPlanResponseDto> {
    const data = await this.hostItYourselfAdminService.channelManagerPlanUpdate(
      channelManagerPlanId,
      user,
      channelManagerPlanData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/set-default/`)
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  async channelManagerPlanSetDefaultAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.channelManagerPlanSetDeafult(channelManagerPlanId, user);
    return { message: 'Channel Manager plan set as default!' };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/change-status/`)
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  async channelManagerPlanSetInActiveAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.channelManagerPlanStatusUpdate(
      channelManagerPlanId,
      user,
    );
    return { message: 'Channel Manager plan status updated!' };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Delete(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/`)
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  async channelManagerPlanDeleteAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.payPerBookingPlanDelete(channelManagerPlanId, user);
    return { message: 'Channel Manager plan deleted!' };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/tenures/`)
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  async channelManagerPlanTenureListAPI(
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.channelManagerPlanTenureList(
      channelManagerPlanId,
      page,
      pageSize,
    );
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/tenure/`)
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  async channelManagerPlanTenureCreateAPI(
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @CurrentUser() user: UserDocument,
    @Body() tenureData: TenureRequestDto,
  ) {
    const data = await this.hostItYourselfAdminService.channelManagerPlanTenureCreate(
      channelManagerPlanId,
      user,
      tenureData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantity: data.quantity,
      tensureType: data.tensureType,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Put(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/tenure/:tenureId`)
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async channelManagerPlanTenureUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
    @Body() tenureData: TenureRequestDto,
  ): Promise<TenureResponseDto> {
    const data = await this.hostItYourselfAdminService.channelManagerPlanTenureUpdate(
      channelManagerPlanId,
      tenureId,
      user,
      tenureData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantity: data.quantity,
      tensureType: data.tensureType,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/tenure/:tenureId/set-default/`,
  )
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async channelManagerPlanTenureSetDefaultAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.channelManagerPlanTenureSetDeafult(
      channelManagerPlanId,
      tenureId,
      user,
    );
    return { message: 'Channel Manager plan tenure set as default!' };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/tenure/:tenureId/change-status/`,
  )
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async channelManagerPlanTenureSetInActiveAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.channelManagerPlanTenureStatusUpdate(
      channelManagerPlanId,
      tenureId,
      user,
    );
    return { message: 'Channel Manager plan tenure status updated!' };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Delete(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/tenure/:tenureId/`)
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  @ApiParam({ name: 'tenureId', type: String, description: 'Tenure ID' })
  async channelManagerPlanTenureDeleteAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Param('tenureId') tenureId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.channelManagerPlanTenureDelete(
      channelManagerPlanId,
      tenureId,
      user,
    );
    return { message: 'Channel Manager plan tenure deleted!' };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/price-rules/`)
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  async channelManagerPlanPriceRuleListAPI(
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.channelManagerPlanPriceRuleList(
      channelManagerPlanId,
      page,
      pageSize,
    );
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/price-rule/`)
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  async channelManagerPlanPriceRuleCreateAPI(
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @CurrentUser() user: UserDocument,
    @Body() priceRuleData: PriceRuleRequestDto,
  ) {
    const data = await this.hostItYourselfAdminService.channelManagerPlanPriceRuleCreate(
      channelManagerPlanId,
      user,
      priceRuleData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantityFrom: data.quantityFrom,
      quantityTo: data.quantityTo,
      perDayIncludesTax: data.perDayIncludesTax,
      perDayGstPercentage: data.perDayGstPercentage,
      perDayGstAmount: data.perDayGstAmount,
      perDayAmount: data.perDayAmount,
      perDayTotalAmount: data.perDayTotalAmount,
      includesTax: data.includesTax,
      gstPercentage: data.gstPercentage,
      gstAmount: data.gstAmount,
      amount: data.amount,
      totalAmount: data.totalAmount,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Put(
    `${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/price-rule/:priceRuleId`,
  )
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async channelManagerPlanPriceRuleUpdateAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
    @Body() priceRuleData: PriceRuleRequestDto,
  ): Promise<PriceRuleResponseDto> {
    const data = await this.hostItYourselfAdminService.channelManagerPlanPriceRuleUpdate(
      channelManagerPlanId,
      priceRuleId,
      user,
      priceRuleData,
    );
    return {
      id: data._id,
      name: data.name,
      code: data.code,
      description: data.description,
      isDefault: data.isDefault,
      quantityFrom: data.quantityFrom,
      quantityTo: data.quantityTo,
      perDayIncludesTax: data.perDayIncludesTax,
      perDayGstPercentage: Number(data.perDayGstPercentage),
      perDayGstAmount: Number(data.perDayGstAmount),
      perDayAmount: Number(data.perDayAmount),
      perDayTotalAmount: Number(data.perDayTotalAmount),
      includesTax: data.includesTax,
      gstPercentage: Number(data.gstPercentage),
      gstAmount: Number(data.gstAmount),
      amount: Number(data.amount),
      totalAmount: Number(data.totalAmount),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/price-rule/:priceRuleId/set-default/`,
  )
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async channelManagerPlanPriceRuleSetDefaultAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.channelManagerPlanPriceRuleSetDeafult(
      channelManagerPlanId,
      priceRuleId,
      user,
    );
    return { message: 'Channel Manager plan price rule set as default!' };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Patch(
    `${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/price-rule/:priceRuleId/change-status/`,
  )
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async channelManagerPlanPriceRuleSetInActiveAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.channelManagerPlanPriceRuleStatusUpdate(
      channelManagerPlanId,
      priceRuleId,
      user,
    );
    return { message: 'Channel Manager plan price rule status updated!' };
  }

  @ApiTags('ADMIN - CHANNEL MANAGER PLAN')
  @Delete(
    `${V1_APIS}/${ADMIN_APIS}/channel-manager-plan/:channelManagerPlanId/price-rule/:priceRuleId/`,
  )
  @ApiParam({ name: 'channelManagerPlanId', type: String, description: 'Channel Manager plan ID' })
  @ApiParam({ name: 'priceRuleId', type: String, description: 'PriceRule ID' })
  async channelManagerPlanPriceRuleDeleteAPI(
    @CurrentUser() user: UserDocument,
    @Param('channelManagerPlanId') channelManagerPlanId: Types.ObjectId,
    @Param('priceRuleId') priceRuleId: Types.ObjectId,
  ) {
    await this.hostItYourselfAdminService.channelManagerPlanPriceRuleDelete(
      channelManagerPlanId,
      priceRuleId,
      user,
    );
    return { message: 'Channel Manager plan price rule deleted!' };
  }

  @ApiTags('ADMIN - PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/plan/pay-per-booking-users/`)
  async getPlanListPayPerBookingAPI(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('search') search?: string
  ) {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.getPlanListPayPerBooking(
      page,
      pageSize,
      search
    );
  }

  @ApiTags('ADMIN - PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/plan/:userId/`)
  @ApiParam({ name: 'userId', type: String, description: 'User  ID' })
  async planGetAPI(
    @CurrentUser() user: UserDocument,
    @Param('userId') userId: Types.ObjectId,
  ) {
    const result = await this.hostItYourselfAdminService.getHostPlanSettingUserId(userId);
    if (!result) {
      throw new NotFoundException('Host plan setting not found');
    }

    const due = await this.hostItYourselfAdminService.getHostDueByHost(
      result.host,
    );


    return {
      id: result._id,
      host: result.host,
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
      message: 'Host plan setting created successfully',
      due: {
        id: due.id,
        host: due.host,
        propertiesUnderSubscription: due.propertiesUnderSubscription,
        dueType: due.dueType,
        dueFromDate: due.dueFromDate,
        dueToDate: due.dueToDate,
        dueDate: due.dueDate,
        billDate: due.billDate,
        amount: due.amount,
        tax: due.tax,
        totalAmount: due.totalAmount,
        paymentId: due.paymentId,
        paymentDate: due.paymentDate,
        paymentData: due.paymentData,
        paymentStatus: due.paymentStatus,
        paymentTimeline: due.paymentTimeline,
      },
    };
  }

  @ApiTags('ADMIN - HOST DUES')
  @Get(`${V1_APIS}/${ADMIN_APIS}/notes/`)
  @ApiQuery({ name: 'host', type: String, description: 'Host ID' })
  async getNotes(@Query('host') host: Types.ObjectId) {
    return await this.hostItYourselfAdminService.getNotes(host);
  }

  @ApiTags('ADMIN - HOST DUES')
  @Get(`${V1_APIS}/${ADMIN_APIS}/plans/`)
  async getHostPlanSettingListAPI(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('host') host?: Types.ObjectId,
    @Query('startDate') startDate?: Date,
    @Query('dueDate') dueDate?: Date,
    @Query('billDate') billDate?: Date,
    @Query('razorpaySubscriptionStatus') razorpaySubscriptionStatus?: string,
    @Query('search') search?: string
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;
    return await this.hostItYourselfAdminService.getHostPlanSettingList(
      page,
      pageSize,
      host,
      startDate,
      dueDate,
      billDate,
      razorpaySubscriptionStatus,
      search
    );
  }


  @ApiTags('ADMIN - Plan')
  @Post(`${V1_APIS}/${ADMIN_APIS}/connected-properties/:userId`)
  @ApiParam({ name: 'userId', type: String, description: 'User ID' })
  async getConnectedPropertiesByChannelManager(
    @CurrentUser() user: UserDocument,
    @Param('userId') userId: Types.ObjectId,
    @Body() planData: PlanRequestDto,
  ) {
    try {
      let host;
      try {
        host = await this.webhookService.getHost(userId);
      } catch (error) {
        console.error('Error getting host:', error);
        throw new BadRequestException('Failed to get host details from auth service');
      }

      if (!host) {
        throw new BadRequestException('Host not found for the given user');
      }

      if (!host._id) {
        throw new BadRequestException('Invalid host data - missing host ID');
      }

      // Check if user already has an active channel manager subscription
      const existingHostPlan = await this.hostItYourselfAdminService.getHostPlanSettingByHost(host._id);

      if (existingHostPlan && existingHostPlan.channelManagerAsPlans) {
        // User already has a channel manager subscription, return existing details
        return {
          id: existingHostPlan.id,
          host: existingHostPlan.host,
          startDate: existingHostPlan.startDate,
          billingDate: existingHostPlan.billDate,
          dueDate: existingHostPlan.dueDate,
          hostRequestForm: existingHostPlan.hostRequestForm,
          razorpaySubscription: existingHostPlan.razorpaySubscription,
          razorpaySubscriptionId: existingHostPlan.razorpaySubscriptionId,
          razorpaySubscriptionData: existingHostPlan.razorpaySubscriptionData,
          razorpaySubscriptionURL: existingHostPlan.razorpaySubscriptionURL,
          razorpaySubscriptionStatus: existingHostPlan.razorpaySubscriptionStatus,
          subscriptionAsPlans: existingHostPlan.subscriptionAsPlans,
          subscriptionAsAddOns: existingHostPlan.subscriptionAsAddOns,
          channelManagerAsPlans: existingHostPlan.channelManagerAsPlans,
          channelManagerAsAddOns: existingHostPlan.channelManagerAsAddOns,
          message: 'Existing channel manager subscription found',
        };
      }
      const start_at = new Date(planData.billDate);
      let dueType = DueTypes.CHANNEL_MANAGER_DUE;

      const startDate = new Date(planData.startDate);


      let plan = null;
      let channelManagerAsPlans = [];
      let channelManagerAsAddOns = [];

      let razorpaySubscription = null;
      let razorpaySubscriptionData = null;

      let propertiesUnderChannelManagerSubscription = null;

      let amount = 0;
      let tax = 0;
      let totalAmount = 0;
      let channelManagerAmount = 0;
      let channelManagerTax = 0;

      const dueDate = new Date(planData.dueDate);
      dueDate.setMonth(dueDate.getMonth() + 1);
      const billDate = new Date(planData.billDate);
      billDate.setMonth(billDate.getMonth() + 1);
      const connectedProperties = await this.hostItYourselfAdminService.getConnrectedPropertyByUserId(userId);
      const hostDue = await this.hostItYourselfAdminService.getHostDueByPlanSetting(existingHostPlan._id);

      if (connectedProperties.totalConnectedProperties > 0) {
        plan = await this.hostItYourselfAdminService.channelManagerAsPlanGetOrCreate(
          planData.channelManagerPlan,
          planData.channelManagerPlanTenure,
          user,
        );
        totalAmount = Number(connectedProperties.totalConnectedProperties - 1) * Number(plan.totalAmount);

        razorpaySubscription = {
          planId: plan.plan.razorpayPlanId,
          total_count: 60,
          start_at: start_at,
          addons: [
            { item: { name: 'Initial Payment', amount: totalAmount * 100, currency: 'INR' } },
          ],
          notes: {},
        };


        channelManagerAsPlans = [
          {
            createdBy: user._id,
            channelManagerAsPlan: plan.plan._id,
            validFrom: start_at,
            amount: plan.amount,
            tax: plan.tax,
            totalAmount: plan.totalAmount,
          },
        ];

        channelManagerAsAddOns = [
          {
            createdBy: user._id,
            channelManagerPlan: plan.plan,
            channelManagerTenure: plan.channelManagerPlanTenure,
            channelManagerPriceRule: plan.channelManagerPlanPriceRule,
            validFrom: new Date(),
            quantity: connectedProperties.totalConnectedProperties,
            amount: plan.amount,
            tax: plan.tax,
            totalAmount: totalAmount
          },
        ];

        amount += plan.amount;
        tax += plan.tax;
        totalAmount += plan.totalAmount;

        connectedProperties.connectedPropertyIds.forEach(propertyId => {
          propertiesUnderChannelManagerSubscription = [
            {
              propertyId: propertyId,
              validFrom: new Date(),
            }
          ]
        })


      }

      plan = await this.hostItYourselfAdminService.channelManagerAsPlanGetOrCreate(
        planData.channelManagerPlan,
        planData.channelManagerPlanTenure,
        user,
      );
      totalAmount = plan.totalAmount;
      let razorpayAddOn = {
        id: '',
      }
      if (totalAmount !== 0) {
        //  razorpayAddOn = await this.hostItYourselfAdminService.createRazorpayAddOn(existingHostPlan.razorpaySubscriptionId, totalAmount);
      }
      const razorpayAddOnData = {
        // razorpayAddOnId: razorpayAddOn.id,
        // razorpayAddOnData: razorpayAddOn,
        totalAmount: totalAmount,
        validFrom: new Date(),
        quantity: 1
      }
      channelManagerAsAddOns.push(razorpayAddOnData)
      channelManagerAsPlans.push({
        createdBy: user._id,
        channelManagerAsPlan: plan.plan._id,
        validFrom: start_at,
        amount: plan.amount,
        tax: plan.tax,
        totalAmount: plan.totalAmount,
      })
      amount += plan.amount;
      tax = plan.tax + hostDue.tax;
      totalAmount = plan.totalAmount + hostDue.totalAmount;
      channelManagerAmount = plan.amount;
      channelManagerTax = plan.tax;
      dueType = DueTypes.CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE;

      const updateHostPlanSetting = await this.hostItYourselfAdminService.updateHostPlanSettingChannelManager(
        existingHostPlan._id,
        channelManagerAsPlans,
        channelManagerAsAddOns,
        razorpayAddOn.id

      )

      dueType = DueTypes.CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE;
      razorpaySubscriptionData = existingHostPlan.razorpaySubscriptionData;
      const due = await this.hostItYourselfAdminService.createHostDue(
        existingHostPlan.host,
        hostDue.hostName,
        hostDue.hostEmail,
        hostDue.hostPhone,
        DueStatus.PENDING,
        '',
        existingHostPlan._id,
        dueType,
        dueDate,
        startDate,
        startDate,
        amount,
        tax,
        totalAmount,
        channelManagerAmount,
        channelManagerTax,
      );
      return {
        updateHostPlanSetting,
        razorpayAddOn,
        due
      }


      // Exiting User has connected properties

    } catch (err) {
      return {
        status: false,
        error: err,
        statusCode: 400,

      }
    }

  }

  // Create Pey per booking Plan 
  @ApiTags('ADMIN - PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/plan/pay-per-booking/:userId`)
  @ApiParam({ name: 'userId', type: String, description: 'Host request form ID' })
  async payperBookingPlanCreateHostAPI(
    @CurrentUser() user: UserDocument,
    @Body() payPerBookingPlanData: PayPerPlanRequestDto,
    @Param('userId') userId: Types.ObjectId,
  ) {
    try {
      const hostRequestForm = await this.hostItYourselfAdminService.getHostRequestFormByUserId(userId);
      if (hostRequestForm && hostRequestForm.formStatus !== RequestFormStatus.APPROVED) {
        throw new BadRequestException('Request form is not approved yet!');
      }

      const host = await this.webhookService.getHost(userId);
      if (host) {
        const hostPlan = await this.hostItYourselfAdminService.getPayPerBookingPlanByHostId(host?._id)
        if (hostPlan) {
          throw new BadRequestException('Already an active plan exist for the host!');
        }
      }

      return await this.hostItYourselfAdminService.createPayPerBookingPlan(
        payPerBookingPlanData,
        hostRequestForm,
        userId
      );

    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @ApiTags('ADMIN - PLAN')
  @Post(`${V1_APIS}/${ADMIN_APIS}/plan/:userId/`)
  @ApiParam({ name: 'userId', type: String, description: 'Host request form ID' })
  async planCreateAPI(
    @CurrentUser() user: UserDocument,
    @Param('userId') userId: Types.ObjectId,
    @Body() planData: PlanRequestDto,
  ) {

    const hostRequestForm = await this.hostItYourselfAdminService.getHostRequestFormByUserId(new Types.ObjectId(userId));

    if (hostRequestForm && hostRequestForm.formStatus !== RequestFormStatus.APPROVED) {
      throw new BadRequestException('Request form is not approved yet!');
    }
    let planType = hostRequestForm.planType || PlanTypes.PAY_PER_BOOKING;

    await this.webhookService.updateUserAsHost(hostRequestForm.user, planType);
    const host = await this.webhookService.getHost(userId);

    const hostSetting =
      await this.hostItYourselfAdminService.getHostPlanSettingByHost(host?._id);
    try {

      const start_at = new Date(planData.billDate);

      const startDate = new Date(planData.startDate);
      const billDate = new Date(planData.billDate);
      const dueDate = new Date(planData.dueDate);

      let plan = null;
      let channelManagerPlan = null;
      let paymentLink = null;

      let razorpaySubscription = null;
      let razorpaySubscriptionData = null;

      let razorpayAddOn = null;

      let subscriptionAsPlans = null;
      let subscriptionAsAddOns = null;
      let channelManagerAsPlans = null;
      let channelManagerAsAddOns = null;
      let propertiesUnderChannelManagerSubscription = null;

      let amount = 0;
      let tax = 0;
      let totalAmount = 0;
      let channelManagerAmount = 0;
      let channelManagerTax = 0;
      const formData: any = hostRequestForm.formData;
      let propertyCountValue = 0;

      let dueType = DueTypes.CHANNEL_MANAGER_DUE;

      if (
        planData.subscriptionPlanTenure &&
        planData.subscriptionPlan &&
        !planData.channelManagerPlan &&
        !planData.channelManagerPlanTenure
      ) {
        plan = await this.hostItYourselfAdminService.subscriptionAsPlanGetOrCreate(
          planData.subscriptionPlan,
          planData.subscriptionPlanTenure,
          user,
        );

        subscriptionAsPlans = [
          {
            createdBy: user._id,
            subscriptionAsPlan: plan.plan._id,
            subscriptionId: planData.subscriptionPlan,
            validFrom: start_at,
            amount: plan.amount,
            tax: plan.tax,
            totalAmount: plan.totalAmount,
          },
        ];

        amount += plan.amount;
        tax += plan.tax;
        totalAmount += plan.totalAmount;
      } else if (
        !planData.subscriptionPlanTenure &&
        !planData.subscriptionPlan &&
        planData.channelManagerPlan &&
        planData.channelManagerPlanTenure
      ) {
        plan = await this.hostItYourselfAdminService.channelManagerAsPlanGetOrCreate(
          planData.channelManagerPlan,
          planData.channelManagerPlanTenure,
          user,
        );
        totalAmount = plan.totalAmount
        // Get the property count for the user to determine pricing
        const propertyCount = await this.hostItYourselfAdminService.getPropertyCount(userId);
        propertyCountValue = propertyCount.totalProperties || 1;

        const priceRule = plan?.channelManagerPlanPriceRule?.priceRules?.find(rule => {
          return propertyCountValue >= rule.quantityFrom && propertyCountValue <= rule.quantityTo;
        });

        // Calculate the total amount based on property count and price rule
        const calculatedAmount = priceRule ? (propertyCountValue * Number(priceRule.amount)) : Number(plan.totalAmount);

        // Override the plan details amounts with calculated values
        plan.amount = calculatedAmount as any;
        plan.tax = plan.tax as any;
        plan.totalAmount = calculatedAmount as any;

        // Calculate billing date (next month from current date)
        const billingDate = new Date();
        billingDate.setMonth(billingDate.getMonth() + 1);
        billingDate.setDate(1); // Set to first day of next month

        //check exiting link 



        const paymentPlanDetails = {
          amount: Number(plan.totalAmount),
          description: 'Homeyhuts Channel Manager Subscription',
          receipt: `Receipt_${Date.now()}`,
          notes: {
            planTypeDescription: "PAY_PER_BOOKING_PLAN + CHANNEL_MANAGER_SUBSCRIPTION",
            channelManagerPlanId: plan.plan._id.toString(),
            channelManagerTenureId: planData.channelManagerPlanTenure.toString(),
            amount: plan.amount,
            tax: plan.tax,
            totalAmount: plan.totalAmount,
            billingCycle: "monthly",
            planType: "CHANNEL_MANAGER_SUBSCRIPTION",
            hostId: host._id.toString(),
            userId: hostRequestForm?.user.toString(),
            hostRequestFormId: hostRequestForm?._id.toString(),

          }
        };

        const customerData = {
          name: formData.fullName,
          email: formData.email,
          phone: formData.mobile,
        }



        // Check existing payment link and amount; reuse if valid and amount matches, else create new
        const existingPaymentLink = await this.hostItYourselfAdminService.checkExistingPaymentLinkWithExpiry(host._id);
        if (existingPaymentLink) {
          const existingPaymentLinkData: any = (existingPaymentLink as any).paymentLinkData;
          const existingAmount = Number((existingPaymentLink as any).totalAmount ?? existingPaymentLinkData?.amount ?? 0);
          const expectedAmount = Number(plan.totalAmount);
          if (existingAmount === expectedAmount) {
            paymentLink = existingPaymentLink.paymentLinkData;
          } else {
            paymentLink = await this.hostItYourselfAdminService.createPaymentLinkAutoPay(customerData, paymentPlanDetails, totalAmount);
          }
        } else {
          paymentLink = await this.hostItYourselfAdminService.createPaymentLinkAutoPay(customerData, paymentPlanDetails, totalAmount);
        }

        channelManagerAsPlans = [
          {
            createdBy: user._id,
            channelManagerAsPlan: plan.plan._id,
            validFrom: start_at,
            amount: plan.amount,
            tax: plan.tax,
            totalAmount: plan.totalAmount,
            isActive: false
          },
        ];

        amount = plan.amount;
        tax = plan.tax;
        totalAmount = plan.totalAmount;
        dueType = DueTypes.CHANNEL_MANAGER_DUE;
        channelManagerAmount = plan.amount;
        channelManagerTax = plan.tax;
      } else if (
        planData.subscriptionPlanTenure &&
        planData.subscriptionPlan &&
        planData.channelManagerPlan &&
        planData.channelManagerPlanTenure
      ) {
        // Get subscription plan details

        plan = await this.hostItYourselfAdminService.subscriptionAsPlanGetOrCreate(
          planData.subscriptionPlan,
          planData.subscriptionPlanTenure,
          user,
        );
        const channelManagerPlan = await this.hostItYourselfAdminService.channelManagerAsPlanGetOrCreate(
          planData.channelManagerPlan,
          planData.channelManagerPlanTenure,
          user,
        );


        subscriptionAsPlans = [
          {
            createdBy: user._id,
            subscriptionAsPlan: plan.plan._id,
            validFrom: start_at,
            subscriptionId: planData.subscriptionPlan,
            amount: plan.amount,
            tax: plan.tax,
            totalAmount: plan.totalAmount,
          },
        ];
        channelManagerAsAddOns = [
          {
            createdBy: user._id,
            channelManagerPlan: channelManagerPlan.plan,
            channelManagerTenure: channelManagerPlan.channelManagerPlanTenure,
            channelManagerPriceRule: channelManagerPlan.channelManagerPlanPriceRule,
            validFrom: new Date(),
            quantity: 1,
            amount: channelManagerPlan.amount,
            tax: channelManagerPlan.tax,
            totalAmount: channelManagerPlan.totalAmount,
          },
        ];
        amount += Number(plan.amount) + Number(channelManagerPlan.amount);
        tax += Number(plan.tax) + Number(channelManagerPlan.tax);
        totalAmount += Number(plan.totalAmount) + Number(channelManagerPlan.totalAmount);
        dueType = DueTypes.CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE;
        channelManagerAmount = Number(channelManagerPlan.amount);
        channelManagerTax = Number(channelManagerPlan.tax);

        // Create payment link for combined subscription + channel manager plan
        const paymentPlanDetails = {
          amount: totalAmount,
          description: 'Homeyhuts Channel Manager Plan',
          receipt: `Receipt_${Date.now()}`,
          notes: {
            planTypeDescription: "SUBSCRIPTION_PLAN + CHANNEL_MANAGER_SUBSCRIPTION",
            subscriptionPlanId: planData.subscriptionPlan.toString(),
            subscriptionTenureId: planData.subscriptionPlanTenure.toString(),
            channelManagerPlanId: planData.channelManagerPlan.toString(),
            channelManagerTenureId: planData.channelManagerPlanTenure.toString(),
            subscriptionAmount: plan.amount,
            subscriptionTax: plan.tax,
            channelManagerAmount: channelManagerPlan.amount,
            channelManagerTax: channelManagerPlan.tax,
            totalAmount: totalAmount,
            billingCycle: "monthly",
            planType: "SUBSCRIPTION_AND_CHANNEL_MANAGER",
            hostId: host._id.toString(),
            isExitingUser: false,
          }
        };

        const customerData = {
          name: formData.fullName,
          email: formData.email,
          phone: formData.mobile,
        }

        // Check for existing payment link and expiry
        const existingPaymentLink = await this.hostItYourselfAdminService.checkExistingPaymentLinkWithExpiry(host._id);
        if (existingPaymentLink) {
          paymentLink = existingPaymentLink.paymentLinkData;
        } else {
          paymentLink = await this.hostItYourselfAdminService.createPaymentLinkAutoPay(customerData, paymentPlanDetails, totalAmount);
          return {
            error: paymentLink
          }
        }
      } else {
        throw new BadRequestException('Invalid plan option!');
      }

      // razorpaySubscription = {
      //   totalCount: razorpaySubscription.total_count,
      //   startAt: razorpaySubscription.start_at,
      //   ...razorpaySubscription,
      // };

      const result = await this.hostItYourselfAdminService.createHostPlanSetting(
        host._id,
        hostRequestForm._id || null,
        startDate,
        billDate,
        dueDate,
        subscriptionAsPlans,
        subscriptionAsAddOns,
        channelManagerAsPlans,
        channelManagerAsAddOns,
        user,
      );

      // Store payment link and status in host plan setting
      if (paymentLink) {
        await this.hostItYourselfAdminService.updateHostPlanSettingPaymentLinkData(
          result._id,
          paymentLink,
          PaymentLinkStatus.ISSUED,
          paymentLink.short_url
        );
      }
      console.log("result", result);

      // Create due only if isTrialPeriod is true
      let due = null;
      if (result.isTrialPeriod) {
        due = await this.hostItYourselfAdminService.createHostDue(
          result.host,
          formData.fullName,
          formData.email,
          formData.mobile,
          DueStatus.CREATED,
          '',
          result._id,
          dueType,
          dueDate,
          startDate,
          startDate,
          amount,
          tax,
          totalAmount,
          channelManagerAmount,
          channelManagerTax,
          propertyCountValue,
        );
      }


      return {
        id: result.id,
        host: result.host,
        startDate: result.startDate,
        billingDate: result.billDate,
        dueDate: result.dueDate,
        hostRequestForm: result.hostRequestForm,
        razorpaySubscriptionStatus: result.razorpaySubscriptionStatus,
        subscriptionAsPlans: result.subscriptionAsPlans,
        subscriptionAsAddOns: result.subscriptionAsAddOns,
        channelManagerAsPlans: result.channelManagerAsPlans,
        channelManagerAsAddOns: result.channelManagerAsAddOns,
        message: 'Host plan setting created successfully',
        paymentLink: paymentLink,
        paymentLinkUrl: paymentLink?.short_url,
        due: {
          id: due.id,
          host: due.host,
          hostName: due.hostName,
          hostEmail: due.hostEmail,
          hostPhone: due.hostPhone,
          hostAddress: due.hostAddress,
          propertiesUnderSubscription: due.propertiesUnderSubscription,
          dueType: due.dueType,
          dueFromDate: due.dueFromDate,
          dueToDate: due.dueToDate,
          dueDate: due.dueDate,
          billDate: due.billDate,
          amount: due.amount,
          tax: due.tax,
          totalAmount: due.totalAmount,
          paymentId: due.paymentId,
          paymentDate: due.paymentDate,
          paymentData: due.paymentData,
          paymentStatus: due.paymentStatus,
          paymentTimeline: due.paymentTimeline,
        },

      };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }


  @ApiTags('ADMIN - PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/get-plan-type-user/:userId/:planType`)
  @UseGuards(PasscodeAuthGuard)
  @ApiParam({ name: 'userId', type: String, description: 'User ID' })
  @ApiParam({ name: 'planType', type: String, description: 'Plan Type' })
  async getPlanTypeByUserIdAndPlanType(
    @CurrentUser() user: UserDocument,
    @Param('userId') userId: Types.ObjectId,
    @Param('planType') planType: string
  ) {
    return await this.hostItYourselfAdminService.getPlanTypeUserId(planType, userId);
  }

  @ApiTags('ADMIN - PLAN')
  @Get(`${V1_APIS}/${ADMIN_APIS}/plan/pay-per-booking/:userId`)
  @ApiParam({ name: 'userId', type: String, description: 'UserId' })
  async getPayPerBookingPlanByHostRequestFormAPI(
    @CurrentUser() user: UserDocument,
    @Param('userId') userId: Types.ObjectId,
  ) {
    const hostData = await this.webhookService.getHost(userId);
    return await this.hostItYourselfAdminService.getPayPerBookingPlanByHostId(hostData?._id);
  }

  @ApiTags('ADMIN - HOST DUES')
  @Get(`${V1_APIS}/${ADMIN_APIS}/host-dues/`)
  async getHostDueListAPI(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('dateFilter') dateFilter?: string, // 'today' | 'last7days' | 'last30days' | 'custom'
    @Query('startDate') startDate?: Date,
    @Query('endDate') endDate?: Date,
    @Query('host') host?: Types.ObjectId,
    @Query('dueType') dueType?: string,
    @Query('dueStatus') dueStatus?: string,
    @Query('dueFromDate') dueFromDate?: Date,
    @Query('dueToDate') dueToDate?: Date,
    @Query('dueDate') dueDate?: Date,
    @Query('billDate') billDate?: Date,
    @Query('paymentId') paymentId?: string,
    @Query('paymentStatus') paymentStatus?: string,
    @Query('search') search?: string,
    @Query('isChannelManagerActive') isChannelManagerActive?: string,
    @Query('channelManager') channelManager?: string, // frontend passes channelManager=active|inactive
    @Query('isPaidHost') isPaidHostParam?: string,
  ): Promise<SubscriptionPlanResponseListDto> {
    page = +page || 1;
    pageSize = +pageSize || 10;

    // Resolve CM filter from either param:
    // - isChannelManagerActive=true|false  (boolean string)
    // - channelManager=active|inactive     (frontend URL param style)
    let cmActiveFilter: boolean | undefined = undefined;
    if (isChannelManagerActive === 'true') cmActiveFilter = true;
    else if (isChannelManagerActive === 'false') cmActiveFilter = false;
    else if (channelManager === 'active') cmActiveFilter = true;
    else if (channelManager === 'inactive') cmActiveFilter = false;

    let isPaidHostFilter: boolean | undefined = undefined;
    if (isPaidHostParam === 'true') isPaidHostFilter = true;
    else if (isPaidHostParam === 'false') isPaidHostFilter = false;

    // Handle preset and custom date filters
    let filterStartDate: Date | undefined = undefined;
    let filterEndDate: Date | undefined = undefined;

    if (startDate) {
      filterStartDate = new Date(startDate);
      filterStartDate.setHours(0, 0, 0, 0);
    }

    if (endDate) {
      filterEndDate = new Date(endDate);
      filterEndDate.setHours(23, 59, 59, 999);
    }

    if (dateFilter) {
      const now = new Date();
      // Create today at start of day (00:00:00.000)
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      today.setHours(0, 0, 0, 0);

      switch (dateFilter.toLowerCase()) {
        case 'today':
          filterStartDate = new Date(today);
          filterStartDate.setHours(0, 0, 0, 0);
          filterEndDate = new Date(today);
          filterEndDate.setHours(23, 59, 59, 999);
          break;
        case 'last7days':
          filterStartDate = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000);
          filterStartDate.setHours(0, 0, 0, 0);
          filterEndDate = new Date(today);
          filterEndDate.setHours(23, 59, 59, 999);
          break;
        case 'last30days':
          filterStartDate = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
          filterStartDate.setHours(0, 0, 0, 0);
          filterEndDate = new Date(today);
          filterEndDate.setHours(23, 59, 59, 999);
          break;
        case 'custom':
          // Use provided startDate and endDate (already normalized above)
          break;
      }
    }

    // Get both list and dashboard summary in parallel
    const [listData, dashboardSummary] = await Promise.all([
      this.hostItYourselfAdminService.getHostDueList(
        page,
        pageSize,
        filterStartDate,
        filterEndDate,
        host,
        dueType,
        dueStatus,
        dueFromDate,
        dueToDate,
        dueDate,
        billDate,
        paymentId,
        paymentStatus,
        search,
        cmActiveFilter,
        isPaidHostFilter,
      ),
      this.hostItYourselfAdminService.getDashboardSummary(
        filterStartDate,
        filterEndDate,
        host,
        dueType,
        dueStatus,
        dueFromDate,
        dueToDate,
        dueDate,
        billDate,
        paymentId,
        paymentStatus,
        search,
        cmActiveFilter,
      ),
    ]);


    return {
      ...listData,
      dashboard: dashboardSummary,
    };
  }

  @ApiTags('ADMIN - HOST DUES')
  @Post(`${V1_APIS}/${ADMIN_APIS}/send-reminder/:dueId`)
  @ApiParam({ name: 'dueId', type: String, description: 'Host due ID' })
  async sendDueReminderAPI(
    @CurrentUser() user: UserDocument,
    @Param('dueId') dueId: Types.ObjectId,
  ) {
    if (!user.isAdmin) {
      throw new BadRequestException('You are not authorized to send due reminder!');
    }
    await this.hostItYourselfAdminService.sendDueReminder(dueId);
    return { message: 'Reminder sent successfully!' };
  }

  @ApiTags('ADMIN - HOST DUES')
  @Get(`${V1_APIS}/${ADMIN_APIS}/host-dues/:dueId/logs`)
  @ApiParam({ name: 'dueId', type: String, description: 'Host due ID' })
  async getDueLogsAPI(
    @Param('dueId') dueId: Types.ObjectId,
  ) {
    dueId = new Types.ObjectId(dueId);
    const logs = await this.hostItYourselfAdminService.getDueLogs(dueId);
    return {
      status: true,
      data: logs,
    };
  }

  @ApiTags('ADMIN - HOST DUES')
  @Get(`${V1_APIS}/${ADMIN_APIS}/host-payment-history/:hostId`)
  @ApiParam({ name: 'hostId', type: String, description: 'Host ID to get payment history for' })
  @ApiQuery({ name: 'startDate', required: false, type: String, description: 'Start date for filtering (YYYY-MM-DD)' })
  @ApiQuery({ name: 'endDate', required: false, type: String, description: 'End date for filtering (YYYY-MM-DD)' })
  async getHostPaymentHistoryAPI(
    @Param('hostId') hostId: Types.ObjectId,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    hostId = new Types.ObjectId(hostId);

    // Parse dates if provided
    let parsedStartDate: Date | undefined;
    let parsedEndDate: Date | undefined;

    if (startDate) {
      parsedStartDate = new Date(startDate);
      parsedStartDate.setHours(0, 0, 0, 0);
    }

    if (endDate) {
      parsedEndDate = new Date(endDate);
      parsedEndDate.setHours(23, 59, 59, 999);
    }

    const paymentHistory = await this.hostItYourselfAdminService.getHostPaymentHistoryByHostId(
      hostId,
      parsedStartDate,
      parsedEndDate
    );

    return {
      status: true,
      data: paymentHistory,
    };
  }

  @ApiTags('ADMIN - PAYMENT LINKS')
  @Post(`${V1_APIS}/${ADMIN_APIS}/create-subscription-payment-link/:userId`)
  @ApiParam({ name: 'userId', type: String, description: 'Host User ID' })
  @ApiBody({ schema: { type: 'object', properties: { dueId: { type: 'string' } } } })
  async createSubscriptionPaymentLinkForExistingUserAPI(
    @CurrentUser() user: UserDocument,
    @Param('userId') userId: Types.ObjectId,
    @Body() body: { dueId?: string },
  ) {
    if (!user.isAdmin) {
      throw new BadRequestException('You are not authorized to create payment links!');
    }

    const result = await this.hostItYourselfAdminService.createPaymentLinkForExistingUser(userId, body.dueId);
    return result;
  }

  @ApiTags('ADMIN - PAYMENT LINKS')
  @Post(`${V1_APIS}/${ADMIN_APIS}/create-normal-payment-link/:userId`)
  @ApiParam({ name: 'userId', type: String, description: 'Host User ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        amount: {
          type: 'number',
          description: 'Payment amount',
          example: 1000
        },
        description: {
          type: 'string',
          description: 'Payment description (optional)',
          example: 'Host plan payment'
        }
      },
      required: ['amount']
    }
  })
  async createNormalPaymentLinkAPI(
    @CurrentUser() user: UserDocument,
    @Param('userId') userId: Types.ObjectId,
    @Body() body: { amount: number; description?: string }
  ) {
    if (!user.isAdmin) {
      throw new BadRequestException('You are not authorized to create payment links!');
    }

    if (!body.amount || body.amount <= 0) {
      throw new BadRequestException('Valid amount is required!');
    }

    const result = await this.hostItYourselfAdminService.createNormalPaymentLinkWithHostPlan(
      userId,
      body.amount,
      body.description
    );
    return result;
  }

  @ApiTags('ADMIN - PAYMENT LINKS')
  @Post(`${V1_APIS}/${ADMIN_APIS}/create-monthly-payment-link/:userId`)
  @ApiParam({ name: 'userId', type: String, description: 'Host User ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        amount: {
          type: 'number',
          description: 'Payment amount',
          example: 1000
        },
        description: {
          type: 'string',
          description: 'Payment description (optional)',
          example: 'Host plan payment'
        }
      },
      required: ['amount']
    }
  })
  async createMonthlyPaymentLinkAPI(
    @CurrentUser() user: UserDocument,
    @Param('userId') userId: Types.ObjectId,
    @Body() body: { amount: number; description?: string }
  ) {
    if (!user.isAdmin) {
      throw new BadRequestException('You are not authorized to create payment links!');
    }

    if (!body.amount || body.amount <= 0) {
      throw new BadRequestException('Valid amount is required!');
    }

    const result = await this.hostItYourselfAdminService.createMonthlyPaymentLink(
      userId,
      body.amount,
      body.description
    );
    return result;
  }

  @ApiTags('ADMIN - HOST DUES')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/mark-paid/:dueId`)
  @ApiParam({ name: 'dueId', type: String, description: 'Host due ID' })
  async markDueAsPaidAPI(@CurrentUser() user: UserDocument, @Param('dueId') dueId: Types.ObjectId) {
    if (!user.isAdmin) {
      throw new BadRequestException('You are not authorized to mark due as paid!');
    }
    await this.hostItYourselfAdminService.markDueAsPaid(dueId);
    return { message: 'Due marked as paid successfully!' };
  }

  @ApiTags('ADMIN - HOST DUES')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/host-dues/update-trial-dates/:dueId`)
  @ApiParam({ name: 'dueId', type: String, description: 'Host due ID (must be FREE_TRIAL status)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        billDate: { type: 'string', format: 'date', example: '2025-04-01' },
        dueFromDate: { type: 'string', format: 'date', example: '2025-04-01' },
        dueToDate: { type: 'string', format: 'date', example: '2025-04-30' },
      },
      required: ['billDate', 'dueFromDate', 'dueToDate'],
    },
  })
  async updateTrialDueDatesAPI(
    @CurrentUser() user: UserDocument,
    @Param('dueId') dueId: Types.ObjectId,
    @Body('billDate') billDate: Date,
    @Body('dueFromDate') dueFromDate: Date,
    @Body('dueToDate') dueToDate: Date,
  ) {
    if (!user.isAdmin) {
      throw new BadRequestException('You are not authorized to update due dates!');
    }
    return await this.hostItYourselfAdminService.updateTrialDueDates(dueId, billDate, dueFromDate, dueToDate);
  }

  @ApiTags('ADMIN - HOST DUES')
  @Post(`${V1_APIS}/${ADMIN_APIS}/add-notes`)
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        hostId: {
          type: 'string',
          description: 'Host ID',
          example: '6913293503872a489785227f'
        },
        notes: {
          type: 'string',
          description: 'Notes',
          example: 'Host plan notes'
        }
      },
      required: ['hostId', 'notes']
    }
  })
  async addNotesAPI(
    @CurrentUser() user: UserDocument,
    @Body() body: { hostId: string, notes: string }
  ) {
    if (!user.isAdmin) {
      throw new BadRequestException('You are not authorized to add notes!');
    }
    await this.hostItYourselfAdminService.addNotes(new Types.ObjectId(body.hostId), body.notes);
    return { message: 'Notes added successfully!' };
  }

  @ApiTags('ADMIN - HOST DUES')
  @Post(`${V1_APIS}/${ADMIN_APIS}/generate-pdf`)
  @UseGuards(PasscodeAuthGuard)
  async generatePdf(
    @Body() body: GeneratePdfDto,
    @Res() res: Response,
    @CurrentUser() user: UserDocument,
  ) {
    const { dueId, type } = body;

    if (!user.isAdmin) {
      throw new BadRequestException('You are not authorized to generate pdf!');
    }

    await this.hostItYourselfAdminService.generatePdf(new Types.ObjectId(dueId), type, res, user);
  }

  @ApiTags('ADMIN - HOST DUES')
  @Get(`${V1_APIS}/${ADMIN_APIS}/get-plan-type-user/:userId`)
  @UseGuards(PasscodeAuthGuard)
  @ApiParam({ name: 'userId', type: String, description: 'User ID' })
  async getPlanType(@CurrentUser() user: UserDocument, @Param('userId') userId: Types.ObjectId) {
    return await this.hostItYourselfAdminService.getPlanType(userId);
  }


  @ApiTags('ADMIN-PRICE-PLAN-CHANGE')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/price-plan-change/:userId`)
  @ApiParam({ name: 'userId', type: String, description: 'User ID' })
  @ApiParam({ name: ' ', type: String, description: 'Pay Per Booking Plan ID' })
  async pricePlanChange(@CurrentUser() user: UserDocument, @Param('userId') userId: Types.ObjectId, @Param('payPerBookingPlanId') payPerBookingPlanId: Types.ObjectId) {
    return await this.hostItYourselfAdminService.updatePricePlanPayPerBooking(userId, payPerBookingPlanId);
  }


  @ApiTags('ADMIN - HOST DUES')
  @Patch(`${V1_APIS}/${ADMIN_APIS}/mark-paid-host/:hostId/:isPaidHost`)
  @ApiParam({ name: 'hostId', type: String, description: 'Host ID' })
  @ApiParam({ name: 'isPaidHost', type: Boolean, description: 'Is Paid Host' })
  async markPaidHostAPI(@CurrentUser() user: UserDocument, @Param('hostId') hostId: Types.ObjectId, @Param('isPaidHost') isPaidHost: boolean) {
    if (!user.isAdmin) {
      throw new BadRequestException('You are not authorized to mark paid host!');
    }
    await this.hostItYourselfAdminService.markPaidHost(hostId, isPaidHost);
    return { message: 'Host marked as paid successfully!' };
  }




  @ApiTags('ADMIN - REPORTS')
  @Get(`${V1_APIS}/${ADMIN_APIS}/reports/active-channel-manager-users`)
  async downloadActiveChannelManagerUsers(@Res() res: Response) {
    const buffer = await this.hostItYourselfAdminService.getActiveChannelManagerUsersExcel();

    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename=active-channel-manager-users.xlsx',
      'Content-Length': buffer.length,
    });

    res.end(buffer);
  }
}
