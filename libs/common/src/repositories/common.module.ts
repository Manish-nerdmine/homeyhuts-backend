import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule, getModelToken } from '@nestjs/mongoose';

import {
  PropertyClusterMapping,
  PropertyClusterMappingSchema,
  PropertyCluster,
  PropertyClusterSchema,
  TravelAgentSchema,
  TravelAgent,
  HostRequestForm,
  HostRequestFormSchema,
  SubscriptionPlan,
  SubscriptionPlanSchema,
  ChannelManagerPlan,
  ChannelManagerPlanSchema,
  SubscriptionAsPlan,
  SubscriptionAsPlanSchema,
  ChannelManagerAsPlan,
  ChannelManagerAsPlanSchema,
  HostPlanSetting,
  HostPlanSettingSchema,
  HostDue,
  HostDueSchema,
  HostInvoiceAndReceiptCounter,
  HostInvoiceAndReceiptCounterSchema,
  PayPerBookingPlan,
  PayPerBookingPlanSchema,
  DirectOfflineBooking,
  DirectOfflineBookingSchema,
  PayPerBookingHostPlanSettingSchema,
  PayPerBookingHostPlanSetting,
  CreateRazorpayAccount,
  CreateRazorpayAccountSchema,
  RazorpayBankDetails,
  RazorpayBankDetailsSchema

} from '@app/common/models';

import {
  RatePlan,
  RatePlanSchema,
  RatePlanType,
  RatePlanTypeSchema,
  Approval,
  ApprovalSchema,
  AgreementType,
  AgreementTypeSchema,
  AgreementRatePlan,
  AgreementRatePlanSchema,
  Agreement,
  AgreementSchema,
} from '@app/common/models/travelAgent';
import {
  RatePlanRepository,
  AgreementRepository,
  AgreementRatePlanRepository,
  AgreementTypeRepository,
  ApprovalRepository,
  RatePlanTypeRepository,
  TravelAgentRepository,
} from './travelAgent';

import {
  HostRequestFormRepository,
  SubscriptionPlanRepository,
  ChannelManagerPlanRepository,
  SubscriptionAsPlanRepository,
  ChannelManagerAsPlanRepository,
  HostPlanSettingRepository,
  HostDueRepository,
  HostInvoiceAndReceiptCounterRepository,
  PayPerBookingPlanRepository,
  PayPerBookingHostPlanRepository,
} from './hostItYourself';

