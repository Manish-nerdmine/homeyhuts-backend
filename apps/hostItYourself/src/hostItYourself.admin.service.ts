import { Injectable, Inject, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';

import * as handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';
import * as ExcelJS from 'exceljs';
import dayjs from 'dayjs';
import {
  NOTIFICATIONS_SERVICE,
  whatsappTemplates,
  UPIAutoPayFrequency,
  PaymentLinkStatus,
  DueStatus,
  TRIAL_PERIOD_DAYS,
  RazorpaySubscriptionStatus
} from '@app/common';

import { Types } from 'mongoose';
import { lastValueFrom } from 'rxjs';

import {
  HostRequestFormRepository,
  SubscriptionPlanRepository,
  ChannelManagerPlanRepository,
  SubscriptionAsPlanRepository,
  ChannelManagerAsPlanRepository,
  HostPlanSettingRepository,
  PayPerBookingHostPlanRepository,
  HostDueRepository,
  HostInvoiceAndReceiptCounterRepository,
  PayPerBookingPlanRepository,
  SubscriptionTenureType,
  UserDocument,
  RequestFormStatus,
  PlanTypes,
  addPadding,
  AUTH_SERVICE,
  pdfTemplate,
  pdfGenerator,
  PROPERTY_SERVICE,
  DueTypes,
  ChannelPropertySyncRepository
} from '@app/common';

import { RazorpayService } from '@app/common/razorpay/razorpay.service';

import {
  PaginatedRequestFormListAdminResponseDto,
  SubscriptionPlanResponseListDto,
  SubscriptionPlanRequestDto,
  TenureRequestDto,
  PriceRuleRequestDto,
  PayPerBookingPriceRuleRequestDto,
  PayPerPlanRequestDto,
} from './dto';

import { HostItYourselfWebhookService } from './hostItYourself.webhook.service';

@Injectable()
export class HostItYourselfAdminService {
  constructor(
    @Inject('HostItYourselfRepositories')
    private readonly repositories: {
      hostRequestFormRepository: HostRequestFormRepository;
      subscriptionPlanRepository: SubscriptionPlanRepository;
      channelManagerPlanRepository: ChannelManagerPlanRepository;
      subscriptionAsPlanRepository: SubscriptionAsPlanRepository;
      channelManagerAsPlanRepository: ChannelManagerAsPlanRepository;
      hostPlanSettingRepository: HostPlanSettingRepository;
      hostDueRepository: HostDueRepository;
      hostInvoiceAndReceiptCounterRepository: HostInvoiceAndReceiptCounterRepository;
      payPerBookingPlanRepository: PayPerBookingPlanRepository;
      payPerBookingHostPlanRepository: PayPerBookingHostPlanRepository;
    },
    @Inject('ChannelManagerXRepositories')
    private readonly channelRepositories: {
      channelPropertySyncRepository: ChannelPropertySyncRepository;
    },
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    private readonly razorpayService: RazorpayService,
    private readonly webhookService: HostItYourselfWebhookService,
    private readonly configService: ConfigService,
    @Inject(AUTH_SERVICE) private readonly authService: ClientProxy,
    @Inject(PROPERTY_SERVICE) private readonly propertyService: ClientProxy,
  ) { }

  private loadTemplate(templateName: string): Handlebars.TemplateDelegate {
    const templatesFolderPath = path.resolve(__dirname, './templates');

    const templatePath = path.join(templatesFolderPath, templateName);

    const templateSource = fs.readFileSync(templatePath, 'utf8');
    return handlebars.compile(templateSource);
  }

  async requestFormGet(hostRequestFormId: Types.ObjectId) {
    return await this.repositories.hostRequestFormRepository.getHostRequestForm(hostRequestFormId);
  }

  async getFromUserId(userId: Types.ObjectId) {
    return await this.repositories.hostRequestFormRepository.getHostRequestFormByUser(userId);
  }

  async getHostRequestFormByUserId(userId: Types.ObjectId) {
    return await this.repositories.hostRequestFormRepository.getHostRequestFormByUserId(userId);
  }

  async getHostByUserId(userId: Types.ObjectId) {
    try {
      return await lastValueFrom(this.authService.send('get-host-by-user', userId));
    } catch (error) {
      console.log("error", error)
      return null
    }

  }




  async requestFormUpdate(hostRequestFormId: Types.ObjectId, formData: any, user: Types.ObjectId) {
    const data = await this.repositories.hostRequestFormRepository.updateHostRequestForm(
      hostRequestFormId,
      {
        planType: formData.planType,
        formData: formData.formData,
        IsPaidHost: formData.IsPaidHost,
        modifiedAt: new Date(),
        modifiedBy: user,
        updatedAt: new Date(),
        updatedBy: user,
      },
    );
    if (formData.IsPaidHost) {
      const hostReq: any = await this.repositories.hostRequestFormRepository.getHostRequestForm(hostRequestFormId);
      await this.markPaidHost(hostReq.user, true);
    }
    return data;
  }

  async requestFormStatusUpdate(hostRequestFormId: Types.ObjectId, formData: any) {
    const requestForm: any =
      await this.repositories.hostRequestFormRepository.getHostRequestForm(hostRequestFormId);

    if (formData.formStatus === requestForm.formStatus) {
      throw new BadRequestException('Form status is the same');
    }

    if (
      formData.formStatus === RequestFormStatus.REJECTED ||
      formData.formStatus === RequestFormStatus.NEED_MORE_INFO
    ) {
      await lastValueFrom(
        this.notificationService.send('triggerActivity', {
          activity: 'USER_DECLINED_HOST_IT_YOURSELF_APPLICATION',
          context: {
            toMail: requestForm.formData.email,
            userName: requestForm.formData.fullName,
            reasons: '',
          },
        }),
      );
    }

    switch (requestForm.planType) {
      case PlanTypes.PAY_PER_BOOKING:
        // if (formData.formStatus === RequestFormStatus.APPROVED) {

        // }
        break;
      case PlanTypes.HH_MANAGED:
        if (formData.formStatus === RequestFormStatus.APPROVED) {
          await this.webhookService.updateUserAsPropertyOwner(requestForm.user);
          await lastValueFrom(
            this.notificationService.send('triggerActivity', {
              activity: 'ADMIN_APPROVED_HH_MANAGED_BASED',
              context: {
                toMail: requestForm.formData.email,
                userName: requestForm.formData.fullName,
              },
            }),
          );
        }
    }
    return await this.repositories.hostRequestFormRepository.updateHostRequestForm(
      hostRequestFormId,
      formData,
    );
  }

  async requestFormNoteUpdate(
    hostRequestFormId: Types.ObjectId,
    formData: { note: string; createdBy: Types.ObjectId },
  ) {
    return await this.repositories.hostRequestFormRepository.updateHostRequestFormNote(
      hostRequestFormId,
      formData.note,
      formData.createdBy,
    );
  }

  async requestFormList(
    planType: string,
    page: number,
    pageSize: number,
    formStatus: string,
    search: string,
  ): Promise<PaginatedRequestFormListAdminResponseDto> {
    const result = await this.repositories.hostRequestFormRepository.getAllRequest(
      planType,
      page,
      pageSize,
      formStatus,
      search,
    );

    // Extract user IDs from the data
    const userIds = result.data
      .filter(item => item.user)
      .map(item => item.user);

    if (userIds.length > 0) {
      // Get user details via TCP call
      const usersList: any = await lastValueFrom(
        this.authService.send('getUserList', userIds)
      );

      // Create a map for quick lookup
      const usersMap = new Map(
        usersList.map((user: any) => [user._id.toString(), user])
      );

      // Add IsUserVerified to each data item
      result.data = result.data.map(item => {
        const userDetails: any = item.user ? usersMap.get(item.user.toString()) : null;
        return {
          ...item,
          IsUserVerified: userDetails?.IsUserVerified || false
        };
      });
    }

    return result;
  }

  async subscriptionPlanList(
    page: number,
    pageSize: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    return await this.repositories.subscriptionPlanRepository.listSubscriptionPlan(page, pageSize);
  }

  async subscriptionPlanCreate(user: UserDocument, data: SubscriptionPlanRequestDto) {
    if (await this.repositories.subscriptionPlanRepository.checkCodeForSubscriptionPlan(data.code))
      throw new BadRequestException('Code already exists!');
    return await this.repositories.subscriptionPlanRepository.createSubscriptionPlan(user, data);
  }

  async subscriptionPlanUpdate(
    subscriptionPlanId: Types.ObjectId,
    user: UserDocument,
    data: SubscriptionPlanRequestDto,
  ) {
    if (
      await this.repositories.subscriptionPlanRepository.checkCodeForSubscriptionPlan(
        data.code,
        subscriptionPlanId,
      )
    )
      throw new BadRequestException('Code already exists!');
    return await this.repositories.subscriptionPlanRepository.updateSubscriptionPlan(
      subscriptionPlanId,
      user,
      data,
    );
  }

  async subscriptionPlanSetDeafult(subscriptionPlanId: Types.ObjectId, user: UserDocument) {
    return await this.repositories.subscriptionPlanRepository.setDeafultSubscriptionPlan(
      subscriptionPlanId,
      user,
    );
  }

  async subscriptionPlanStatusUpdate(subscriptionPlanId: Types.ObjectId, user: UserDocument) {
    return await this.repositories.subscriptionPlanRepository.statusUpdateSubscriptionPlan(
      subscriptionPlanId,
      user,
    );
  }

  async subscriptionPlanDelete(subscriptionPlanId: Types.ObjectId, user: UserDocument) {
    return await this.repositories.subscriptionPlanRepository.deleteSubscriptionPlan(
      subscriptionPlanId,
      user,
    );
  }

  async subscriptionPlanTenureList(
    subscriptionPlanId: Types.ObjectId,
    page: number,
    pageSize: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    return await this.repositories.subscriptionPlanRepository.listSubscriptionPlanTenure(
      subscriptionPlanId,
      page,
      pageSize,
    );
  }

  async subscriptionPlanTenureCreate(
    subscriptionPlanId: Types.ObjectId,
    user: UserDocument,
    data: TenureRequestDto,
  ) {
    const _id = new Types.ObjectId();
    if (
      await this.repositories.subscriptionPlanRepository.checkCodeForSubscriptionPlanTenure(
        data.code,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.subscriptionPlanRepository.createSubscriptionPlanTenure(
      subscriptionPlanId,
      _id,
      user,
      data,
    );
    return (await this.repositories.subscriptionPlanRepository.getSubscriptionPlanTenure(_id))
      .tenures[0];
  }

  async subscriptionPlanTenureUpdate(
    subscriptionPlanId: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
    data: TenureRequestDto,
  ) {
    if (
      await this.repositories.subscriptionPlanRepository.checkCodeForSubscriptionPlanTenure(
        data.code,
        _id,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.subscriptionPlanRepository.updateSubscriptionPlanTenure(
      subscriptionPlanId,
      _id,
      user,
      data,
    );
    return (await this.repositories.subscriptionPlanRepository.getSubscriptionPlanTenure(_id))
      .tenures[0];
  }

  async subscriptionPlanTenureSetDeafult(
    subscriptionPlanId: Types.ObjectId,
    tenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.subscriptionPlanRepository.setDeafultSubscriptionPlanTenure(
      subscriptionPlanId,
      tenureId,
      user,
    );
  }

  async subscriptionPlanTenureStatusUpdate(
    subscriptionPlanId: Types.ObjectId,
    tenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    const tenure = (
      await this.repositories.subscriptionPlanRepository.getSubscriptionPlanTenure(tenureId)
    ).tenures[0];
    return await this.repositories.subscriptionPlanRepository.statusUpdateSubscriptionPlanTenure(
      subscriptionPlanId,
      tenureId,
      !tenure.status,
      user,
    );
  }

  async subscriptionPlanTenureDelete(
    subscriptionPlanId: Types.ObjectId,
    tenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.subscriptionPlanRepository.deleteSubscriptionPlanTenure(
      subscriptionPlanId,
      tenureId,
      user,
    );
  }

  async subscriptionPlanPriceRuleList(
    subscriptionPlanId: Types.ObjectId,
    page: number,
    pageSize: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    return await this.repositories.subscriptionPlanRepository.listSubscriptionPlanPriceRule(
      subscriptionPlanId,
      page,
      pageSize,
    );
  }

  async subscriptionPlanPriceRuleCreate(
    subscriptionPlanId: Types.ObjectId,
    user: UserDocument,
    data: PriceRuleRequestDto,
  ) {
    const _id = new Types.ObjectId();
    if (
      await this.repositories.subscriptionPlanRepository.checkCodeForSubscriptionPlanPriceRule(
        data.code,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.subscriptionPlanRepository.createSubscriptionPlanPriceRule(
      subscriptionPlanId,
      _id,
      user,
      data,
    );
    return (await this.repositories.subscriptionPlanRepository.getSubscriptionPlanPriceRule(_id))
      .priceRules[0];
  }

  async subscriptionPlanPriceRuleUpdate(
    subscriptionPlanId: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
    data: PriceRuleRequestDto,
  ) {
    if (
      await this.repositories.subscriptionPlanRepository.checkCodeForSubscriptionPlanPriceRule(
        data.code,
        _id,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.subscriptionPlanRepository.updateSubscriptionPlanPriceRule(
      subscriptionPlanId,
      _id,
      user,
      data,
    );
    return (await this.repositories.subscriptionPlanRepository.getSubscriptionPlanPriceRule(_id))
      .priceRules[0];
  }

  async subscriptionPlanPriceRuleSetDeafult(
    subscriptionPlanId: Types.ObjectId,
    priceRuleId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.subscriptionPlanRepository.setDeafultSubscriptionPlanPriceRule(
      subscriptionPlanId,
      priceRuleId,
      user,
    );
  }

  async subscriptionPlanPriceRuleStatusUpdate(
    subscriptionPlanId: Types.ObjectId,
    priceRuleId: Types.ObjectId,
    user: UserDocument,
  ) {
    const priceRule = (
      await this.repositories.subscriptionPlanRepository.getSubscriptionPlanPriceRule(priceRuleId)
    ).priceRules[0];
    return await this.repositories.subscriptionPlanRepository.statusUpdateSubscriptionPlanPriceRule(
      subscriptionPlanId,
      priceRuleId,
      !priceRule.status,
      user,
    );
  }

  async subscriptionPlanPriceRuleDelete(
    subscriptionPlanId: Types.ObjectId,
    priceRuleId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.subscriptionPlanRepository.deleteSubscriptionPlanPriceRule(
      subscriptionPlanId,
      priceRuleId,
      user,
    );
  }

  async payPerBookingPlanList(
    page: number,
    pageSize: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    return await this.repositories.payPerBookingPlanRepository.listPayPerBookingPlan(
      page,
      pageSize,
    );
  }

  async payPerBookingPlanCreate(user: UserDocument, data: SubscriptionPlanRequestDto) {
    if (
      await this.repositories.payPerBookingPlanRepository.checkCodeForPayPerBookingPlan(data.code)
    )
      throw new BadRequestException('Code already exists!');
    return await this.repositories.payPerBookingPlanRepository.createPayPerBookingPlan(user, data);
  }

  async payPerBookingPlanUpdate(
    payPerBookingPlanId: Types.ObjectId,
    user: UserDocument,
    data: SubscriptionPlanRequestDto,
  ) {
    if (
      await this.repositories.payPerBookingPlanRepository.checkCodeForPayPerBookingPlan(
        data.code,
        payPerBookingPlanId,
      )
    )
      throw new BadRequestException('Code already exists!');
    return await this.repositories.payPerBookingPlanRepository.updatePayPerBookingPlan(
      payPerBookingPlanId,
      user,
      data,
    );
  }

  async payPerBookingPlanSetDeafult(payPerBookingPlanId: Types.ObjectId, user: UserDocument) {
    return await this.repositories.payPerBookingPlanRepository.setDeafultPayPerBookingPlan(
      payPerBookingPlanId,
      user,
    );
  }

  async payPerBookingPlanStatusUpdate(payPerBookingPlanId: Types.ObjectId, user: UserDocument) {
    return await this.repositories.payPerBookingPlanRepository.statusUpdatePayPerBookingPlan(
      payPerBookingPlanId,
      user,
    );
  }

  async payPerBookingPlanDelete(payPerBookingPlanId: Types.ObjectId, user: UserDocument) {
    return await this.repositories.payPerBookingPlanRepository.deletePayPerBookingPlan(
      payPerBookingPlanId,
      user,
    );
  }

  async payPerBookingPlanTenureList(
    payPerBookingPlanId: Types.ObjectId,
    page: number,
    pageSize: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    return await this.repositories.payPerBookingPlanRepository.listPayPerBookingPlanTenure(
      payPerBookingPlanId,
      page,
      pageSize,
    );
  }

  async payPerBookingPlanTenureCreate(
    payPerBookingPlanId: Types.ObjectId,
    user: UserDocument,
    data: TenureRequestDto,
  ) {
    const _id = new Types.ObjectId();
    if (
      await this.repositories.payPerBookingPlanRepository.checkCodeForPayPerBookingPlanTenure(
        data.code,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.payPerBookingPlanRepository.createPayPerBookingPlanTenure(
      payPerBookingPlanId,
      _id,
      user,
      data,
    );
    return (await this.repositories.payPerBookingPlanRepository.getPayPerBookingPlanTenure(_id))
      .tenures[0];
  }

  async payPerBookingPlanTenureUpdate(
    payPerBookingPlanId: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
    data: TenureRequestDto,
  ) {
    if (
      await this.repositories.payPerBookingPlanRepository.checkCodeForPayPerBookingPlanTenure(
        data.code,
        _id,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.payPerBookingPlanRepository.updatePayPerBookingPlanTenure(
      payPerBookingPlanId,
      _id,
      user,
      data,
    );
    return (await this.repositories.payPerBookingPlanRepository.getPayPerBookingPlanTenure(_id))
      .tenures[0];
  }

  async payPerBookingPlanTenureSetDeafult(
    payPerBookingPlanId: Types.ObjectId,
    tenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.payPerBookingPlanRepository.setDeafultPayPerBookingPlanTenure(
      payPerBookingPlanId,
      tenureId,
      user,
    );
  }

  async payPerBookingPlanTenureStatusUpdate(
    payPerBookingPlanId: Types.ObjectId,
    tenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    const tenure = (
      await this.repositories.payPerBookingPlanRepository.getPayPerBookingPlanTenure(tenureId)
    ).tenures[0];
    return await this.repositories.payPerBookingPlanRepository.statusUpdatePayPerBookingPlanTenure(
      payPerBookingPlanId,
      tenureId,
      !tenure.status,
      user,
    );
  }

  async payPerBookingPlanTenureDelete(
    payPerBookingPlanId: Types.ObjectId,
    tenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.payPerBookingPlanRepository.deletePayPerBookingPlanTenure(
      payPerBookingPlanId,
      tenureId,
      user,
    );
  }

  async payPerBookingPlanPriceRuleList(
    payPerBookingPlanId: Types.ObjectId,
    page: number,
    pageSize: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    return await this.repositories.payPerBookingPlanRepository.listPayPerBookingPlanPriceRule(
      payPerBookingPlanId,
      page,
      pageSize,
    );
  }

  async payPerBookingPlanPriceRuleCreate(
    payPerBookingPlanId: Types.ObjectId,
    user: UserDocument,
    data: PayPerBookingPriceRuleRequestDto,
  ) {
    const _id = new Types.ObjectId();
    if (
      await this.repositories.payPerBookingPlanRepository.checkCodeForPayPerBookingPlanPriceRule(
        data.code,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.payPerBookingPlanRepository.createPayPerBookingPlanPriceRule(
      payPerBookingPlanId,
      _id,
      user,
      data,
    );
    return (await this.repositories.payPerBookingPlanRepository.getPayPerBookingPlanPriceRule(_id))
      .priceRules[0];
  }

  async payPerBookingPlanPriceRuleUpdate(
    payPerBookingPlanId: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
    data: PayPerBookingPriceRuleRequestDto,
  ) {
    if (
      await this.repositories.payPerBookingPlanRepository.checkCodeForPayPerBookingPlanPriceRule(
        data.code,
        _id,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.payPerBookingPlanRepository.updatePayPerBookingPlanPriceRule(
      payPerBookingPlanId,
      _id,
      user,
      data,
    );
    return (await this.repositories.payPerBookingPlanRepository.getPayPerBookingPlanPriceRule(_id))
      .priceRules[0];
  }

  async payPerBookingPlanPriceRuleSetDeafult(
    payPerBookingPlanId: Types.ObjectId,
    priceRuleId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.payPerBookingPlanRepository.setDeafultPayPerBookingPlanPriceRule(
      payPerBookingPlanId,
      priceRuleId,
      user,
    );
  }

  async payPerBookingPlanPriceRuleStatusUpdate(
    payPerBookingPlanId: Types.ObjectId,
    priceRuleId: Types.ObjectId,
    user: UserDocument,
  ) {
    const priceRule = (
      await this.repositories.payPerBookingPlanRepository.getPayPerBookingPlanPriceRule(priceRuleId)
    ).priceRules[0];
    return await this.repositories.payPerBookingPlanRepository.statusUpdatePayPerBookingPlanPriceRule(
      payPerBookingPlanId,
      priceRuleId,
      !priceRule.status,
      user,
    );
  }

  async payPerBookingPlanPriceRuleDelete(
    payPerBookingPlanId: Types.ObjectId,
    priceRuleId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.payPerBookingPlanRepository.deletePayPerBookingPlanPriceRule(
      payPerBookingPlanId,
      priceRuleId,
      user,
    );
  }

  async channelManagerPlanList(
    page: number,
    pageSize: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    return await this.repositories.channelManagerPlanRepository.listChannelManagerPlan(
      page,
      pageSize,
    );
  }

  async channelManagerPlanCreate(user: UserDocument, data: SubscriptionPlanRequestDto) {
    if (
      await this.repositories.channelManagerPlanRepository.checkCodeForChannelManagerPlan(data.code)
    )
      throw new BadRequestException('Code already exists!');
    return await this.repositories.channelManagerPlanRepository.createChannelManagerPlan(
      user,
      data,
    );
  }

  async channelManagerPlanUpdate(
    channelManagerPlanId: Types.ObjectId,
    user: UserDocument,
    data: SubscriptionPlanRequestDto,
  ) {
    if (
      await this.repositories.channelManagerPlanRepository.checkCodeForChannelManagerPlan(
        data.code,
        channelManagerPlanId,
      )
    )
      throw new BadRequestException('Code already exists!');
    return await this.repositories.channelManagerPlanRepository.updateChannelManagerPlan(
      channelManagerPlanId,
      user,
      data,
    );
  }

  async channelManagerPlanSetDeafult(channelManagerPlanId: Types.ObjectId, user: UserDocument) {
    return await this.repositories.channelManagerPlanRepository.setDeafultChannelManagerPlan(
      channelManagerPlanId,
      user,
    );
  }

  async channelManagerPlanStatusUpdate(channelManagerPlanId: Types.ObjectId, user: UserDocument) {
    return await this.repositories.channelManagerPlanRepository.statusUpdateChannelManagerPlan(
      channelManagerPlanId,
      user,
    );
  }

  async channelManagerPlanDelete(channelManagerPlanId: Types.ObjectId, user: UserDocument) {
    return await this.repositories.channelManagerPlanRepository.deleteChannelManagerPlan(
      channelManagerPlanId,
      user,
    );
  }

  async channelManagerPlanTenureList(
    channelManagerPlanId: Types.ObjectId,
    page: number,
    pageSize: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    return await this.repositories.channelManagerPlanRepository.listChannelManagerPlanTenure(
      channelManagerPlanId,
      page,
      pageSize,
    );
  }

  async channelManagerPlanTenureCreate(
    channelManagerPlanId: Types.ObjectId,
    user: UserDocument,
    data: TenureRequestDto,
  ) {
    const _id = new Types.ObjectId();
    if (
      await this.repositories.channelManagerPlanRepository.checkCodeForChannelManagerPlanTenure(
        data.code,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.channelManagerPlanRepository.createChannelManagerPlanTenure(
      channelManagerPlanId,
      _id,
      user,
      data,
    );
    return (await this.repositories.channelManagerPlanRepository.getChannelManagerPlanTenure(_id))
      .tenures[0];
  }

  async channelManagerPlanTenureUpdate(
    channelManagerPlanId: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
    data: TenureRequestDto,
  ) {
    if (
      await this.repositories.channelManagerPlanRepository.checkCodeForChannelManagerPlanTenure(
        data.code,
        _id,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.channelManagerPlanRepository.updateChannelManagerPlanTenure(
      channelManagerPlanId,
      _id,
      user,
      data,
    );
    return (await this.repositories.channelManagerPlanRepository.getChannelManagerPlanTenure(_id))
      .tenures[0];
  }

  async channelManagerPlanTenureSetDeafult(
    channelManagerPlanId: Types.ObjectId,
    tenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.channelManagerPlanRepository.setDeafultChannelManagerPlanTenure(
      channelManagerPlanId,
      tenureId,
      user,
    );
  }

  async channelManagerPlanTenureStatusUpdate(
    channelManagerPlanId: Types.ObjectId,
    tenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    const tenure = (
      await this.repositories.channelManagerPlanRepository.getChannelManagerPlanTenure(tenureId)
    ).tenures[0];
    return await this.repositories.channelManagerPlanRepository.statusUpdateChannelManagerPlanTenure(
      channelManagerPlanId,
      tenureId,
      !tenure.status,
      user,
    );
  }

  async channelManagerPlanTenureDelete(
    channelManagerPlanId: Types.ObjectId,
    tenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.channelManagerPlanRepository.deleteChannelManagerPlanTenure(
      channelManagerPlanId,
      tenureId,
      user,
    );
  }

  async channelManagerPlanPriceRuleList(
    channelManagerPlanId: Types.ObjectId,
    page: number,
    pageSize: number,
  ): Promise<SubscriptionPlanResponseListDto> {
    return await this.repositories.channelManagerPlanRepository.listChannelManagerPlanPriceRule(
      channelManagerPlanId,
      page,
      pageSize,
    );
  }

  async channelManagerPlanPriceRuleCreate(
    channelManagerPlanId: Types.ObjectId,
    user: UserDocument,
    data: PriceRuleRequestDto,
  ) {
    const _id = new Types.ObjectId();
    if (
      await this.repositories.channelManagerPlanRepository.checkCodeForChannelManagerPlanPriceRule(
        data.code,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.channelManagerPlanRepository.createChannelManagerPlanPriceRule(
      channelManagerPlanId,
      _id,
      user,
      data,
    );
    return (
      await this.repositories.channelManagerPlanRepository.getChannelManagerPlanPriceRule(_id)
    ).priceRules[0];
  }

  async channelManagerPlanPriceRuleUpdate(
    channelManagerPlanId: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
    data: PriceRuleRequestDto,
  ) {
    if (
      await this.repositories.channelManagerPlanRepository.checkCodeForChannelManagerPlanPriceRule(
        data.code,
        _id,
      )
    )
      throw new BadRequestException('Code already exists!');
    await this.repositories.channelManagerPlanRepository.updateChannelManagerPlanPriceRule(
      channelManagerPlanId,
      _id,
      user,
      data,
    );
    return (
      await this.repositories.channelManagerPlanRepository.getChannelManagerPlanPriceRule(_id)
    ).priceRules[0];
  }

  async channelManagerPlanPriceRuleSetDeafult(
    channelManagerPlanId: Types.ObjectId,
    priceRuleId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.channelManagerPlanRepository.setDeafultChannelManagerPlanPriceRule(
      channelManagerPlanId,
      priceRuleId,
      user,
    );
  }

  async channelManagerPlanPriceRuleStatusUpdate(
    channelManagerPlanId: Types.ObjectId,
    priceRuleId: Types.ObjectId,
    user: UserDocument,
  ) {
    const priceRule = (
      await this.repositories.channelManagerPlanRepository.getChannelManagerPlanPriceRule(
        priceRuleId,
      )
    ).priceRules[0];
    return await this.repositories.channelManagerPlanRepository.statusUpdateChannelManagerPlanPriceRule(
      channelManagerPlanId,
      priceRuleId,
      !priceRule.status,
      user,
    );
  }

  async channelManagerPlanPriceRuleDelete(
    channelManagerPlanId: Types.ObjectId,
    priceRuleId: Types.ObjectId,
    user: UserDocument,
  ) {
    return await this.repositories.channelManagerPlanRepository.deleteChannelManagerPlanPriceRule(
      channelManagerPlanId,
      priceRuleId,
      user,
    );
  }

  async subscriptionAsPlanGetOrCreate(
    subscriptionPlanId: Types.ObjectId,
    subscriptionPlanTenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    const subscriptionPlan =
      await this.repositories.subscriptionPlanRepository.getSubscriptionPlan(subscriptionPlanId);
    const subscriptionPlanTenure =
      await this.repositories.subscriptionPlanRepository.getSubscriptionPlanTenure(
        subscriptionPlanTenureId,
      );
    const subcriptionPlanPriceRule =
      await this.repositories.subscriptionPlanRepository.getSubscriptionPlanPriceRuleForOneProperty(
        subscriptionPlanId,
      );

    if (!subscriptionPlan || !subscriptionPlanTenure || !subcriptionPlanPriceRule) {
      throw new BadRequestException('Invalid subscription plan or tenure or price rule');
    }

    let plan = await this.repositories.subscriptionAsPlanRepository.getSubscriptionAsPlan(
      subscriptionPlanId,
      subscriptionPlanTenureId,
    );

    const subscriptionPlanTenureData = subscriptionPlanTenure.tenures[0];
    const subcriptionPlanPriceRuleForOneProperty = subcriptionPlanPriceRule.priceRules[0];
    const subscriptionPlanTenureName = subscriptionPlanTenureData.name;
    const subscriptionPlanTenureValue = subscriptionPlanTenureData.tensureType;
    const interval = subscriptionPlanTenureData.quantity;
    const amount = subcriptionPlanPriceRuleForOneProperty.amount;
    const tax = subcriptionPlanPriceRuleForOneProperty.gstAmount;
    const totalAmount = subcriptionPlanPriceRuleForOneProperty.totalAmount;

    if (!plan) {
      let peroid: 'daily' | 'weekly' | 'monthly' | 'yearly' = 'monthly';

      const subscriptionPlanPriceRuleId = subcriptionPlanPriceRuleForOneProperty._id;

      if (subscriptionPlanTenureValue == SubscriptionTenureType.DAYS) {
        peroid = 'daily';
      } else if (subscriptionPlanTenureValue == SubscriptionTenureType.MONTHLY) {
        peroid = 'monthly';
      } else if (subscriptionPlanTenureValue == SubscriptionTenureType.YEARLY) {
        peroid = 'yearly';
      }
      const amount = (+totalAmount * 100).toString();

      const item = {
        name: `${subscriptionPlan.name}-${subscriptionPlanTenureName}`,
        amount: +(+totalAmount * 100).toString(),
        currency: 'INR',
        description: `${subscriptionPlan.description}`,
      };

      // const razorpayPlanData = await this.razorpayService.createPlan(peroid, interval, item, {
      //   subscriptionPlanId,
      //   subscriptionPlanTenureId,
      //   subscriptionPlanPriceRuleId,
      // });
      plan = await this.repositories.subscriptionAsPlanRepository.createSubscriptionAsPlan(
        subscriptionPlanId,
        subscriptionPlanTenureId,
        subscriptionPlanPriceRuleId,
        user,
      );
      return { plan, subscriptionPlanTenure, subcriptionPlanPriceRule, amount, tax, totalAmount };
    }
    return { plan, subscriptionPlanTenure, subcriptionPlanPriceRule, amount, tax, totalAmount };
  }

  async channelManagerPlanGet(
    channelManagerPlanId: Types.ObjectId,
    channelManagerTenureId: Types.ObjectId,
    user?: UserDocument,
  ) {
    const channelManagerPlan =
      await this.repositories.channelManagerPlanRepository.getChannelManagerPlan(
        channelManagerPlanId,
      );
    const channelManagerPlanTenure =
      await this.repositories.channelManagerPlanRepository.getChannelManagerPlanTenure(
        channelManagerTenureId,
      );
    const channelManagerPlanPriceRule =
      await this.repositories.channelManagerPlanRepository.getChannelManagerPlanPriceRuleForOneProperty(
        channelManagerPlanId,
      );

    if (!channelManagerPlan || !channelManagerPlanTenure || !channelManagerPlanPriceRule) {
      throw new BadRequestException('Invalid channel manager plan or tenure or price rule');
    }

    const channelManagerPlanTenureData = channelManagerPlanTenure.tenures[0];
    const channelManagerPlanPriceRuleForOneProperty = channelManagerPlanPriceRule.priceRules[0];
    const amount = channelManagerPlanPriceRuleForOneProperty.amount;
    const tax = channelManagerPlanPriceRuleForOneProperty.gstAmount;
    const totalAmount = channelManagerPlanPriceRuleForOneProperty.totalAmount;

    return {
      plan: channelManagerPlan,
      channelManagerPlanTenure: channelManagerPlanTenureData,
      channelManagerPlanPriceRule: channelManagerPlanPriceRuleForOneProperty,
      amount,
      tax,
      totalAmount,
    };
  }

  async channelManagerAsPlanGetOrCreate(
    channelManagerPlanId: Types.ObjectId,
    channelManagerTenureId: Types.ObjectId,
    user: UserDocument,
  ) {
    const channelManagerPlan =
      await this.repositories.channelManagerPlanRepository.getChannelManagerPlan(
        channelManagerPlanId,
      );
    const channelManagerPlanTenure =
      await this.repositories.channelManagerPlanRepository.getChannelManagerPlanTenure(
        channelManagerTenureId,
      );

    const channelManagerPlanPriceRule =
      await this.repositories.channelManagerPlanRepository.getChannelManagerPlanPriceRuleForOneProperty(
        channelManagerPlanId,
      );

    if (!channelManagerPlan || !channelManagerPlanTenure || !channelManagerPlanPriceRule) {
      throw new BadRequestException('Invalid channel manager plan or tenure or price rule');
    }

    let plan = await this.repositories.channelManagerAsPlanRepository.getChannelManagerAsPlan(
      channelManagerPlanId,
      channelManagerTenureId,
    );
    const channelManagerPlanTenureData = channelManagerPlanTenure.tenures[0];
    const channelManagerPlanPriceRuleForOneProperty = channelManagerPlanPriceRule.priceRules[0];
    const channelManagerPlanTenureName = channelManagerPlanTenureData.name;
    const channelManagerPlanTenureValue = channelManagerPlanTenureData.tensureType;
    const interval = channelManagerPlanTenureData.quantity;
    const amount = channelManagerPlanPriceRuleForOneProperty.amount;
    const tax = channelManagerPlanPriceRuleForOneProperty.gstAmount;
    const totalAmount = channelManagerPlanPriceRuleForOneProperty.totalAmount;

    if (!plan) {
      let peroid: 'daily' | 'weekly' | 'monthly' | 'yearly' = 'monthly';

      const channelManagerPlanPriceRuleId = channelManagerPlanPriceRuleForOneProperty._id;

      if (channelManagerPlanTenureValue == SubscriptionTenureType.DAYS) {
        peroid = 'daily';
      } else if (channelManagerPlanTenureValue == SubscriptionTenureType.MONTHLY) {
        peroid = 'monthly';
      } else if (channelManagerPlanTenureValue == SubscriptionTenureType.YEARLY) {
        peroid = 'yearly';
      }

      let item;
      let razorpayPlanData = {};
      item = {
        name: `${channelManagerPlan.name}-${channelManagerPlanTenureName}`,
        amount: +(+totalAmount * 100).toString(),
        currency: 'INR',
        description: `${channelManagerPlan.description}`,
      };

      if (amount.toString() !== '0') {
        item = {
          name: `${channelManagerPlan.name}-${channelManagerPlanTenureName}`,
          amount: +(+totalAmount * 100).toString(),
          currency: 'INR',
          description: `${channelManagerPlan.description}`,
        };

        //  razorpayPlanData = await this.razorpayService.createPlan(peroid, interval, item, {
        //   channelManagerPlanId,
        //   channelManagerTenureId,
        //   channelManagerPlanPriceRuleId,
        // });
      }

      plan = await this.repositories.channelManagerAsPlanRepository.createChannelManagerAsPlan(
        channelManagerPlanId,
        channelManagerTenureId,
        channelManagerPlanPriceRuleId,
        user,
      );
      return {
        plan,
        channelManagerPlanTenure,
        channelManagerPlanPriceRule,
        amount,
        tax,
        totalAmount,
      };
    }
    return {
      plan,
      channelManagerPlanTenure,
      channelManagerPlanPriceRule,
      amount,
      tax,
      totalAmount,
    };
  }


  async createPaymentLinkAutoPay(customerData: any, paymentPlanDetails: any, maxAmount: number) {
    try {
      const response = await this.razorpayService.createPaymentLinkAutoPay(customerData, paymentPlanDetails, maxAmount);
      return response;
    } catch (err) {
      return err
    }
  }

  async getHostPlanSetting(razorpaySubscriptionId: string) {
    return await this.repositories.hostPlanSettingRepository.getHostPlanSettingByRazorpaySubscriptionId(
      razorpaySubscriptionId,
    );
  }

  async getHostPlanSettingById(_id: Types.ObjectId) {
    return await this.repositories.hostPlanSettingRepository.getHostPlanSetting(_id);
  }


  async getHostPlanSettingByHost(host: Types.ObjectId) {
    const plan = await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(host);
    return plan;
  }

  async createHostPlanSetting(
    host: Types.ObjectId,
    hostRequestForm: Types.ObjectId,
    startDate: Date,
    billDate: Date,
    dueDate: Date,
    subscriptionAsPlans: any,
    subscriptionAsAddOns: any,
    channelManagerAsPlans: any,
    channelManagerAsAddOns: any,
    user: UserDocument,
  ) {
    return await this.repositories.hostPlanSettingRepository.createHostPlanSetting(
      host,
      hostRequestForm,
      startDate,
      billDate,
      dueDate,
      subscriptionAsPlans,
      subscriptionAsAddOns,
      channelManagerAsPlans,
      channelManagerAsAddOns,
      user,
    );
  }

  async getHostDueByPlanSettingId(hostPlanSetting: Types.ObjectId, dueType: string) {
    return await this.repositories.hostDueRepository.getHostDueByPlanSettingId(
      hostPlanSetting,
      dueType,
    );
  }

  async getHostDueByHost(host: Types.ObjectId) {
    return await this.repositories.hostDueRepository.getHostDueByHost(host);
  }

  async getHostDueByPlanSetting(hostPlanSetting: Types.ObjectId) {
    return await this.repositories.hostDueRepository.getHostDue(
      hostPlanSetting,
    );
  }

  async getHostPlanSettingList(
    page: number,
    pageSize: number,
    host: Types.ObjectId,
    startDate: Date,
    dueDate: Date,
    billDate: Date,
    razorpaySubscriptionStatus: string,
    search?: string,
  ) {
    return await this.repositories.hostPlanSettingRepository.getHostPlanSettingList(
      page,
      pageSize,
      host,
      startDate,
      dueDate,
      billDate,
      razorpaySubscriptionStatus,
      search,
    );
  }

  async createHostDue(
    host: Types.ObjectId,
    hostName: string,
    hostEmail: string,
    hostPhone: string,
    dueStatus: string,
    hostAddress: string,
    hostPlanSetting: Types.ObjectId,
    dueType: string,
    dueDate: Date,
    dueFromDate: Date,
    billDate: Date,
    amount: number,
    tax: number,
    totalAmount: number,
    channelManagerAmount: number,
    channelManagerTax: number,
    propertiesUnderChannelManagerSubscription?: any,
  ) {

    // Check if an active PAID due already covers this period (e.g., Yearly plan)
    const existingActiveDue = await this.repositories.hostDueRepository.checkActiveDueCoverage(host, dueFromDate);
    if (existingActiveDue) {
      console.log(`Skipping due creation: Active PAID due found covering this period for host ${host}`);
      return existingActiveDue;
    }

    const invoiceId =
      await this.repositories.hostInvoiceAndReceiptCounterRepository.generateInvoiceNumber();
    const reciptId =
      await this.repositories.hostInvoiceAndReceiptCounterRepository.generateReceiptNumber();

    let SubscriptionPlan = "SUBSCRIPTION(NO-COMMISSION)"
    if (dueType === DueTypes.CHANNEL_MANAGER_DUE) {
      SubscriptionPlan = "CHANNEL MANAGER SUBSCRIPTION"
      // await lastValueFrom(
      //   this.notificationService.send('triggerActivity', {
      //     activity: 'ADMIN_APPROVED_SUBSCRIPTION_BASED',
      //     context: {
      //       toMail: hostEmail,
      //       userName: hostName,
      //       toGuestWANumber: hostPhone,
      //       paymentLink: '',
      //       totalAmount: totalAmount,
      //       NumberOfListing: propertiesUnderChannelManagerSubscription?.length || 0,
      //       SubscriptionPlan:SubscriptionPlan,
      //       template: {
      //         name: whatsappTemplates?.approved_subscription_based.templateName,
      //         language: {
      //           code: whatsappTemplates.language,
      //         },
      //         components: [
      //           {
      //             type: 'body',
      //             parameters: [
      //               {
      //                 type: 'text',
      //                 text: hostName,
      //               },
      //               {
      //                 type: 'text',
      //                 text: paymentLink,
      //               },
      //               {
      //                 type: 'text',
      //                 text: totalAmount,
      //               },
      //               {
      //                 type: 'text',
      //                 text: 'https://www.youtube.com/@Homeyhuts',
      //               },
      //             ],
      //           },
      //         ],
      //       },
      //     },
      //   }),
      // );
    }
    let paymentLink = ''
    const dueToDate = new Date();
    dueToDate.setDate(dueToDate.getDate() + 14); // Add 14 days

    return await this.repositories.hostDueRepository.createHostDue(
      host,
      hostName,
      hostEmail,
      hostPhone,
      dueStatus,
      hostAddress,
      invoiceId,
      hostPlanSetting,
      dueType,
      dueToDate,
      dueDate,
      dueFromDate,
      billDate,
      amount,
      tax,
      totalAmount,
      reciptId,
      channelManagerAmount,
      channelManagerTax,
      propertiesUnderChannelManagerSubscription,
    );
  }

  async getHostDueList(
    page: number,
    pageSize: number,
    startDate: Date,
    endDate: Date,
    host: Types.ObjectId,
    dueType: string,
    dueStatus: string,
    dueFromDate: Date,
    dueToDate: Date,
    dueDate: Date,
    billDate: Date,
    paymentId: string,
    paymentStatus: string,
    search?: string,
    isChannelManagerActive?: boolean,
    isPaidHost?: boolean,
  ) {

    // Resolve hostIds filter when isChannelManagerActive is provided
    let hostIds: Types.ObjectId[] | undefined = undefined;
    if (isChannelManagerActive !== undefined) {
      hostIds = await this.resolveHostIdsByCMStatus(isChannelManagerActive);

    }

    // Resolve hostPlanSettingIds filter when isPaidHost is provided
    let hostPlanSettingIds: Types.ObjectId[] | undefined = undefined;
    if (isPaidHost !== undefined) {
      hostPlanSettingIds = await this.repositories.hostPlanSettingRepository.getDistinctIdsByIsPaidHost(isPaidHost);
      console.log('Resolved hostPlanSettingIds for isPaidHost filter:', hostPlanSettingIds);
    }

    const hostDue = await this.repositories.hostDueRepository.getHostDueList(
      page,
      pageSize,
      startDate,
      endDate,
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
      hostIds,
      hostPlanSettingIds,
    );

    // Enrich each due with accurate IsChannelManagerActive via TCP call:
    // property service → channelManagerX (checks if any property is connected)
    const modifiedData = await Promise.all(
      hostDue.data.map(async (item) => {
        try {
          // Get user info from host doc via auth service
          const userInfo = await lastValueFrom(
            this.authService.send('get-host-user-with-bank', item.host)
          );

          const userId = userInfo.user._id;

          // Fetch latest property count
          const latestPropertyCount = await this.getPropertyCount(userId);

          // Check CM status via property → channelManagerX TCP call
          const cmResult = await lastValueFrom(
            this.propertyService.send('getConnrectedPropertyByUserId', userId)
          );
          const isActiveCM = (cmResult?.totalConnectedProperties ?? 0) > 0;

          return {
            ...item,
            propertyListCount: latestPropertyCount,
            IsChannelManagerActive: isActiveCM,
          };
        } catch (error) {
          console.error(`Failed to fetch CM status for host ${item.host}:`, error);
          return {
            ...item,
            IsChannelManagerActive: false,
          };
        }
      })
    );

    return {
      ...hostDue,
      data: modifiedData,
    };
  }

  async getDashboardSummary(
    startDate?: Date,
    endDate?: Date,
    host?: Types.ObjectId,
    dueType?: string,
    dueStatus?: string,
    dueFromDate?: Date,
    dueToDate?: Date,
    dueDate?: Date,
    billDate?: Date,
    paymentId?: string,
    paymentStatus?: string,
    search?: string,
    isChannelManagerActive?: boolean,
  ) {
    let hostIds: Types.ObjectId[] | undefined = undefined;
    if (isChannelManagerActive !== undefined) {
      hostIds = await this.resolveHostIdsByCMStatus(isChannelManagerActive);
    }

    return await this.repositories.hostDueRepository.getDashboardSummary(
      startDate,
      endDate,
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
      hostIds,
    );
  }

  async addPropertyToPlan(host: Types.ObjectId, propertyId: Types.ObjectId) {
    try {
      const plan = await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(
        new Types.ObjectId(host),
      );
      if (!plan) {
        throw new NotFoundException('Host plan not found');
      }
      await this.repositories.hostDueRepository.addPropertyToPlan(plan._id, propertyId);
      return await this.repositories.hostPlanSettingRepository.addPropertyToPlan(
        plan._id,
        propertyId,
      );
    } catch (error) {
      console.log('error', error);
    }
  }

  async addChannelManagerToPlan(host: Types.ObjectId, propertyId: Types.ObjectId) {
    try {
      const plan = await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(
        new Types.ObjectId(host),
      );
      if (!plan) {
        throw new NotFoundException('Host plan not found');
      }
      await this.repositories.hostDueRepository.addChannelManagerPropertyToPlan(
        plan._id,
        propertyId,
      );
      return await this.repositories.hostPlanSettingRepository.addChannelManagerToPlan(
        plan._id,
        propertyId,
      );
    } catch (error) {
      console.log('error', error);
    }
  }

  async removeChannelManagerFromPlan(host: Types.ObjectId, propertyId: Types.ObjectId) {
    const plan = await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(
      new Types.ObjectId(host),
    );
    await this.repositories.hostDueRepository.removeChannelManagerPropertyFromPlan(
      plan._id,
      propertyId,
    );
    return await this.repositories.hostPlanSettingRepository.removeChannelManagerFromPlan(
      plan._id,
      propertyId,
    );
  }

  async removePropertyFromPlan(host: Types.ObjectId, propertyId: Types.ObjectId) {
    const plan = await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(
      new Types.ObjectId(host),
    );
    await this.repositories.hostDueRepository.removePropertyFromPlan(plan._id, propertyId);
    return await this.repositories.hostPlanSettingRepository.removePropertyFromPlan(
      plan._id,
      propertyId,
    );
  }

  async sendDueReminder(dueId: Types.ObjectId) {
    const host = await this.repositories.hostDueRepository.getHostDueById(dueId);
    if (!host) {
      throw new NotFoundException('Host not found');
    }

    // Send reminder via notification service
    try {
      await lastValueFrom(
        this.notificationService.send('triggerActivity', {
          activity: 'HOST_DUE_REMINDER',
          context: {
            toMail: host.hostEmail,
            toHostWANumber: host.hostPhone,
            hostName: host.hostName,
            dueAmount: host.totalAmount,
            dueDate: host.dueDate,
            template: {
              name: whatsappTemplates?.host_due_reminder.templateName,
              language: {
                code: whatsappTemplates.language,
              },
              components: [
                {
                  type: 'body',
                  parameters: [
                    {
                      type: 'text',
                      text: host.hostName,
                    },
                    {
                      type: 'text',
                      text: host.totalAmount.toString(),
                    },
                    {
                      type: 'text',
                      text: new Date(host.dueDate).toLocaleDateString(),
                    },
                  ],
                },
              ],
            },
          },
        }),
      );

      // Log successful email notification
      await this.repositories.hostDueRepository.addNotificationLog(dueId, {
        timestamp: new Date(),
        type: 'email',
        channel: 'reminder',
        recipient: host.hostEmail,
        status: 'sent',
        templateName: 'HOST_DUE_REMINDER',
        content: {
          hostName: host.hostName,
          dueAmount: host.totalAmount,
          dueDate: host.dueDate
        }
      });

      // Log successful WhatsApp notification
      await this.repositories.hostDueRepository.addNotificationLog(dueId, {
        timestamp: new Date(),
        type: 'whatsapp',
        channel: 'reminder',
        recipient: host.hostPhone,
        status: 'sent',
        templateName: whatsappTemplates?.host_due_reminder.templateName,
        content: {
          hostName: host.hostName,
          dueAmount: host.totalAmount,
          dueDate: host.dueDate
        }
      });

    } catch (error) {
      // Log failed notification
      await this.repositories.hostDueRepository.addNotificationLog(dueId, {
        timestamp: new Date(),
        type: 'email',
        channel: 'reminder',
        recipient: host.hostEmail,
        status: 'failed',
        errorMessage: error.message
      });

      console.log(error);
    }
  }

  async markDueAsPaid(dueId: Types.ObjectId) {
    const due = await this.repositories.hostDueRepository.getHostDueById(dueId);
    if (!due) {
      throw new NotFoundException('Host due not found');
    }
    // Update due with payment information
    const updatedDue = await this.repositories.hostDueRepository.markDueAsPaid(dueId);
    return updatedDue;
  }

  async updateTrialDueDates(
    dueId: Types.ObjectId,
    billDate: Date,
    dueFromDate: Date,
    dueToDate: Date,
  ) {
    const due = await this.repositories.hostDueRepository.getHostDueById(dueId);
    if (!due) {
      throw new NotFoundException('Host due not found');
    }
    if (due.dueStatus !== 'FREE_TRIAL') {
      throw new BadRequestException('Due is not in FREE_TRIAL status');
    }
    const updated = await this.repositories.hostDueRepository.updateTrialDueDates(
      dueId,
      new Date(billDate),
      new Date(dueFromDate),
      new Date(dueToDate),
    );
    return updated;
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

  async getPlanType(userId: Types.ObjectId) {
    const hostData = await lastValueFrom(this.authService.send('get-host-by-user', userId))
    return {
      planType: hostData?.planType,
    }
  }

  async getConnrectedPropertyByUserId(userId: Types.ObjectId) {
    try {
      const propertyList = await lastValueFrom(
        this.propertyService.send('getConnrectedPropertyByUserId', userId),
      );
      return propertyList;
    } catch (err) {
      console.log('err', err);
      return {};
    }
  }
  async getUserDetails(userId: Types.ObjectId) {
    const user = await lastValueFrom(this.authService.send('getUserById', userId));
    const userDetails = {
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      mobile: user.mobile,
    };
    return userDetails;
  }

  async createPayPerBookingPlan(
    payPerPlanRequestDto: PayPerPlanRequestDto,
    hostRequestForm: any,
    user: Types.ObjectId,
  ) {
    let hostData: any;
    try {
      let planType = hostRequestForm.planType || PlanTypes.PAY_PER_BOOKING;

      await this.webhookService.updateUserAsHost(user, planType);

      hostData = await lastValueFrom(this.authService.send('get-host-by-user', { user }));

      const res = await this.repositories.payPerBookingHostPlanRepository.createPayPerBookingHostPlan(
        hostData._id,
        hostRequestForm,
        new Date(payPerPlanRequestDto?.startDate),
        payPerPlanRequestDto?.payPerBookingPlanId,
      );
      if (hostRequestForm) {
        await lastValueFrom(
          this.notificationService.send('triggerActivity', {
            activity: 'ADMIN_APPROVED_PAY_PER_BOOKING_BASED',
            context: {
              toMail: hostRequestForm.formData.email,
              userName: hostRequestForm.formData.fullName,
              youtubelink: '',
            },
          }),
        );
      }
      return res;
    } catch (error) {
      console.log('error2', error);
    }
  }

  async getPayPerBooingPlanHostSetting(hostRequestFromId: Types.ObjectId) {
    return await this.repositories.payPerBookingHostPlanRepository.findPayPerBookingHostPlanByHostRequestForm(
      hostRequestFromId,
    );
  }

  async getPayPerBookingPlanByHostId(hostId: Types.ObjectId) {
    return await this.repositories.payPerBookingHostPlanRepository.findPayPerBookingHostPlanByHost(
      hostId,
    );
  }

  async getHostPlanSettingUserId(userId: Types.ObjectId) {
    const hostData = await lastValueFrom(this.authService.send('get-host-by-user', userId))
    return await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(hostData._id);
  }

  async getHostPlanPayPerBooking(hostRequestForm: Types.ObjectId) {
    const hostPlanSetting = await this.repositories.payPerBookingHostPlanRepository.findPayPerBookingHostPlanByHostRequestForm(hostRequestForm);
    if (hostPlanSetting) {
      return hostPlanSetting;
    }
    return {
      status: false,
      message: 'Host Plan Setting not found',
    }
  }

  async deactivateChannelManagerIfNoProperties(hostId: Types.ObjectId) {
    const hostPlanSetting =
      await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(hostId);
    await this.repositories.hostPlanSettingRepository.deactivateChannelManagerIfNoProperties(
      hostPlanSetting._id,
    );
    return true;
  }

  async getPlanTypeUserId(planType: string, userId: Types.ObjectId) {
    const hostData = await lastValueFrom(this.authService.send('get-host-by-user', userId))
    const currentDate = new Date();

    if (planType === 'SUBSCRIPTION') {

      const hostPlanSetting = await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(hostData._id);
      if (!hostPlanSetting) {
        return {
          planType: hostData?.planType,
        }
      }
      const plan = await this.repositories.subscriptionPlanRepository.getSubscriptionPlanByHost(hostPlanSetting?.subscriptionAsPlans[0]?.subscriptionAsPlan?._id);
      let channelManagerPlan = null;
      if (hostPlanSetting.channelManagerAsPlans && hostPlanSetting.channelManagerAsPlans.length > 0) {


        channelManagerPlan = await this.repositories.channelManagerPlanRepository.getChannelManagerPlanByHost(hostPlanSetting?.channelManagerAsPlans[0]?.channelManagerAsPlan?._id);
      }
      const currentBillingCycleStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const currentBillingCycleEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0, 23, 59, 59, 999);

      const existingCurrentDue = await this.repositories.hostDueRepository.getHostDueByDateRange(
        hostPlanSetting._id,
        currentBillingCycleStart,
        currentBillingCycleEnd
      );
      console.log('existingCurrentDue', existingCurrentDue);
      return {
        status: true,
        startDate: hostPlanSetting?.startDate,
        plan,
        channelManagerPlan,
        dueDate: hostPlanSetting?.dueDate,
        billDate: hostPlanSetting?.billDate,
        razorpaySubscriptionId: hostPlanSetting?.razorpaySubscriptionId,
        hostPlanSettingId: hostPlanSetting?._id,
        paymentStatus: existingCurrentDue?.dueStatus,
        razorpaySubscriptionStatus: hostPlanSetting?.razorpaySubscriptionStatus,
        razorpaySubscriptionData: hostPlanSetting?.razorpaySubscriptionData,
        razorpaySubscriptionURL: hostPlanSetting?.razorpaySubscriptionURL,
        paymentDate: existingCurrentDue?.paymentDate,
      }

    }
    if (planType === 'PAY_PER_BOOKING') {

      const payperBookinghostPlanSetting = await this.repositories.payPerBookingHostPlanRepository.findPayPerBookingHostPlanByHost(hostData._id);
      if (!payperBookinghostPlanSetting) {
        return {
          planType: hostData?.planType,
        }
      }
      const result = await this.repositories.payPerBookingPlanRepository.getPayPerBookingPlan(payperBookinghostPlanSetting?.payPerBookingPlanId);
      const hostPlanSetting = await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(hostData._id);
      let channelManagerPlan = null;
      if (hostPlanSetting && hostPlanSetting.channelManagerAsPlans && hostPlanSetting.channelManagerAsPlans.length > 0) {
        channelManagerPlan = await this.repositories.channelManagerPlanRepository.getChannelManagerPlanByHost(hostPlanSetting?.channelManagerAsPlans[0]?.channelManagerAsPlan?._id);
      }

      const latestDueList = await this.repositories.hostDueRepository.getLatestHostDue(hostPlanSetting._id);
      const latestDue = latestDueList?.[0]; // Get the most recent one overall

      return {
        status: true,
        startDate: payperBookinghostPlanSetting[0]?.startDate,
        plan: [result],
        channelManagerPlan,
        dueDate: hostPlanSetting?.dueDate,
        billDate: hostPlanSetting?.billDate,
        razorpaySubscriptionId: hostPlanSetting?.razorpaySubscriptionId,
        hostPlanSettingId: hostPlanSetting?._id,
        paymentStatus: latestDue?.dueStatus,
        razorpaySubscriptionStatus: hostPlanSetting?.razorpaySubscriptionStatus,
        razorpaySubscriptionData: hostPlanSetting?.razorpaySubscriptionData,
        razorpaySubscriptionURL: hostPlanSetting?.razorpaySubscriptionURL,
        paymentDate: latestDue?.paymentDate,

      }
    }
    return {
      planType: hostData?.planType,
    }
  }


  async getPlanTypeUserIdBooking(planType: string, userId: Types.ObjectId) {
    const hostData = await lastValueFrom(this.authService.send('get-host-by-user', userId))
    if (planType === 'SUBSCRIPTION') {
      const hostPlanSetting = await this.repositories.hostPlanSettingRepository.getHostPlanSettingByHost(hostData._id);
      return hostPlanSetting
      //return await this.repositories.subscriptionPlanRepository.getSubscriptionPlan(subscriptionAsId);
    }

    if (planType === 'PAY_PER_BOOKING') {
      const payperBookinghostPlanSetting = await this.repositories.payPerBookingHostPlanRepository.findPayPerBookingHostPlanByHost(hostData._id);
      if (!payperBookinghostPlanSetting) {
        return {

        }
      }
      return await this.repositories.payPerBookingPlanRepository.getPayPerBookingPlan(payperBookinghostPlanSetting.payPerBookingPlanId);
    }
    return {};
  }

  async updatePricePlanPayPerBooking(userId: Types.ObjectId, payPerBookingPlanId: Types.ObjectId) {
    try {
      const hostData = await lastValueFrom(this.authService.send('get-host-by-user', userId));
      return await this.repositories.payPerBookingHostPlanRepository.updatePricePlanPayPerBooking(
        hostData._id,
        payPerBookingPlanId,
      );
    } catch (error) {
      console.log('error', error);
      return {};
    }
  }

  async updateHostPlanSettingPayPerBooking(planSettingId: Types.ObjectId) {
    return await this.repositories.hostPlanSettingRepository.updateHostPlanSettingPayPerBooking(
      planSettingId,
    );
  }

  // async createRazorpayAddOn(subscriptionId: string, totalAmount: number) {
  //   const item = {
  //     name: 'Additional Properties',
  //     amount: totalAmount * 100,
  //     currency: 'INR',
  //     description: 'Additional properties charge'
  //   };
  //   const quantity = 1;
  //   try {
  //     const razorpayAddOnData = await this.razorpayService.addAddon(subscriptionId, item, quantity);
  //     return razorpayAddOnData;
  //   } catch(error) {
  //     throw error;
  //   }
  // }

  async updateHostPlanSettingChannelManager(planSettingId: Types.ObjectId, channelManagerAsPlans: any[], channelManagerAsAddOns: any[], razorpayAddOnId: string) {
    return await this.repositories.hostPlanSettingRepository.updateHostPlanSettingChannelManager(
      planSettingId,
      channelManagerAsPlans,
      channelManagerAsAddOns,
      razorpayAddOnId,
    );
  }

  async getPlanListPayPerBooking(page: number, pageSize: number, search: string) {
    return await this.repositories.payPerBookingHostPlanRepository.getPlanListPayPerBooking(page, pageSize, search);
  }

  // set planType to User 
  async planCreate(userId: Types.ObjectId) {
    try {
      const checkHostFromRequestForm = await this.repositories.hostRequestFormRepository.getHostRequestFormByUserId(userId);



      const hostData = await lastValueFrom(this.authService.send('getUserById', userId));
      //getHostByUserId
      const host = await this.getHostByUserId(userId);

      let code = "EBP";
      let channelManagerCode = "ZERO";
      const subscriptionPlan = await this.repositories.subscriptionPlanRepository.getDefaultPlanByCode(code);
      const channelManagerPlan = await this.repositories.channelManagerPlanRepository.getPlanByCode(channelManagerCode);
      const user = {
        _id: userId,
        userType: hostData?.userType || ' ',
        userSubType: hostData?.userSubType || ' ',
        firstName: hostData?.firstName || ' ',
        lastName: hostData?.lastName || ' ',
        email: hostData?.email || ' ',
        mobile: hostData?.mobile || ' ',
        address: hostData?.address || ' ',
      }


      const startDate = new Date();
      const billDate = new Date();
      const dueDate = new Date();
      const dueToDate = new Date();
      dueToDate.setMonth(dueToDate.getMonth() + 1);

      // Calculate Trial Period Dates
      const trialStartDate = new Date();
      const trialEndDate = new Date();
      trialEndDate.setDate(trialEndDate.getDate() + 30); // Add 30 days

      let subscriptionAsPlans = null;
      let subscriptionAsAddOns = null;
      let channelManagerAsPlans = null;
      let channelManagerAsAddOns = null;
      let amount = 0;
      let tax = 0;
      let totalAmount = 0;
      let channelManagerAmount = 0;
      let channelManagerTax = 0;
      let plan = null;
      let channelManager = null;

      plan = await this.subscriptionAsPlanGetOrCreate(
        subscriptionPlan?._id,
        subscriptionPlan?.tenures[0]._id,
        user,
      );

      channelManager = await this.channelManagerAsPlanGetOrCreate(
        channelManagerPlan?._id,
        channelManagerPlan?.tenures[0]._id,
        user,
      );

      let dueType = DueTypes.CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE;
      subscriptionAsPlans = [
        {
          createdBy: userId,
          subscriptionAsPlan: plan?.plan?._id,
          validFrom: startDate,
          amount: subscriptionPlan?.priceRules[0]?.amount,
          tax: subscriptionPlan?.priceRules[0]?.gstAmount,
          totalAmount: subscriptionPlan?.priceRules[0]?.totalAmount,
        },
      ];
      amount += Number(subscriptionPlan?.priceRules[0]?.amount);
      tax += Number(subscriptionPlan?.priceRules[0]?.gstAmount);
      totalAmount += Number(subscriptionPlan?.priceRules[0]?.totalAmount);
      channelManagerAmount += Number(channelManagerPlan?.priceRules[0]?.amount);
      channelManagerTax += Number(channelManagerPlan?.priceRules[0]?.gstAmount);
      channelManagerAmount += Number(channelManagerPlan?.priceRules[0]?.totalAmount);
      channelManagerAsPlans = [
        {
          createdBy: userId,
          channelManagerAsPlan: channelManager?.plan?._id,
          validFrom: startDate,
          amount: Number(channelManagerPlan?.priceRules[0]?.amount),
          tax: Number(channelManagerPlan?.priceRules[0]?.gstAmount),
          totalAmount: Number(channelManagerPlan?.priceRules[0]?.totalAmount),
        },
      ];
      amount += Number(channelManagerPlan?.priceRules[0]?.amount);
      tax += Number(channelManagerPlan?.priceRules[0]?.gstAmount);
      totalAmount += Number(channelManagerPlan?.priceRules[0]?.totalAmount);
      const invoiceId =
        await this.repositories.hostInvoiceAndReceiptCounterRepository.generateInvoiceNumber();
      const reciptId =
        await this.repositories.hostInvoiceAndReceiptCounterRepository.generateReceiptNumber();

      // Check if host plan setting already exists for this user
      let hostPlanSetting;
      const existingPlanSetting = await this.repositories.hostPlanSettingRepository.getHostPlanSetting(checkHostFromRequestForm?._id);

      if (existingPlanSetting) {
        // Return existing plan setting if found
        hostPlanSetting = existingPlanSetting;
      } else {
        // Create new plan setting only if none exists
        hostPlanSetting = await this.repositories.hostPlanSettingRepository.createHostPlanSetting(
          host?._id,
          checkHostFromRequestForm?._id || null,
          startDate,
          billDate,
          dueDate,
          subscriptionAsPlans,
          subscriptionAsAddOns,
          channelManagerAsPlans,
          channelManagerAsAddOns,
          user || null,
          true, // isTrialPeriod
          trialStartDate,
          trialEndDate,
          RazorpaySubscriptionStatus.TRIAL
        );
      }
      //
      //add that if due already create for today date then don't create due again
      // Check if a due already exists for today's date
      const today = new Date();
      const startOfDay = new Date(today);
      startOfDay.setHours(0, 0, 0, 0);

      const endOfDay = new Date(today);
      endOfDay.setHours(23, 59, 59, 999);

      let hostDue;
      const existingDue = await this.repositories.hostDueRepository.getHostDueByDateRange(
        hostPlanSetting?._id,
        startOfDay,
      );

      if (existingDue) {
        // Return existing due if found for today's date
        hostDue = existingDue;
      } else {
        // Create due with ₹0 amount during trial period for tracking purposes
        hostDue = await this.repositories.hostDueRepository.createHostDue(
          host?._id,
          hostData?.firstName + ' ' + hostData?.lastName,
          hostData?.email,
          hostData?.phone,
          DueStatus.FREE_TRIAL, // Mark as FREE_TRIAL for trial period
          '',
          invoiceId,
          hostPlanSetting?._id,
          DueTypes.TRIAL_DUE, // Use TRIAL_DUE type
          trialEndDate, // dueToDate = trial end date (Day 14)
          trialEndDate, // dueDate = trial end date
          trialStartDate, // dueFromDate = trial start date (Day 1)
          billDate,
          0, // amount = 0 for trial period
          0, // tax = 0 for trial period
          0, // totalAmount = 0 for trial period
          reciptId,
          0, // channelManagerAmount = 0 for trial period
          0, // channelManagerTax = 0 for trial period
          null,
        );
      }

      // Log account creation notification to the due
      if (hostDue?._id) {
        try {
          await this.repositories.hostDueRepository.addNotificationLog(
            hostDue._id,
            {
              timestamp: new Date(),
              type: 'email',
              channel: 'account_created',
              recipient: hostData?.email || '',
              status: 'sent',
              templateName: 'LIST_FROM_MAIL',
            }
          );
        } catch (logError) {
          console.log('Error logging notification:', logError);
        }
      }

      // Update host user subscription status to 'trial'
      try {
        await lastValueFrom(
          this.authService.send('update-host-subscription-status', {
            hostId: host?._id,
            subscriptionStatus: 'trial',
          })
        );
      } catch (error) {
        console.log('Error updating host subscription status:', error);
      }

      return {
        status: true,
        hostPlanSetting: hostPlanSetting,
        hostDue: hostDue,
        message: `Trial period activated. Trial ends on ${trialEndDate.toLocaleDateString()}`,
      }

    } catch (error) {
      console.log("error", error)
      return {
        status: false,
        hostPlanSetting: null,
      }
    }

  }

  async planCreatePayPerBooking(userId: Types.ObjectId) {
    const hostRequestForm = await this.repositories.hostRequestFormRepository.getHostRequestFormByUser(userId);
    await this.repositories.hostRequestFormRepository.updateHostRequestForm(hostRequestForm?._id, {
      formStatus: RequestFormStatus.APPROVED,
    });
    const hostData = await lastValueFrom(this.authService.send('get-host-by-user', userId));
    const hostSetting =
      await this.getHostPlanSettingByHost(hostData?._id);
    if (!hostSetting) {
      const payPerBookingPlan = await this.repositories.payPerBookingPlanRepository.getDefaultPlan();
      const startDate = new Date();
      const res = await this.repositories.payPerBookingHostPlanRepository.createPayPerBookingHostPlan(
        hostData?._id,
        hostRequestForm?._id || null,
        startDate,
        payPerBookingPlan?._id
      );
      return {
        status: true,
        payPerBookingHostPlan: res,
      }
    }
    return {
      status: false,
      payPerBookingHostPlan: null,
    }
  }

  async getPropertyCount(userId: Types.ObjectId) {
    const propertyCount = await lastValueFrom(this.propertyService.send('getPropertyUserForPayment', userId));
    if (propertyCount) {
      return propertyCount.totalCount;
    }
    console.log('Property count not found for user:', propertyCount);
    return 0;
  }

  // Resolves host doc IDs for hosts whose properties are (or are not) connected to CM.
  // Flow: property service (users.userId, IsChannelManager:true) → auth get-host-by-user → host doc IDs
  // Resolves host doc IDs based on real-time CM connection status.
  // Flow: property service → channelManagerX (getAllConnectedHHPropertyIds)
  //       → property repo (users.userId for those properties)
  //       → auth service (get-host-by-user per userId) → host doc IDs
  async resolveHostIdsByCMStatus(isChannelManagerActive: boolean): Promise<Types.ObjectId[]> {
    try {
      // Step 1: Get userIds of hosts with real-time CM connection via property service
      // (property service internally calls channelManagerX → getAllConnectedHHPropertyIds)
      const cmUserIds: string[] = await lastValueFrom(
        this.propertyService.send('getHostUserIdsWithCMConnection', {})
      );

      if (!cmUserIds || cmUserIds.length === 0) {
        if (isChannelManagerActive) {
          return []; // No CM-connected hosts → $in: [] → 0 results
        } else {
          // All hosts have no CM → return all host IDs from dues
          return await this.repositories.hostDueRepository.getDistinctHostIds();
        }
      }

      // Step 2: Convert userIds → host doc IDs via auth service (parallel)
      const hostDocs = await Promise.all(
        cmUserIds.map(async (userId) => {
          try {
            return await lastValueFrom(
              this.authService.send('get-host-by-user', userId)
            );
          } catch {
            return null;
          }
        })
      );

      const cmHostIds: Types.ObjectId[] = hostDocs
        .filter((h) => h && h._id)
        .map((h) => new Types.ObjectId(h._id));

      if (isChannelManagerActive) {
        return cmHostIds;
      } else {
        // Hosts in dues that are NOT in CM-active list
        const allHostIds: Types.ObjectId[] = (await this.repositories.hostDueRepository.getDistinctHostIds()).filter(Boolean);
        const cmHostIdStrings = new Set(cmHostIds.filter(Boolean).map((id) => id.toString()));
        const nonCmHostIds = allHostIds.filter((id) => !cmHostIdStrings.has(id.toString()));
        console.log(`[resolveHostIdsByCMStatus] allHostIds=${allHostIds.length}, cmHostIds=${cmHostIds.length}, nonCmHostIds=${nonCmHostIds.length}`);
        return nonCmHostIds;
      }
    } catch (error) {
      console.error('Error resolving host IDs by CM status:', error);
      if (!isChannelManagerActive) {
        // Fallback: return all host IDs so false-filter doesn't silently return empty
        return await this.repositories.hostDueRepository.getDistinctHostIds();
      }
      return [];
    }
  }



  async createPaymentLinkForExistingUser(userId: Types.ObjectId, dueId?: string) {
    try {
      // Get the host plan setting for the user

      const host = await lastValueFrom(this.authService.send('get-host-user-with-host-id', userId));
      if (host.length === 0) {
        throw new BadRequestException('Host not found for the given userId');
      }
      const hostData = await this.getFromUserId(host[0]._id);
      const hostPlanSetting = await this.getHostPlanSettingByHost(userId)

      if (!hostPlanSetting.IsPaidHost) {
        throw new BadRequestException('User Mark as not PAID USER ');
      }


      // const hostRequestForm = await this.repositories.hostRequestFormRepository.getHostRequestFormByUser(userId);
      // if (!hostRequestForm) {
      //   throw new BadRequestException('No active plan found for this user');
      // }


      // if (!hostRequestForm.IsPaidHost) {
      //   throw new BadRequestException('User Mark as not PAID USER ');
      // }

      // if (!hostPlanSetting) {
      //   throw new BadRequestException('No active plan found for this user');
      // }

      // If dueId is provided, fetch and process specific due
      if (dueId) {
        const specificDue = await this.repositories.hostDueRepository.getHostDueById(new Types.ObjectId(dueId));
        if (!specificDue) {
          throw new BadRequestException('Due not found');
        }

        if (specificDue.dueStatus === DueStatus.PAID) {
          return {
            message: 'Duty is already paid',
            paymentStatus: 'PAID',
            totalAmount: Number(specificDue.totalAmount),
          };
        }

        // Check if payment link already exists and is not expired
        if (specificDue.paymentLink) {
          const paymentData = (specificDue.paymentData as any) || {};
          let isValid = true;

          // 1. Check Razorpay status if available
          if (paymentData.status === 'expired' || paymentData.status === 'cancelled') {
            isValid = false;
          }

          // 2. Check created_at with 15-day window
          if (isValid && paymentData.created_at) {
            const createdAt = new Date(paymentData.created_at * 1000);
            const expiryDate = new Date(createdAt);
            expiryDate.setDate(expiryDate.getDate() + 15); // 15 days validity

            if (new Date() > expiryDate) {
              isValid = false;
            }
          }

          // 3. Check explicit expire_by
          if (isValid && paymentData.expire_by) {
            const expireBy = new Date(paymentData.expire_by * 1000);
            if (new Date() > expireBy) {
              isValid = false;
            }
          }

          if (isValid && specificDue.paymentLink) {
            return {
              paymentLink: specificDue.paymentLink,
              due: specificDue,
              totalAmount: Number(specificDue.totalAmount),
              message: 'Existing valid payment link returned'
            };
          }
          console.log('Existing link for specific due is expired or invalid. Status:', paymentData.status);
        }

        // Get the subscription plan details
        const subscriptionPlan = hostPlanSetting.subscriptionAsPlans?.[0];
        if (!subscriptionPlan) {
          throw new BadRequestException('No subscription plan found');
        }


        let planDetails = await this.repositories.subscriptionPlanRepository.getSubscriptionPlanByHost(
          subscriptionPlan.subscriptionAsPlan._id
        );

        // Generate link for specific due
        const paymentPlanDetails = {
          amount: Number(specificDue.totalAmount),
          description: 'Homeyhuts Subscription Plan Payment',
          receipt: `Receipt_${Date.now()}`,
          notes: {
            planTypeDescription: "HOMEYHUTS SUBSCRIPTION_PLAN_PAYMENT",
            hostDueId: specificDue._id.toString(), // Important: Include dueId
            subscriptionPlanId: subscriptionPlan.subscriptionAsPlan._id.toString(),
            amount: Number(specificDue.amount),
            tax: Number(specificDue.tax) || 0,
            totalAmount: Number(specificDue.totalAmount),
            tenureType: 'monthly',
            billingCycle: UPIAutoPayFrequency,
            planType: "SUBSCRIPTION_PLAN",
            hostId: host[0]._id.toString(),
            userId: userId.toString(),
            hostRequestFormId: hostData?._id?.toString(),
            isExitingUser: true,
          }
        };

        const formData = hostData?.formData as any;
        const customerData = {
          name: formData?.fullName,
          email: formData?.email,
          phone: formData?.mobile,
        };

        const paymentLink = await this.razorpayService.createPaymentLinkAutoPay(
          customerData,
          paymentPlanDetails,
          Number(specificDue.totalAmount)
        );

        // Update the due with the new payment link info if needed, or just return it
        // We might want to update the due status to PENDING if it was FAILED/CREATED
        await this.repositories.hostDueRepository.updateHostDue(
          specificDue._id,
          DueStatus.PENDING,
          paymentLink.id,
          new Date(),
          paymentLink,
          paymentLink.status
        )

        return {
          paymentLink: paymentLink.short_url,
          due: specificDue,
          totalAmount: Number(specificDue.totalAmount),
          message: 'Payment link generated for due'
        };
      }


      // Check if subscription is already active/charged/completed
      if (hostPlanSetting.razorpaySubscriptionStatus === 'subscription.charged' ||
        hostPlanSetting.razorpaySubscriptionStatus === 'subscription.completed' ||
        hostPlanSetting.razorpaySubscriptionStatus === 'subscription.activated') {
        return {
          message: 'User subscription is already active and paid',
          paymentStatus: 'ACTIVE',
          totalAmount: 0,
        };
      }

      // Get current property count
      const propertyCount = await this.getPropertyCount(userId);
      const propertyCountValue = propertyCount

      // Check if there's already an unpaid/pending due for the current billing cycle
      const currentDate = new Date();

      // Check if there's already a due for the current month
      const currentBillingCycleStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const currentBillingCycleEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0, 23, 59, 59, 999);

      const existingCurrentDue = await this.repositories.hostDueRepository.getHostDueByDateRange(
        hostPlanSetting._id,
        currentBillingCycleStart,
        currentBillingCycleEnd
      );
      console.log('existingCurrentDue', existingCurrentDue);

      // If there's an existing PAID due for current month, allow creating new payment link (for next month/additional charges)
      // Only block if there's an existing due that is CREATED or PENDING (not PAID or FAILED)
      if (existingCurrentDue && (existingCurrentDue.dueStatus === 'CREATED' || existingCurrentDue.dueStatus === 'PENDING')) {
        // Check if the existing due has a valid payment link
        if (existingCurrentDue.paymentLink) {
          const paymentData = (existingCurrentDue.paymentData as any) || {};
          let isValid = true;

          if (paymentData.status === 'expired' || paymentData.status === 'cancelled') {
            isValid = false;
          }

          if (isValid && paymentData.created_at) {
            const createdAt = new Date(paymentData.created_at * 1000);
            const expiryDate = new Date(createdAt);
            expiryDate.setDate(expiryDate.getDate() + 15);
            if (new Date() > expiryDate) isValid = false;
          }

          if (isValid) {
            return {
              message: 'A payment link for the current billing period already exists and is valid',
              paymentStatus: existingCurrentDue.dueStatus,
              totalAmount: Number(existingCurrentDue.totalAmount) || 0,
              dueStatus: existingCurrentDue.dueStatus,
              dueType: existingCurrentDue.dueType,
              paymentLink: existingCurrentDue.paymentLink,
              existingDue: existingCurrentDue,
            };
          }
        }

        // If we reach here, either there's no link or it's expired.
        // We will proceed to generate a new link below, but we must ensure we update this specific due.
        console.log('Existing due link is missing or expired. Proceeding to generate new link for existing due:', existingCurrentDue._id);
      }

      if (existingCurrentDue && existingCurrentDue.dueStatus === 'PAID') {
        return {
          message: 'User has already paid for the subscription',
          paymentStatus: 'PAID',
          totalAmount: existingCurrentDue.amount || 0,
        };
      }



      // Get the subscription plan details
      const subscriptionPlan = hostPlanSetting.subscriptionAsPlans?.[0];
      if (!subscriptionPlan) {
        throw new BadRequestException('No subscription plan found');
      }


      let planDetails = await this.repositories.subscriptionPlanRepository.getSubscriptionPlanByHost(
        subscriptionPlan.subscriptionAsPlan._id
      );

      // Check if current plan code is EBP and update to NEW_UPDATE_PLAN
      if (planDetails?.[0]?.code === 'EBP') {
        console.log('Current plan is EBP, updating to NEW_UPDATE_PLAN');

        // Get the NEW_UPDATE_PLAN
        const newPlan = await this.repositories.subscriptionPlanRepository.getDefaultPlanByCode('NEW_UPDATE_PLAN');

        if (!newPlan) {
          throw new BadRequestException('NEW_UPDATE_PLAN not found in the system');
        }

        // Create or get the subscription as plan for NEW_UPDATE_PLAN
        const formData = hostData?.formData as any;
        const user = {
          _id: userId,
          userType: formData?.userType || '',
          userSubType: formData?.userSubType || '',
          firstName: formData?.fullName || '',
          lastName: formData?.fullName || '',
          email: formData?.email || '',
          mobile: formData?.mobile || '',
          address: formData?.address || '',
        };
        const newSubscriptionAsPlan = await this.subscriptionAsPlanGetOrCreate(
          newPlan._id,
          newPlan.tenures[0]._id,
          user,
        );

        // Update the host plan setting with the new plan
        await this.repositories.hostPlanSettingRepository.updateHostPlanSettingSubscriptionPlan(
          hostPlanSetting._id,
          newSubscriptionAsPlan.plan._id
        );

        // Update planDetails with the new plan
        planDetails = [newPlan];
        console.log('Plan updated to NEW_UPDATE_PLAN successfully');
      }


      // Find the appropriate price rule for the property count
      const priceRule = planDetails[0].priceRules?.find(rule =>
        propertyCountValue >= rule.quantityFrom && propertyCountValue <= rule.quantityTo
      );
      const totalcheck = priceRule ? (propertyCountValue * Number(priceRule.amount)) : Number(planDetails[0].priceRules[0].amount);
      const previousPrice = hostPlanSetting.subscriptionAsPlans[0]?.totalAmount;

      // Check if payment link exists and is not expired
      if (hostPlanSetting.razorpaySubscriptionStatus === PaymentLinkStatus.ISSUED && hostPlanSetting.razorpaySubscriptionURL) {

        const paymentLinkData = hostPlanSetting.razorpaySubscriptionData as any;

        // First check if amount has changed - if yes, create new payment link
        if (previousPrice !== totalcheck) {
          console.log('Property count amount has changed, creating new payment link');
          // Continue to create new payment link below (fall through)
        } else {
          // Amount is same, check if payment link is expired (assuming 15 days validity)
          if (paymentLinkData?.created_at) {
            const createdAt = new Date(paymentLinkData.created_at * 1000); // Convert from Unix timestamp
            const expiryDate = new Date(createdAt);
            expiryDate.setDate(expiryDate.getDate() + 15); // 15 days validity

            if (new Date() < expiryDate) {
              return {
                paymentLink: hostPlanSetting.razorpaySubscriptionURL,
                totalAmount: paymentLinkData?.amount || 0,
                paymentStatus: hostPlanSetting.razorpaySubscriptionStatus,
                message: 'Payment link already issued for this user and is still valid',
              }
            } else {
              // Payment link is expired, continue to create new one
              console.log('Existing payment link has expired, creating new one');
            }
          } else {
            // No created_at timestamp, assume it's valid
            return {
              paymentLink: hostPlanSetting.razorpaySubscriptionURL,
              totalAmount: paymentLinkData?.amount || 0,
              paymentStatus: hostPlanSetting.razorpaySubscriptionStatus,
              message: 'Payment link already issued for this user',
            }
          }
        }
      }




      // Get the plan details with price rules



      // Calculate the amount based on property count and price rule
      const calculatedAmount = priceRule ? (propertyCountValue * Number(priceRule.amount)) : Number(planDetails[0].priceRules[0].amount);
      const tax = priceRule ? (propertyCountValue * Number(priceRule.gstAmount)) : Number(planDetails[0].priceRules[0].gstAmount);
      const totalAmount = calculatedAmount

      // Get host details

      if (!host) {
        throw new BadRequestException('Host not found');
      }

      // Create payment plan details
      const paymentPlanDetails = {
        amount: Number(totalAmount),
        description: ' Homeyhuts Subscription Plan Renewal',
        receipt: `Receipt_${Date.now()}`,
        notes: {
          planTypeDescription: " HOMEYHUTS SUBSCRIPTION_PLAN_RENEWAL",
          subscriptionPlanId: planDetails[0]._id.toString(),
          subscriptionTenureId: planDetails[0].tenures[0]._id.toString(),
          amount: calculatedAmount,
          tax: tax,
          totalAmount: totalAmount,
          tenureType: 'monthly',
          billingCycle: UPIAutoPayFrequency,
          planType: "SUBSCRIPTION_PLAN",
          hostId: host[0]._id.toString(),
          userId: userId.toString(),
          hostRequestFormId: hostData?._id?.toString(),
          propertyCount: propertyCountValue,
          isExitingUser: true,
          hostDueId: existingCurrentDue?._id?.toString(), // Include existing due ID if found
        }
      };


      const formData = hostData?.formData as any;
      const customerData = {
        name: formData?.fullName,
        email: formData?.email,
        phone: formData?.mobile,
      }

      // // Create payment link
      const paymentLink = await this.razorpayService.createPaymentLinkAutoPay(
        customerData,
        paymentPlanDetails,
        totalAmount
      );
      await this.repositories.hostPlanSettingRepository.updateHostPlanSettingPaymentLinkData(hostPlanSetting._id, paymentLink, PaymentLinkStatus.ISSUED, paymentLink.short_url);

      // Update existing due if it was found during cycle check
      if (existingCurrentDue) {
        await this.repositories.hostDueRepository.updateHostDue(
          existingCurrentDue._id,
          DueStatus.PENDING,
          paymentLink.id,
          new Date(),
          paymentLink,
          paymentLink.status
        );
      }

      // // Create new due record only if isTrialPeriod is true AND no existing due was found
      let due = null;
      const billingDate = new Date();

      // Only create a new due if:
      // 1. isTrialPeriod is true
      // 2. No existing due was found for the current billing cycle
      // 3. No active PAID due covers this period
      if (hostPlanSetting.isTrialPeriod && !existingCurrentDue) {
        // Check if there's an active PAID due covering this period
        const activePaidDue = await this.repositories.hostDueRepository.checkActiveDueCoverage(
          host[0]._id,
          billingDate
        );

        if (!activePaidDue) {
          const dueDate = new Date(billingDate);
          dueDate.setDate(dueDate.getDate() + 7); // Due date is 7 days after billing date

          due = await this.createHostDue(
            host[0]._id,
            formData.fullName,
            formData.email,
            formData.mobile,
            DueStatus.CREATED,
            '',
            hostPlanSetting._id,
            DueTypes.CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE,
            dueDate,
            billingDate,
            billingDate,
            calculatedAmount,
            tax,
            totalAmount,
            0, // channelManagerAmount
            0, // channelManagerTax
            propertyCountValue, // propertyListCount
          );
        } else {
          console.log('Skipping due creation: Active PAID due already covers this period');
        }
      } else if (existingCurrentDue) {
        console.log('Skipping due creation: Existing due found for current billing cycle');
      }

      try {
        await lastValueFrom(
          this.notificationService.send('triggerActivity', {
            activity: 'EXITING_USER_SUBSCRIPTION_LINK',
            context: {
              toMail: formData.email,
              hostName: formData.fullName,
              paymentLink: paymentLink.short_url,
              amount: totalAmount,
              propertyCoount: propertyCountValue || 1,
              billingDate: billingDate,
              planType: hostData.planType,
            },
          }),
        );
      } catch (error) {
        console.error('Error creating due record:', error);

      }

      return {
        paymentLink,
        due,
        calculatedAmount,
        tax,
        totalAmount,
        propertyCount: propertyCountValue,
        message: 'Payment link created successfully for existing user subscription'
      };

    } catch (error) {
      console.error('Error creating payment link for existing user:', error);
      throw new BadRequestException(error.message);
    }
  }

  async updateHostPlanSettingPaymentLinkData(
    hostPlanSettingId: Types.ObjectId,
    paymentLinkData: object,
    paymentLinkStatus: string,
    paymentLinkUrl?: string
  ) {
    return await this.repositories.hostPlanSettingRepository.updateHostPlanSettingPaymentLinkData(
      hostPlanSettingId,
      paymentLinkData,
      paymentLinkStatus,
      paymentLinkUrl
    );
  }

  async checkExistingPaymentLinkWithExpiry(hostId: Types.ObjectId) {
    const hostPlanSetting = await this.getHostPlanSettingByHost(hostId);

    if (!hostPlanSetting) {
      return null;
    }

    // Check if payment link exists and is not expired
    if (hostPlanSetting.razorpaySubscriptionStatus === PaymentLinkStatus.ISSUED || hostPlanSetting.razorpaySubscriptionStatus === PaymentLinkStatus.CREATED &&
      hostPlanSetting.razorpaySubscriptionURL) {

      // Check if payment link is expired (assuming 15 days validity)
      const paymentLinkData = hostPlanSetting.razorpaySubscriptionData as any;
      if (paymentLinkData?.created_at) {
        const createdAt = new Date(paymentLinkData.created_at * 1000);
        const expiryDate = new Date(createdAt);
        expiryDate.setDate(expiryDate.getDate() + 15); // 15 days validity

        if (new Date() < expiryDate) {
          return {
            paymentLink: hostPlanSetting.razorpaySubscriptionURL,
            paymentLinkData: hostPlanSetting.razorpaySubscriptionData,
            totalAmount: paymentLinkData?.amount || 0,
            tenureType: paymentLinkData?.notes.tensureType,
            message: 'Existing payment link found and is still valid'
          };
        } else {
          // Payment link is expired, return null to create new one
          console.log('Existing payment link has expired, will create new one');
          return null;
        }
      } else {
        // No created_at timestamp, assume it's valid
        return {
          paymentLink: hostPlanSetting.razorpaySubscriptionURL,
          paymentLinkData: hostPlanSetting.razorpaySubscriptionData,
          totalAmount: paymentLinkData?.amount || 0,
          message: 'Existing payment link found'
        };
      }
    }

    return null;
  }

  // Make New API that from fronted they pass amount and we create normai payment link not subscription  and but they hostPlan setting and due will be created by this API
  async createNormalPaymentLinkWithHostPlan(userId: Types.ObjectId, amount: number, description?: string) {
    console.log(userId, amount, description);
    try {
      let code = "YEARLY";
      const subscriptionPlan = await this.repositories.subscriptionPlanRepository.getDefaultPlanByCode(code);
      let plan = await this.repositories.subscriptionAsPlanRepository.getSubscriptionAsPlanById(
        subscriptionPlan._id,
      );

      // Get user details
      const hostData = await lastValueFrom(this.authService.send('getUserById', userId));
      if (!hostData) {
        return {
          status: false,
          message: 'User not found',
          data: null
        };
      }

      // Check if user is a host - get host request form to verify
      const hostRequestForm = await this.repositories.hostRequestFormRepository.getHostRequestFormByUserId(userId);
      if (!hostRequestForm) {
        return {
          status: false,
          message: 'User is not a host',
          data: null
        };
      }

      //before creating new need check if existing payment link is valid or not and its not expired and if its expired then create new one
      // Check if hostPlanSetting already exists
      const host = await this.getHostByUserId(userId);
      let hostPlanSetting = host ? await this.getHostPlanSettingByHost(host._id) : null;
      const existingPaymentLink = await this.checkExistingPaymentLinkWithExpiry(host._id);
      let tenureType = existingPaymentLink?.tenureType || "monthly";

      if (existingPaymentLink && tenureType === "yearly") {
        return {
          status: false,
          message: 'Existing payment link found and is still valid',
          data: existingPaymentLink
        };
      }


      // Create order for the payment
      const orderId = `${hostData._id}_${Date.now()}`;
      const notes = {
        bookingId: orderId,
        bookingNo: Date.now(),
        formattedBookingId: orderId,
        gstAmount: 0,
        discountAmount: 0,
        commissionAmount: 0,
        promoAmount: 0,
        totalPrice: amount * 100,
        propertyId: "Subscription plan Yearly",
        collectibleAmount: amount
      };

      // Create normal payment link using razorpay
      const paymentLinkData = await this.razorpayService.createStandardPaymentLink({
        customer: {
          name: hostData.firstName + ' ' + hostData.lastName,
          contact: hostData.mobile,
          email: hostData.email
        },
        amount: amount,
        orderId: orderId,
        callbackUrl: `https://homeyhuts.com`, // You can customize this
        description: description || `Payment for Host Plan - ${amount}`,
        notes: notes,
        expire_by: Math.floor((Date.now() + 7 * 24 * 60 * 60 * 1000) / 1000) // 7 days from now
      });


      if (!hostPlanSetting) {
        // Create new hostPlanSetting first using the planCreate method
        const planResult = await this.planCreate(userId);
        if (!planResult.status) {
          throw new BadRequestException('Failed to create host plan setting');
        }
        hostPlanSetting = planResult.hostPlanSetting;
      }

      // Update subscription plan in host plan setting
      await this.repositories.hostPlanSettingRepository.updateHostPlanSettingSubscriptionPlan(
        hostPlanSetting._id,
        plan._id
      );

      // Update with payment link data
      await this.repositories.hostPlanSettingRepository.updateHostPlanSettingPaymentLinkData(
        hostPlanSetting._id,
        paymentLinkData,
        PaymentLinkStatus.ISSUED,
        paymentLinkData.short_url
      );

      // Create host due entry for yearly subscription
      // Generate invoice ID and receipt ID
      const invoiceId = await this.repositories.hostInvoiceAndReceiptCounterRepository.generateInvoiceNumber();
      const receiptId = await this.repositories.hostInvoiceAndReceiptCounterRepository.generateReceiptNumber();

      // Set due dates for yearly subscription
      const billDate = new Date();
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + 7); // Due date is 7 days from now (payment link expiry)

      const dueFromDate = new Date();
      const dueToDate = new Date();
      dueToDate.setFullYear(dueToDate.getFullYear() + 1); // Subscription valid for 1 year

      // Get property count for the user
      const propertyCount = await this.getPropertyCount(userId);

      const hostDue = await this.repositories.hostDueRepository.createHostDue(
        host?._id || null,
        hostData.firstName + ' ' + hostData.lastName,
        hostData.email,
        hostData.mobile,
        DueStatus.CREATED,
        '', // hostAddress
        invoiceId,
        hostPlanSetting._id,
        DueTypes.CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE,
        dueToDate,
        dueDate,
        dueFromDate,
        billDate,
        amount,
        0, // tax
        amount, // totalAmount
        receiptId,
        0, // channelManagerAmount
        0, // channelManagerTax
        propertyCount, // propertyListCount
        null, // propertiesUnderChannelManagerSubscription
        paymentLinkData.short_url, // paymentLink
        paymentLinkData.id // razorpayPaymentLinkId
      );

      // Add payment log for payment link creation
      await this.addPaymentLogToDue(hostDue._id, {
        timestamp: new Date(),
        status: 'payment_link_created',
        paymentId: paymentLinkData.id,
        amount: amount,
        notes: `Yearly subscription payment link created. Order ID: ${orderId}`,
        gatewayResponse: paymentLinkData
      });

      // Send notification email for payment link
      try {
        await lastValueFrom(
          this.notificationService.send('triggerActivity', {
            activity: 'YEARLY_SUBSCRIPTION_PAYMENT_LINK',
            context: {
              toMail: hostData.email,
              hostName: hostData.firstName + ' ' + hostData.lastName,
              paymentLink: paymentLinkData.short_url,
              amount: amount,
              propertyCount: propertyCount || 1,
              billingDate: billDate,
              dueDate: dueDate,
              planType: 'YEARLY',
            },
          }),
        );

        // Add notification log for email sent
        await this.addNotificationLogToDue(hostDue._id, {
          timestamp: new Date(),
          type: 'email',
          channel: 'yearly_payment_link',
          recipient: hostData.email,
          status: 'sent',
          templateName: 'YEARLY_SUBSCRIPTION_PAYMENT_LINK',
        });
      } catch (notificationError) {
        console.error('Error sending yearly payment link notification:', notificationError);

        // Add notification log for failed email
        await this.addNotificationLogToDue(hostDue._id, {
          timestamp: new Date(),
          type: 'email',
          channel: 'yearly_payment_link',
          recipient: hostData.email,
          status: 'failed',
          templateName: 'YEARLY_SUBSCRIPTION_PAYMENT_LINK',
          errorMessage: notificationError.message || 'Failed to send notification'
        });
      }


      return {
        status: true,
        message: 'Normal payment link created successfully',
        data: {
          paymentLink: paymentLinkData.short_url,
          paymentLinkId: paymentLinkData.id,
          orderId: orderId,
          amount: amount,
          hostPlanSettingId: hostPlanSetting._id,
          hostDueId: hostDue._id,
          expiresAt: new Date(paymentLinkData.expire_by * 1000)
        }
      };

    } catch (error) {
      console.error('Error creating normal payment link with host plan:', error);
      return {
        status: false,
        message: 'Failed to create payment link',
        error: error.message,
        data: null
      };
    }
  }

  async createMonthlyPaymentLink(userId: Types.ObjectId, amount: number, description?: string) {
    console.log('Creating monthly payment link for:', userId, amount);
    try {
      // 1. Get user details
      const hostData = await lastValueFrom(this.authService.send('getUserById', userId));
      if (!hostData) {
        return { status: false, message: 'User not found', data: null };
      }

      // 2. Check if user is a host
      const hostRequestForm = await this.repositories.hostRequestFormRepository.getHostRequestFormByUserId(userId);
      if (!hostRequestForm) {
        return { status: false, message: 'User is not a host', data: null };
      }

      // 3. Get Host and HostPlanSetting
      const host = await this.getHostByUserId(userId);
      let hostPlanSetting = host ? await this.getHostPlanSettingByHost(host._id) : null;

      // 4. Check for existing bill/due for the CURRENT MONTH
      if (host) {
        const existingDue = await this.repositories.hostDueRepository.checkExistingBillForMonth(host._id, new Date());
        if (existingDue) {
          return {
            status: true,
            message: 'Payment link/Due already exists for this month',
            data: {
              paymentLink: existingDue.paymentLink,
              amount: existingDue.amount,
              dueId: existingDue._id
            }
          };
        }
      }

      // 5. Prepare for Creation
      if (!hostPlanSetting) {
        const planResult = await this.planCreate(userId);
        if (!planResult.status) {
          throw new BadRequestException('Failed to create host plan setting');
        }
        hostPlanSetting = planResult.hostPlanSetting;
      }

      // Create order
      const orderId = `${hostData._id}_${Date.now()}`;
      const notes = {
        bookingId: orderId,
        bookingNo: Date.now(),
        formattedBookingId: orderId,
        gstAmount: 0,
        discountAmount: 0,
        commissionAmount: 0,
        promoAmount: 0,
        totalPrice: amount * 100,
        propertyId: "Subscription plan Monthly",
        collectibleAmount: amount
      };

      // Create Razorpay Link
      const paymentLinkData = await this.razorpayService.createStandardPaymentLink({
        customer: {
          name: hostData.firstName + ' ' + hostData.lastName,
          contact: hostData.mobile,
          email: hostData.email
        },
        amount: amount,
        orderId: orderId,
        callbackUrl: `https://homeyhuts.com`,
        description: description || `Monthly Payment for Host Plan - ${amount}`,
        notes: notes,
        expire_by: Math.floor((Date.now() + 7 * 24 * 60 * 60 * 1000) / 1000)
      });

      // Update HostPlanSetting with new payment link data
      await this.repositories.hostPlanSettingRepository.updateHostPlanSettingPaymentLinkData(
        hostPlanSetting._id,
        paymentLinkData,
        PaymentLinkStatus.ISSUED,
        paymentLinkData.short_url
      );

      // 6. Create HostDue
      const invoiceId = await this.repositories.hostInvoiceAndReceiptCounterRepository.generateInvoiceNumber();
      const receiptId = await this.repositories.hostInvoiceAndReceiptCounterRepository.generateReceiptNumber();

      const billDate = new Date();
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + 7);

      const dueFromDate = new Date();
      const dueToDate = new Date();
      dueToDate.setMonth(dueToDate.getMonth() + 1);

      const propertyCount = await this.getPropertyCount(userId);

      const hostDue = await this.repositories.hostDueRepository.createHostDue(
        host?._id || null,
        hostData.firstName + ' ' + hostData.lastName,
        hostData.email,
        hostData.mobile,
        DueStatus.CREATED,
        '',
        invoiceId,
        hostPlanSetting._id,
        DueTypes.PLAN_DUE,
        dueToDate,
        dueDate,
        dueFromDate,
        billDate,
        amount,
        0,
        amount,
        receiptId,
        0,
        0,
        propertyCount,
        null,
        paymentLinkData.short_url,
        paymentLinkData.id
      );

      // 7. Add Payment Log
      await this.addPaymentLogToDue(hostDue._id, {
        timestamp: new Date(),
        status: 'payment_link_created',
        paymentId: paymentLinkData.id,
        amount: amount,
        notes: `Monthly subscription payment link created. Order ID: ${orderId}`,
        gatewayResponse: paymentLinkData
      });

      // 8. Notification
      // try {
      //   await lastValueFrom(
      //     this.notificationService.send('triggerActivity', {
      //       activity: 'YEARLY_SUBSCRIPTION_PAYMENT_LINK',
      //       context: {
      //         toMail: hostData.email,
      //         hostName: hostData.firstName + ' ' + hostData.lastName,
      //         paymentLink: paymentLinkData.short_url,
      //         amount: amount,
      //         propertyCount: propertyCount || 1,
      //         billingDate: billDate,
      //       },
      //     }),
      //   );
      // } catch (error) {
      //   console.log("Notification Error", error);
      // }

      return {
        status: true,
        message: 'Monthly payment link created successfully',
        data: {
          paymentLink: paymentLinkData.short_url,
          orderId: orderId,
          amount: amount
        }
      };

    } catch (error) {
      console.log(error);
      throw new BadRequestException(error.message);
    }
  }

  async markPaidHost(hostId: Types.ObjectId, isPaidHost: boolean) {
    await this.repositories.hostPlanSettingRepository.updateHostPlanSettingIsPaidHost(hostId, isPaidHost);
    return {
      status: true,
      message: 'Host marked as Un-paid successfully!',
    };
  }

  async addPaymentLogToDue(
    dueId: Types.ObjectId,
    logEntry: {
      timestamp: Date;
      status: string;
      paymentId?: string;
      paymentMethod?: string;
      amount?: number;
      transactionId?: string;
      gatewayResponse?: object;
      errorMessage?: string;
      notes?: string;
    }
  ) {
    return await this.repositories.hostDueRepository.addPaymentLog(dueId, logEntry);
  }

  async addNotificationLogToDue(
    dueId: Types.ObjectId,
    logEntry: {
      timestamp: Date;
      type: string;
      channel: string;
      recipient: string;
      status: string;
      messageId?: string;
      templateName?: string;
      content?: object;
      errorMessage?: string;
    }
  ) {
    return await this.repositories.hostDueRepository.addNotificationLog(dueId, logEntry);
  }

  async getDueLogs(dueId: Types.ObjectId) {
    const due = await this.repositories.hostDueRepository.getHostDueById(dueId);

    if (!due) {
      throw new NotFoundException('Due not found');
    }

    const paymentLogs = due.paymentLog || [];
    const notificationLogs = due.notificationLog || [];

    // Sort logs by timestamp (newest first)
    const sortedPaymentLogs = paymentLogs.sort((a, b) =>
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    const sortedNotificationLogs = notificationLogs.sort((a, b) =>
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    // Calculate statistics
    const stats = {
      paymentAttempts: paymentLogs.length,
      successfulPayments: paymentLogs.filter(p =>
        p.status === 'success' || p.status === 'autopay_success'
      ).length,
      failedPayments: paymentLogs.filter(p =>
        p.status === 'failed' || p.status === 'autopay_failed'
      ).length,
      totalNotifications: notificationLogs.length,
      sentNotifications: notificationLogs.filter(n => n.status === 'sent').length,
      failedNotifications: notificationLogs.filter(n => n.status === 'failed').length,
      notificationsByType: {
        email: notificationLogs.filter(n => n.type === 'email').length,
        whatsapp: notificationLogs.filter(n => n.type === 'whatsapp').length,
        sms: notificationLogs.filter(n => n.type === 'sms').length,
      },
      notificationsByChannel: {
        reminder: notificationLogs.filter(n => n.channel === 'reminder').length,
        payment_success: notificationLogs.filter(n => n.channel === 'payment_success').length,
        payment_failed: notificationLogs.filter(n => n.channel === 'payment_failed').length,
        trial_ending: notificationLogs.filter(n => n.channel === 'trial_ending').length,
        autopay_reminder: notificationLogs.filter(n => n.channel === 'autopay_reminder').length,
        autopay_order_created: notificationLogs.filter(n => n.channel === 'autopay_order_created').length,
        autopay_failed: notificationLogs.filter(n => n.channel === 'autopay_failed').length,
      }
    };

    return {
      dueInfo: {
        id: due._id,
        hostName: due.hostName,
        hostEmail: due.hostEmail,
        dueStatus: due.dueStatus,
        totalAmount: due.totalAmount,
        dueDate: due.dueDate,
        billDate: due.billDate,
      },
      stats,
      paymentLogs: sortedPaymentLogs,
      notificationLogs: sortedNotificationLogs,
    };
  }

  async getHostPaymentHistoryByHostId(hostId: Types.ObjectId, startDate?: Date, endDate?: Date) {
    // Get all dues with payment logs for this host
    const dues = await this.repositories.hostDueRepository.getHostPaymentHistory(
      hostId,
      startDate,
      endDate
    );

    // Group dues by month
    const groupedByMonth = dues.reduce((acc, due) => {
      const monthKey = due.monthYear;
      const monthName = due.monthName;

      if (!acc[monthKey]) {
        acc[monthKey] = {
          monthYear: monthKey,
          monthName: monthName,
          dues: [],
          totalAmount: 0,
          paidAmount: 0,
          pendingAmount: 0,
          totalPaymentLogs: 0
        };
      }

      // Add due to the month
      acc[monthKey].dues.push({
        id: due._id,
        dueType: due.dueType,
        dueStatus: due.dueStatus,
        dueDate: due.dueDate,
        billDate: due.billDate,
        amount: Number(due.amount?.toString() || 0),
        tax: Number(due.tax?.toString() || 0),
        totalAmount: Number(due.totalAmount?.toString() || 0),
        paymentId: due.paymentId,
        paymentDate: due.paymentDate,
        paymentStatus: due.paymentStatus,
        propertyListCount: due.propertyListCount,
        invoiceId: due.invoiceId,
        receiptId: due.receiptId,
        paymentLog: (due.paymentLog || []).sort((a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        ),
        paymentLogCount: (due.paymentLog || []).length
      });

      // Update month totals
      const dueAmount = Number(due.totalAmount?.toString() || 0);
      acc[monthKey].totalAmount += dueAmount;

      if (due.dueStatus === 'PAID' || due.paymentStatus === 'PAID' || due.paymentStatus === 'captured') {
        acc[monthKey].paidAmount += dueAmount;
      } else {
        acc[monthKey].pendingAmount += dueAmount;
      }

      acc[monthKey].totalPaymentLogs += (due.paymentLog || []).length;

      return acc;
    }, {} as Record<string, any>);

    // Convert to array and sort by month (newest first)
    const monthlyData = Object.values(groupedByMonth).sort((a: any, b: any) =>
      b.monthYear.localeCompare(a.monthYear)
    );

    // Calculate overall summary
    const summary = {
      hostId: hostId,
      hostName: dues[0]?.hostName || '',
      hostEmail: dues[0]?.hostEmail || '',
      hostPhone: dues[0]?.hostPhone || '',
      totalDues: dues.length,
      totalMonths: monthlyData.length,
      overallTotalAmount: monthlyData.reduce((sum: number, m: any) => sum + m.totalAmount, 0),
      overallPaidAmount: monthlyData.reduce((sum: number, m: any) => sum + m.paidAmount, 0),
      overallPendingAmount: monthlyData.reduce((sum: number, m: any) => sum + m.pendingAmount, 0),
      totalPaymentLogs: monthlyData.reduce((sum: number, m: any) => sum + m.totalPaymentLogs, 0)
    };

    return {
      summary,
      monthlyPaymentHistory: monthlyData
    };
  }

  async getActiveChannelManagerUsersExcel(): Promise<any> {
    const connectedPropertyIds: any[] = await this.channelRepositories.channelPropertySyncRepository.getAllConnectedHHPropertyIds();


    if (!connectedPropertyIds || connectedPropertyIds.length === 0) {
      throw new NotFoundException('No active channel manager users found');
    }

    // Process in batches of 20 to avoid payload limit issues
    const batchSize = 20;
    const batches = [];
    for (let i = 0; i < connectedPropertyIds.length; i += batchSize) {
      batches.push(connectedPropertyIds.slice(i, i + batchSize));
    }

    const hostUserMap = new Map<string, any>();
    const allUserIds = new Set<string>();

    for (const batch of batches) {
      // getPropertySerialIds expects Types.ObjectId[] payload
      const propertiesData: any[] = await lastValueFrom(
        this.propertyService.send('getPropertySerialIds', batch)
      );


      if (propertiesData && Array.isArray(propertiesData)) {
        propertiesData.forEach((item: any) => {
          const propDetail = item.propertyDetail;
          if (propDetail && propDetail.users && Array.isArray(propDetail.users)) {
            propDetail.users.forEach((u: any) => {
              if (u.userId && u.role === 'HHHost') {
                allUserIds.add(u.userId.toString());
              }
            });
          }
        });
      }
    }


    if (allUserIds.size > 0) {
      try {
        const userDetailsList = await lastValueFrom(
          this.authService.send('getUserList', Array.from(allUserIds))
        );


        if (userDetailsList && Array.isArray(userDetailsList)) {
          userDetailsList.forEach((u: any) => {
            if (u._id) {
              hostUserMap.set(u._id.toString(), u);
            }
          });
        }
      } catch (error) {
        console.error('Failed to fetch user details', error);
      }
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Active Channel Manager Users');

    worksheet.columns = [
      { header: 'Host Name', key: 'name', width: 30 },
      { header: 'Email', key: 'email', width: 30 },
      { header: 'Phone', key: 'phone', width: 20 },
      { header: 'Total Properties', key: 'propertyCount', width: 20 },
    ];

    for (const [userId, userDetails] of hostUserMap) {
      let propertyCount = 0;
      try {
        const result = await lastValueFrom(
          this.propertyService.send('getConnrectedPropertyByUserId', userDetails._id)
        );
        // Assuming result is the count or object with totalCount
        if (typeof result === 'number') {
          propertyCount = result;
        } else if (result && typeof result.totalConnectedProperties === 'number') {
          propertyCount = result.totalConnectedProperties;
        } else if (result && typeof result.totalCount === 'number') {
          propertyCount = result.totalCount;
        } else if (Array.isArray(result)) {
          propertyCount = result.length;
        }

      } catch (error) {
        console.error(`Failed to get property count for user ${userId}`, error);
      }

      worksheet.addRow({
        name: `${userDetails.firstName} ${userDetails.lastName || ''}`,
        email: userDetails.email,
        phone: userDetails.phone,
        propertyCount: propertyCount,
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer;
  }

  async addNotes(host: Types.ObjectId, notes: string) {
    return await this.repositories.hostPlanSettingRepository.addNotes(host, notes);
  }

  async getNotes(host: Types.ObjectId) {
    const notes = await this.repositories.hostPlanSettingRepository.getNotes(host);
    return {
      notes: notes || []
    }
  }
}