import {
  ChannelPropertySync,
  ChannelPropertySyncSchema,
  ChannexQueue,
  ChannexQueueSchema,
  ChannexQueueUpdates,
  ChannexQueueUpdatesSchema,
  CreateAvailability,
  CreateAvailabilitySchema,
  CreatePropertyLog,
  CreatePropertyLogSchema,
  CreateRatePlanLog,
  CreateRatePlanLogSchema,
  CreateRoomTypeLog,
  CreateRoomTypeLogSchema,
  CreateChannexBookingLogsSchema,
  ChannexBookingLogs,
  ChannelFullSyncLogs,
  ChannelFullSyncLogsSchema,
} from '../models/channelManagerX';
import {
  ChannelPropertySyncRepository,
  ChannexQueueRespository,
  ChannexQueueUpdateRespository,
  CreateAvailabilityLogRepository,
  CreatePropertyLogRepository,
  CreateRatePlanLogRepository,
  CreateRoomTypeLogRepository,
  ChannexBookingLogsRepository,
  ChannelFullSyncLogsRepository,
} from './channelManagerX';
import { PropertyClusterRepository } from './propertyCluster.repository';
import { PropertyClusterMappingRepository } from './propertyClusterMapping.repository';
import { DirectOfflineBookingRepository } from './booking/directBooking.repository';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      connectionName: 'travelAgent',
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('MONGODB_TRAVEL_AGENT_URI'),
      }),
    }),
    MongooseModule.forFeature(
      [
        { name: RatePlan.name, schema: RatePlanSchema },
        { name: RatePlanType.name, schema: RatePlanTypeSchema },
        { name: Approval.name, schema: ApprovalSchema },
        { name: AgreementType.name, schema: AgreementTypeSchema },
        { name: AgreementRatePlan.name, schema: AgreementRatePlanSchema },
        { name: Agreement.name, schema: AgreementSchema },
        { name: Approval.name, schema: ApprovalSchema },
        { name: TravelAgent.name, schema: TravelAgentSchema },
      ],
      'travelAgent',
    ),
    MongooseModule.forRootAsync({
      connectionName: 'cluster',
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('MONGODB_CLUSTER_URI'),
      }),
    }),
    MongooseModule.forFeature(
      [
        { name: PropertyCluster.name, schema: PropertyClusterSchema },
        { name: PropertyClusterMapping.name, schema: PropertyClusterMappingSchema },
      ],
      'cluster',
    ),
    MongooseModule.forRootAsync({
      connectionName: 'channelManagerX',
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('MONGODB_CHANNELMANAGER_X_URI'),
      }),
    }),
    MongooseModule.forFeature(
      [
        { name: ChannelPropertySync.name, schema: ChannelPropertySyncSchema },
        { name: CreatePropertyLog.name, schema: CreatePropertyLogSchema },
        { name: CreateRoomTypeLog.name, schema: CreateRoomTypeLogSchema },
        { name: CreateRatePlanLog.name, schema: CreateRatePlanLogSchema },
        { name: CreateAvailability.name, schema: CreateAvailabilitySchema },
        { name: ChannexQueue.name, schema: ChannexQueueSchema },
        { name: ChannexQueueUpdates.name, schema: ChannexQueueUpdatesSchema },
        { name: ChannexBookingLogs.name, schema: CreateChannexBookingLogsSchema },
        { name: ChannelFullSyncLogs.name, schema: ChannelFullSyncLogsSchema },
      ],
      'channelManagerX',
    ),
    MongooseModule.forRootAsync({
      connectionName: 'hostItYourself',
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('MONGODB_HOST_IT_YOURSELF_URI'),
      }),
    }),
    MongooseModule.forFeature(
      [
        { name: HostRequestForm.name, schema: HostRequestFormSchema },
        { name: SubscriptionPlan.name, schema: SubscriptionPlanSchema },
        { name: ChannelManagerPlan.name, schema: ChannelManagerPlanSchema },
        { name: SubscriptionAsPlan.name, schema: SubscriptionAsPlanSchema },
        { name: ChannelManagerAsPlan.name, schema: ChannelManagerAsPlanSchema },
        { name: HostPlanSetting.name, schema: HostPlanSettingSchema },
        { name: HostDue.name, schema: HostDueSchema },
        { name: HostInvoiceAndReceiptCounter.name, schema: HostInvoiceAndReceiptCounterSchema },
        { name: PayPerBookingPlan.name, schema: PayPerBookingPlanSchema },
        { name: PayPerBookingHostPlanSetting.name, schema: PayPerBookingHostPlanSettingSchema },
        { name: RazorpayBankDetails.name, schema: RazorpayBankDetailsSchema },
        { name: CreateRazorpayAccount.name, schema: CreateRazorpayAccountSchema }
      ],
      'hostItYourself',
    ),
    MongooseModule.forRootAsync({
      connectionName: 'booking',
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('MONGODB_BOOKING_URI'),
      }),
    }),
    MongooseModule.forFeature(
      [
        { name: DirectOfflineBooking.name, schema: DirectOfflineBookingSchema },
      ],
      'booking',
    ),

  ],
  providers: [
    {
      provide: 'TravelAgentRepositories',
      useFactory: (
        ratePlanModel,
        ratePlanTypeModel,
        agreementTypeModel,
        agreementRatePlanModel,
        agreementModel,
        approvalModel,
        travelAgentModel,
      ) => ({
        ratePlanRepository: new RatePlanRepository(ratePlanModel),
        ratePlanTypeRepository: new RatePlanTypeRepository(ratePlanTypeModel),
        agreementTypeRepository: new AgreementTypeRepository(agreementTypeModel),
        agreementRatePlanRepository: new AgreementRatePlanRepository(agreementRatePlanModel),
        agreementRepository: new AgreementRepository(agreementModel),
        approvalRepository: new ApprovalRepository(approvalModel),
        travelAgentRepository: new TravelAgentRepository(travelAgentModel),
      }),
      inject: [
        getModelToken(RatePlan.name, 'travelAgent'),
        getModelToken(RatePlanType.name, 'travelAgent'),
        getModelToken(AgreementType.name, 'travelAgent'),
        getModelToken(AgreementRatePlan.name, 'travelAgent'),
        getModelToken(Agreement.name, 'travelAgent'),
        getModelToken(Approval.name, 'travelAgent'),
        getModelToken(TravelAgent.name, 'travelAgent'),
      ],
    },
    {
      provide: 'ChannelManagerXRepositories',
      useFactory: (
        channelPropertySyncModel,
        createPropertyLogModel,
        createRoomTypeLogModel,
        createRatePlanLogModel,
        createAvailabilityModel,
        channexQueueModel,
        channexQueueUpdateModel,
        channexBookingModel,
        channexFullSyncLogsModel,
      ) => ({
        channelPropertySyncRepository: new ChannelPropertySyncRepository(channelPropertySyncModel),
        createPropertyLogRepository: new CreatePropertyLogRepository(createPropertyLogModel),
        createRoomTypeLogRepository: new CreateRoomTypeLogRepository(createRoomTypeLogModel),
        createRatePlanLogRepository: new CreateRatePlanLogRepository(createRatePlanLogModel),
        createAvailabilityLogRepository: new CreateAvailabilityLogRepository(
          createAvailabilityModel,
        ),
        channexQueueRespository: new ChannexQueueRespository(channexQueueModel),
        channexQueueUpdateRespository: new ChannexQueueUpdateRespository(channexQueueUpdateModel),
        channexBookingLogsRepository: new ChannexBookingLogsRepository(channexBookingModel),
        channelFullSyncLogsRepository: new ChannelFullSyncLogsRepository(channexFullSyncLogsModel),
      }),
      inject: [
        getModelToken(ChannelPropertySync.name, 'channelManagerX'),
        getModelToken(CreatePropertyLog.name, 'channelManagerX'),
        getModelToken(CreateRoomTypeLog.name, 'channelManagerX'),
        getModelToken(CreateRatePlanLog.name, 'channelManagerX'),
        getModelToken(CreateAvailability.name, 'channelManagerX'),
        getModelToken(ChannexQueue.name, 'channelManagerX'),
        getModelToken(ChannexQueueUpdates.name, 'channelManagerX'),
        getModelToken(ChannexBookingLogs.name, 'channelManagerX'),
        getModelToken(ChannelFullSyncLogs.name, 'channelManagerX'),
      ],
    },
    {
      provide: 'ClusterRepositories',
      useFactory: (propertyClusterModel, propertyClusterMappingModel) => ({
        propertyClusterRepository: new PropertyClusterRepository(propertyClusterModel),
        propertyClusterMappingRepository: new PropertyClusterMappingRepository(
          propertyClusterMappingModel,
        ),
      }),
      inject: [
        getModelToken(PropertyCluster.name, 'cluster'),
        getModelToken(PropertyClusterMapping.name, 'cluster'),
      ],
    },
    {
      provide: 'ClusterRepositories',
      useFactory: (propertyClusterModel, propertyClusterMappingModel) => ({
        propertyClusterRepository: new PropertyClusterRepository(propertyClusterModel),
        propertyClusterMappingRepository: new PropertyClusterMappingRepository(
          propertyClusterMappingModel,
        ),
      }),
      inject: [
        getModelToken(PropertyCluster.name, 'cluster'),
        getModelToken(PropertyClusterMapping.name, 'cluster'),
      ],
    },
    {
      provide: 'HostItYourselfRepositories',
      useFactory: (
        hostRequestFormModel,
        subscriptionPlanModel,
        channelManagerPlanModel,
        subscriptionAsPlanModel,
        channelManagerAsPlanModel,
        hostPlanSettingModel,
        hostDueModel,
        hostInvoiceAndReceiptCounterModel,
        payPerBookingPlanModel,
        payPerBookingHostPlanSettingModel,
        createRazorpayAccountModel,
        razorpayBankDetailsModel,
      ) => ({
        hostRequestFormRepository: new HostRequestFormRepository(hostRequestFormModel),
        subscriptionPlanRepository: new SubscriptionPlanRepository(subscriptionPlanModel),
        channelManagerPlanRepository: new ChannelManagerPlanRepository(channelManagerPlanModel),
        subscriptionAsPlanRepository: new SubscriptionAsPlanRepository(subscriptionAsPlanModel),
        channelManagerAsPlanRepository: new ChannelManagerAsPlanRepository(
          channelManagerAsPlanModel,
        ),
        hostPlanSettingRepository: new HostPlanSettingRepository(hostPlanSettingModel),
        hostDueRepository: new HostDueRepository(hostDueModel, hostInvoiceAndReceiptCounterModel),
        hostInvoiceAndReceiptCounterRepository: new HostInvoiceAndReceiptCounterRepository(
          hostInvoiceAndReceiptCounterModel,
        ),
        payPerBookingPlanRepository: new PayPerBookingPlanRepository(payPerBookingPlanModel),
        payPerBookingHostPlanRepository: new PayPerBookingHostPlanRepository(payPerBookingHostPlanSettingModel),
      }),
      inject: [
        getModelToken(HostRequestForm.name, 'hostItYourself'),
        getModelToken(SubscriptionPlan.name, 'hostItYourself'),
        getModelToken(ChannelManagerPlan.name, 'hostItYourself'),
        getModelToken(SubscriptionAsPlan.name, 'hostItYourself'),
        getModelToken(ChannelManagerAsPlan.name, 'hostItYourself'),
        getModelToken(HostPlanSetting.name, 'hostItYourself'),
        getModelToken(HostDue.name, 'hostItYourself'),
        getModelToken(HostInvoiceAndReceiptCounter.name, 'hostItYourself'),
        getModelToken(PayPerBookingPlan.name, 'hostItYourself'),
        getModelToken(PayPerBookingHostPlanSetting.name, 'hostItYourself'),
        getModelToken(RazorpayBankDetails.name, 'hostItYourself'),
        getModelToken(CreateRazorpayAccount.name, 'hostItYourself'),
      ],
    },
    {
      provide: 'DirectOfflineBookingRepositories',
      useFactory: (directOfflineBookingModel) => ({
        directOfflineBookingRepository: new DirectOfflineBookingRepository(directOfflineBookingModel),
      }),
      inject: [getModelToken(DirectOfflineBooking.name, 'booking')],
    },
  ],
  exports: [
    'TravelAgentRepositories',
    'HostItYourselfRepositories',
    'ChannelManagerXRepositories',
    'ClusterRepositories',
    'DirectOfflineBookingRepositories',
  ],
})
export class CommonModule { }
