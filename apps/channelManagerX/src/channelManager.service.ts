import {
  AUTH_SERVICE,
  BlockType,
  getSpecificDates,
  PROPERTY_SERVICE,
  UserDocument,
} from '@app/common';
import {
  ChannelFullSyncLogsRepository,
  ChannelPropertySyncRepository,
  ChannexBookingLogsRepository,
  CreateAvailabilityLogRepository,
  CreatePropertyLogRepository,
  CreateRatePlanLogRepository,
  CreateRoomTypeLogRepository,
} from '@app/common/repositories/channelManagerX';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { ObjectId } from 'mongodb';
import { Types } from 'mongoose';
import { lastValueFrom } from 'rxjs';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import { ChannexSDKService } from './channelManagerXSDK.service';
// Queue logic removed - using direct SDK calls
// import { ChannexQueueService } from './channexQueue/channexQueue.service';
// import { ChannexQueueWorker } from './channexQueue/channexQueue.worker';
import { AddFullSyncLogsDto, ConnectChannelDto } from './dto/connectChannel.dto';

import {
  AvailabilityDto,
  UpdateAvailabilityDto,
  UpdateRateByPercentageDto,
} from './dto/createAndUpdateAvailability.dto';
import { emitPropertyActivityLog } from '../../booking/src/utils/logging.utils';
import { PropertyActivityEventType } from '@app/common';
import { UpdateBulkRatesDto, UpdateRatesDto } from './dto/createAndUpdateRates.dto';
import { CreateChildPropertyDto } from './dto/createChildProperty.dto';
import { PropertyTitleDto } from './dto/createProperty.dto';
import { CreateAndUpdateRatePlanDto } from './dto/createPropertyRatePlan.dto';
import {
  GetPropertyRateInvenotryDto,
  GetPropertyRestrictionsDto,
} from './dto/getAvailabilityandRate.dto';
import { PaginationDto } from './dto/pagination.dto';
import { PropertyListDto } from './dto/propertyList.dto';
import { UpdateManagePriceRatesDto } from './dto/updateManagePriceRates.dto';
import dayjs from 'dayjs';

@Injectable()
export class ChannelManagerService {
  constructor(
    @Inject('ChannelManagerXRepositories')
    private readonly repositories: {
      channelPropertySyncRepository: ChannelPropertySyncRepository;
      createPropertyLogRepository: CreatePropertyLogRepository;
      createRoomTypeLogRepository: CreateRoomTypeLogRepository;
      createRatePlanLogRepository: CreateRatePlanLogRepository;
      channexBookingLogsRepository: ChannexBookingLogsRepository;
      channelFullSyncLogsRepository: ChannelFullSyncLogsRepository;
      createAvailabilityLogRepository: CreateAvailabilityLogRepository;
    },
    private readonly channelManagerXSdk: ChannexSDKService,
    @Inject(PROPERTY_SERVICE)
    private readonly propertyClient: ClientProxy,
    @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
    private readonly configService: ConfigService,
    // Queue logic removed - using direct SDK calls
    // private readonly queueService: ChannexQueueService,
    // private readonly channexQueueWorker: ChannexQueueWorker,
  ) { }

  async getPropertyList(propertyListDto: PropertyListDto) {
    return await this.channelManagerXSdk.getProperties(propertyListDto);
  }

  async getPropertyListV2(propertyListDto: PropertyListDto, user: UserDocument) {
    let channexProperties;

    let userPropertyList: string[] = [];

    let propertiesList;

    if ((user?.userType as any)?.code !== 'admin') {
      userPropertyList = (
        await lastValueFrom(this.propertyClient.send('getUserProperty', { userId: user._id, title: propertyListDto?.title }))
      )?.map((el) => el?._id?.toString());

      propertiesList = (
        await this.repositories.channelPropertySyncRepository.getConnectedPropertiesByHHPropertyIds(
          userPropertyList,
        )
      )?.data
        ?.flat()
        ?.filter((el) => !!el);

      channexProperties = await Promise.all(
        [...new Set(propertiesList?.map((el) => el?.channexPropertyId))].map(
          async (channexId: string) => {
            const property = propertiesList.find((el) => el.channexPropertyId === channexId);
            const d = await this.channelManagerXSdk.getPropertiesById(channexId);
            d.hhPropertyId = property?.hhPropertyId;
            return d;
          },
        ),
      );

      // const propertyBasicDetails = (
      //   await lastValueFrom(
      //     this.propertyClient.send(
      //       'getPropertyBasicDetails',
      //       connectedProperties?.data?.map((el) => el?.hhPropertyId),
      //     ),
      //   )
      // )?.reduce((acc, cur) => ({ ...acc, [cur?._id]: cur }), {});

      // const channexPropertieslist = await Promise.all(connectedProperties?.data?.map(async (el) => {
      //   const channexProperties2 = await this.channelManagerXSdk.getPropertiesById(el?.channexPropertyId);
      //   return {
      //     ...channexProperties2,
      //     hhPropertyId: el?.hhPropertyId,
      //   };
      // }));

      // const data = channexPropertieslist
      // ?.map((el) => ({
      //   id: el?.attributes?.id,
      //   title: el?.attributes?.title,
      //   properties: [propertyBasicDetails?.[el?.hhPropertyId?.toString()]],
      // }))

      // return data;
    } else {
      channexProperties = ((await this.channelManagerXSdk.getProperties(propertyListDto)) as any)
        ?.data;
      propertiesList = (
        await Promise.all(
          channexProperties?.map(async (el) => {
            return this.repositories.channelPropertySyncRepository.getChannelPropertySyncByChannexId(
              el.id,
            );
          }),
        )
      )
        ?.flat()
        ?.filter((el) => !!el);
    }
    let propertyBasicDetails;

    // getPropertyBasicDetails
    try {
      propertyBasicDetails = (
        await lastValueFrom(
          this.propertyClient.send(
            'getPropertyBasicDetails',
            propertiesList?.map((el) => el?.hhPropertyId),
          ),
        )
      )?.reduce((acc, cur) => ({ ...acc, [cur?._id]: cur }), {});
    } catch (error) {
      console.log('error in getting property basic details', error);
    }

    const data = channexProperties
      ?.map((el) => ({
        id: el?.id,
        title: el?.attributes?.title,
        properties: propertiesList
          ?.filter((f) => f?.channexPropertyId === el?.id)
          ?.map((ell) => propertyBasicDetails?.[ell?.hhPropertyId?.toString()]),
      }))
      ?.filter((el) => {
        if (userPropertyList.length > 0) {
          return el?.properties?.some((f) => userPropertyList.includes(f?._id?.toString()));
        }
        return true;
      });

    return data;
  }
  catch(error) {
    console.log('error', error);
    throw new BadRequestException(error.message);
  }

  async getPropertyById(propertyId: string) {
    return await this.channelManagerXSdk.getPropertiesById(propertyId);
  }

  async getPropertyByHHPropertyId(hhPropertyId: string) {
    const propertyId = new ObjectId(hhPropertyId);
    const getProperty =
      await this.repositories.channelPropertySyncRepository.getChannelPropertySync(propertyId);

    if (getProperty?.hhPropertyId) {
      return await this.channelManagerXSdk.getPropertiesById(getProperty?.channexPropertyId);
    }
    return {};
  }

  private getImages(propertyDetail) {
    return propertyDetail?.propertyImage.map((image, index) => ({
      url: image.fileUrl,
      position: image?.fileOrder,
      kind: 'photo',
      author: image?.name,
    }));
  }

  async createProperty(propertyId: Types.ObjectId, propertyTitleDto: PropertyTitleDto) {
    const propertyDetail = await lastValueFrom(
      this.propertyClient.send('PropertyDetailForCM', propertyId),
    );

    const stateCountryData =
      (await lastValueFrom(
        this.authClient.send('getCountryState', propertyDetail?.address?.state),
      )) || {};

    const requestDataForProperty = {
      property: {
        title: propertyTitleDto?.title,
        currency: 'INR',
        zip_code: propertyDetail?.address?.pincode,
        country: 'IN',
        state: stateCountryData?.stateName,
        city: propertyDetail?.address?.city,
        address: propertyDetail?.address?.address,
        longitude: propertyDetail?.address?.longitude,
        latitude: propertyDetail?.address?.latitude,
        timezone: 'Asia/Kolkata',
        property_type: 'apartment',
        settings: {
          allow_availability_autoupdate_on_confirmation: true,
          allow_availability_autoupdate_on_modification: true,
          allow_availability_autoupdate_on_cancellation: true,
          min_stay_type: 'both',
          min_price: null,
          max_price: null,
          state_length: 500,
          cut_off_time: null,
          cut_off_days: null,
          max_day_advance: null,
        },
        content: {
          description: propertyDetail?.description,
          // photos: this.getImages(propertyDetail),
        },
        logo_url:
          'https://homeyhuts-assets.s3.ap-south-1.amazonaws.com/assets/svg/logo_make_memories_orange.svg',
        website: 'https://homeyhuts.com/',
      },
    };
    console.log('requestDataForProperty', requestDataForProperty);
    const createProperty = await this.channelManagerXSdk.createProperty(requestDataForProperty);
    // Create Property Log
    await this.repositories.createPropertyLogRepository.createPropertyLog(
      createProperty?.id,
      new ObjectId(propertyId),
      requestDataForProperty,
      createProperty,
    );

    if (createProperty?.id) {
      const propertySettings = propertyDetail?.settings || propertyDetail?.propertySettingDetail || [];

      const guestAllowedSetting = propertySettings.find(
        (setting) => setting?.propertyMasterSettingsCode === 'guestAllowed',
      );
      const maxOccupancy = guestAllowedSetting ? guestAllowedSetting.value : 2;

      const requestDataForRoom = {
        room_type: {
          property_id: createProperty?.id,
          title: propertyTitleDto?.title,
          count_of_rooms: 1,
          occ_adults: maxOccupancy,
          default_occupancy: maxOccupancy,
          occ_children: 0,
          occ_infants: 0,
        },
      };

      const createRoomType =
        await this.channelManagerXSdk.createPropertyRoomType(requestDataForRoom);

      await this.repositories.channelPropertySyncRepository.createChannelProperty(
        createProperty?.id,
        createRoomType?.id,
        new ObjectId(propertyId),
        propertyDetail?.propertySerialId,
      );

      await this.repositories.createRoomTypeLogRepository.createRoomTypeLog(
        createProperty?.id,
        new ObjectId(propertyId),
        requestDataForRoom,
        createRoomType,
      );
    }

    // create Webhook Property
    const webHookPayload = {
      webhook: {
        property_id: createProperty?.id,
        callback_url: this.configService.get('WEBHOOK_CALL_URI'),
        event_mask: 'booking',
        request_params: {},
        headers: {},
        is_active: true,
        send_data: true,
      },
    };

    await this.channelManagerXSdk.createWebhook(webHookPayload);
    // await this.repositories.createPropertyLogRepository.createPropertyLog(
    //   createProperty?.id,
    //   new ObjectId(propertyId),
    //   webHookPayload,
    //   webhookCallRespnse,
    // );

    // Update host request form
    try {
      await lastValueFrom(
        this.propertyClient.send('IsChannelManagerActivated', new ObjectId(propertyId)),
      );
    } catch (error) {
      console.log('error in updating host request form', error);
    }

    // Log Activity for Property Creation
    emitPropertyActivityLog(this.propertyClient, {
      propertyId: propertyId.toString(),
      user: {
        source: 'System',
      },
      eventType: 'channel_manager_property_created',
      source: 'channel_manager',
      changes: {
        channexPropertyId: createProperty?.id,
        title: createProperty?.attributes?.title,
      },
      description: `Channel Manager Property Created: ${createProperty?.attributes?.title}`,
    });

    return createProperty;
  }

  async createChildProperty(createChildPropertyDto: CreateChildPropertyDto) {
    const propertyDetail = await lastValueFrom(
      this.propertyClient.send('PropertyDetailForCM', createChildPropertyDto?.hhPropertyId),
    );

    const propertySettings = propertyDetail?.propertySettingDetail || [];

    const guestAllowedSetting = propertySettings.find(
      (setting) => setting?.propertyMasterSettingsCode === 'guestAllowed',
    );
    const maxOccupancy = guestAllowedSetting ? guestAllowedSetting.value : 2;

    const requestDataForRoom = {
      room_type: {
        property_id: createChildPropertyDto?.channexPropertyId,
        title: propertyDetail?.title,
        count_of_rooms: 1,
        occ_adults: maxOccupancy,
        default_occupancy: maxOccupancy,
        occ_children: 0,
        occ_infants: 0,
      },
    };

    const createRoomType = await this.channelManagerXSdk.createPropertyRoomType(requestDataForRoom);

    const createProperty =
      await this.repositories.channelPropertySyncRepository.createChannelProperty(
        createChildPropertyDto?.channexPropertyId,
        createRoomType?.id,
        new ObjectId(createChildPropertyDto?.hhPropertyId),
        propertyDetail?.propertySerialId,
      );

    await this.repositories.createPropertyLogRepository.createPropertyLog(
      createChildPropertyDto?.channexPropertyId,
      new ObjectId(createChildPropertyDto?.hhPropertyId),
      createChildPropertyDto,
      createProperty,
    );

    await this.repositories.createRoomTypeLogRepository.createRoomTypeLog(
      createChildPropertyDto?.channexPropertyId,
      new ObjectId(createChildPropertyDto?.hhPropertyId),
      requestDataForRoom,
      createRoomType,
    );

    // Log Activity for Child Property Creation
    emitPropertyActivityLog(this.propertyClient, {
      propertyId: createChildPropertyDto?.hhPropertyId.toString(),
      user: {
        source: 'System',
      },
      eventType: 'channel_manager_property_created',
      source: 'channel_manager',
      changes: {
        channexPropertyId: createProperty?.id,
        ratePlanId: createChildPropertyDto?.hhPropertyId,
        isChildProperty: true,
      },
      description: `Channel Manager Child Property Created: ${createChildPropertyDto?.hhPropertyId}`,
    });
  }

  async createPropertyRatePlan(createRatePlanDto: CreateAndUpdateRatePlanDto) {
    const createRatePlan = await this.channelManagerXSdk.createPropertyRatePlan(createRatePlanDto);
    console.log('createRatePlan', createRatePlan);
    await this.repositories.createRatePlanLogRepository.createRatePlanLog(
      createRatePlanDto?.rate_plan?.property_id,
      createRatePlanDto,
      createRatePlan,
    );

    const getProperty = await this.repositories.channelPropertySyncRepository.getChannelPropertySyncByChannexId(createRatePlanDto?.rate_plan?.property_id);
    if (getProperty?.length > 0 && createRatePlan?.attributes?.options?.[0]?.rate) {
      await lastValueFrom(this.propertyClient.send('updateBasePrice', {
        propertyId: getProperty[0]?.hhPropertyId,
        price: createRatePlan?.attributes?.options?.[0]?.rate,
      }));
    }

    // Log Activity for Rate Plan Creation
    try {
      const propertySync = await this.repositories.channelPropertySyncRepository.getChannelPropertySyncByChannexId(createRatePlanDto?.rate_plan?.property_id);
      if (propertySync && propertySync.length > 0) {
        emitPropertyActivityLog(this.propertyClient, {
          propertyId: propertySync[0].hhPropertyId.toString(),
          user: {
            source: 'System',
          },
          eventType: 'channel_manager_rate_plan_created',
          source: 'channel_manager',
          changes: {
            ratePlanId: createRatePlan?.id,
            title: createRatePlan?.attributes?.title,
            rateMode: createRatePlan?.attributes?.rate_mode,
          },
          description: `Channel Manager Rate Plan Created: ${createRatePlan?.attributes?.title}`,
        });
      }
    } catch (logError) {
      console.error('Error logging rate plan creation:', logError);
    }

    return createRatePlan;
  }

  async updatePropertyRatePlan(id: string, createRatePlanDto: CreateAndUpdateRatePlanDto) {
    return await this.channelManagerXSdk.updatePropertyRatePlan(id, createRatePlanDto);
  }

  async deletePropertyRatePlan(id: string) {
    return await this.channelManagerXSdk.deletePropertyRatePlan(id);
  }
  async getRatePlanByRoomId(roomId: string) {
    return await this.channelManagerXSdk.getPropertyRatePlanByRoomId(roomId);
  }

  async getRoomTypeById(id: string) {
    return await this.channelManagerXSdk.getPropertyRoomTypeById(id);
  }

  async getRoomTypeByPropertyId(propertyId: string) {
    return await this.channelManagerXSdk.getPropertyRoomTypeByPropertyId(propertyId);
  }

  async getRoomTypeByHHPropertyId(hhPropertyId: string) {
    const propertyDetail =
      await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
        new ObjectId(hhPropertyId),
      );
    return await this.channelManagerXSdk.getPropertyRoomType(propertyDetail?.roomTypeId);
  }

  async connectPropertyChannel(connectChannelDto: ConnectChannelDto) {
    const getUserDetail = await this.channelManagerXSdk.getUserDetails();

    if (!getUserDetail?.attributes?.id) {
      throw new BadRequestException('No User Found');
    }
    return await this.channelManagerXSdk.connectChannel(
      connectChannelDto,
      getUserDetail?.attributes?.name,
    );
  }

  async createAvailabilityInProperty(availabilityDto: AvailabilityDto) {
    const property = await this.getChannexProperty(
      availabilityDto?.values?.[0]?.property_id,
      availabilityDto?.values?.[0]?.room_type_id,
    );
    if (!property) {
      throw new BadRequestException('Property not found');
    }

    const specificDates = availabilityDto?.values?.map((value) => value.date);
    console.log('specificDates:', specificDates);

    if (availabilityDto?.values?.[0]?.availability === 0) {

      await lastValueFrom(
        this.propertyClient.send('createBulkAvailability', {
          dates: specificDates,
          propertyId: property?.hhPropertyId.toString(),
          blockType: BlockType.BLOCK,
          reason: 'ChannelManager Block',
        }),
      );

      // Log Activity for Block
      emitPropertyActivityLog(this.propertyClient, {
        propertyId: property?.hhPropertyId.toString(),
        user: {
          source: 'System',
        },
        eventType: PropertyActivityEventType.AVAILABILITY_UPDATED,
        source: 'channel_manager',
        changes: {
          dates: specificDates,
          status: 'blocked',
          reason: 'ChannelManager Block',
        },
        description: `Channel Manager Blocked: ${specificDates.length} dates`,
      });
    } else {
      // delete existing availability in property
      // const specificDates = availabilityDto?.values?.map((value) => value.date);

      const sortedDates = [...specificDates].sort();
      try{
      const bookingCheck = await lastValueFrom(
        this.propertyClient.send('checkClusterBookingBlock', {
          propertyId: property?.hhPropertyId.toString(),
          startDate: sortedDates[0],
          endDate: sortedDates[sortedDates.length - 1],
        }),
      );
      console.log('hasBooking', bookingCheck);
      if (bookingCheck?.hasBooking) {
        const suffix = bookingCheck.isOTA ? ' (via OTA)' : 'Homeyhuts';
        throw new BadRequestException(
          `Cannot unblock: One or more parent/child properties have active bookings/Blocking from "${suffix}" for the selected dates`,
        );
      }
    } catch (error) {
      console.log('Error in booking check before unblock:', error);
     throw new BadRequestException(
          `Cannot unblock: One or more parent/child properties have active bookings/Blocking from "Homeyhuts" for the selected dates`,
        );
    }
    try{

      await lastValueFrom(
        this.propertyClient.send('deleteBulkAvailability', {
          dates: specificDates,
          propertyId: property?.hhPropertyId.toString(),
        }),
     );
    } catch (error) {
      console.log('Error in deleteBulkAvailability during unblock:', error);
   throw new BadRequestException(
          `Cannot unblock: One or more parent/child properties have active bookings/Blocking from "Homeyhuts" for the selected dates`,
        );
    }

      // Log Activity for Unblock
      emitPropertyActivityLog(this.propertyClient, {
        propertyId: property?.hhPropertyId.toString(),
        user: {
          source: 'System',
        },
        eventType: PropertyActivityEventType.AVAILABILITY_UPDATED,
        source: 'channel_manager',
        changes: {
          dates: specificDates,
          status: 'unblocked',
          reason: 'ChannelManager Unblock',
        },
        description: `Channel Manager Unblocked: ${specificDates.length} dates`,
      });
    }
  }

  //Create Availability
  async createAvailability(availabilityDto: AvailabilityDto) {
    const getProperty = await this.getChannexProperty(
      availabilityDto?.values?.[0]?.property_id,
      availabilityDto?.values?.[0]?.room_type_id,
    );

    console.log("getProperty", getProperty);

    const propertyList: any[] = [];
    const processedProperties = new Set();

    // Push main property first
    propertyList.push(getProperty);
    processedProperties.add(getProperty?.hhPropertyId.toString());

    // Fetch cluster mappings
    const clusterMappings: any = await lastValueFrom(
      this.propertyClient.send('getClusterAndMappings', getProperty?.hhPropertyId.toString()),
    );

    if (clusterMappings && clusterMappings.affectProperty?.length > 0) {
      const { triggerProperty, affectProperty } = clusterMappings;

      if (!processedProperties.has(triggerProperty.hhPropertyId.toString())) {
        processedProperties.add(triggerProperty.hhPropertyId.toString());
        propertyList.push(triggerProperty);
      }

      for (const property of affectProperty || []) {
        if (!processedProperties.has(property.hhPropertyId.toString())) {
          processedProperties.add(property.hhPropertyId.toString());

          const propertyDetail =
            await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
              new ObjectId(property?.hhPropertyId),
            );

          propertyList.push(propertyDetail);
        }
      }
    }

    console.log('propertyList', propertyList);

    const channexUpdateAvailability = [];

    await Promise.all(
      propertyList?.map(async (property) => {
        if (!property?.channexPropertyId) return; // Updated to check for `id` instead of `NextPaxPropertyId`

        const datesToDelete = availabilityDto?.values
          ?.filter((value) => value.availability > 0)
          ?.map((value) => value.date);

        const datesToSend = availabilityDto?.values
          ?.filter((value) => value.availability === 0)
          ?.map((value) => value.date);

        if (datesToDelete?.length > 0) {
          try {
            await lastValueFrom(
              this.propertyClient.send('deleteBulkAvailability', {
                dates: datesToDelete,
                propertyId: property?.hhPropertyId,
              }),
            );
          } catch (error) {
            console.log(`Error in Delete Block Date in Homeyhuts ${property.id}:`, error);
            return;
          }
        }
        console.log('createBulkAvailability', property?.hhPropertyId, datesToDelete);

        console.log('createBulkAvailability', property?.hhPropertyId, datesToSend);
        if (datesToSend?.length > 0) {
          try {
            const contextData = this.propertyClient.send('createBulkAvailability', {
              blockType: BlockType.BLOCK,
              reason: 'ChannelManager Block',
              dates: datesToSend,
              propertyId: property?.hhPropertyId,
            });
            await lastValueFrom(contextData);
          } catch (error) {
            console.error(`Error in createBulkAvailability for ${property.id}:`, error);
            return;
          }
        }

        channexUpdateAvailability.push(
          ...(availabilityDto?.values?.map((el) => ({
            ...el,
            room_type_id: property?.roomTypeId,
          })) || []),
        );
      }),
    );

    console.log(channexUpdateAvailability, 'channexUpdateAvailability');

    // 4. Update Availability in Channel Manager - Direct SDK call (queue logic removed)
    if (channexUpdateAvailability?.length > 0) {
      const propertyId = channexUpdateAvailability?.[0]?.property_id;
      const payload = channexUpdateAvailability?.filter((el) => el?.availability === 0);
      console.log(`[${new Date().toISOString()}] [CHANNEX_AVAILABILITY] START - propertyId=${propertyId}, payloadSize=${payload?.length}`);
      try {
        const response = await this.channelManagerXSdk.createAvailability({ values: payload });
        console.log(`[${new Date().toISOString()}] [CHANNEX_AVAILABILITY] SUCCESS - propertyId=${propertyId}, response=${JSON.stringify(response)}`);

        // Log Activity for Calendar Update
        emitPropertyActivityLog(this.propertyClient, {
          propertyId: getProperty?.hhPropertyId.toString(),
          user: {
            source: 'System',
          },
          eventType: PropertyActivityEventType.AVAILABILITY_UPDATED, // From newly added enum
          source: 'channel_manager',
          changes: {
            dates: payload.map(p => p.date),
            availability: payload[0]?.availability, // Assuming uniform availability update
          },
          description: `Channel Manager Calendar Updated: ${payload.length} dates`,
        });

      } catch (error) {
        console.error(`[${new Date().toISOString()}] [CHANNEX_AVAILABILITY] ERROR - propertyId=${propertyId}, error=${error.message}`, error);
      }
    }

    return 'Block Date Updated SuccessFully';
  }

  async createBulkAvailabilityForProperty(updateAvailabilityDto: UpdateAvailabilityDto) {

    const { property_id, availability, days, date_from, date_to } = updateAvailabilityDto;
    console.log('updateAvailabilityDto', updateAvailabilityDto);
    const property =
      await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
        new ObjectId(property_id),
      );
    console.log('property:', property?._id);

    const specificDates = getSpecificDates(
      date_from,
      date_to,
      days,
    );
    console.log('specificDates:', specificDates);

    // if availability is 1 ,then delete blockDate from property
    if (availability === 1) {
      try {
        await lastValueFrom(
          this.propertyClient.send('deleteBulkAvailability', {
            dates: specificDates,
            propertyId: property_id,
          }),
        );
      } catch (error) {
        console.log(`Error in Delete Block Date in Homeyhuts ${property_id}:`, error);
        return;
      }
    } else {
      // availability is 0 then create block date in property of dates
      try {
        await lastValueFrom(
          this.propertyClient.send('createBulkAvailability', {
            blockType: BlockType.BLOCK,
            reason: 'ChannelManager Block',
            dates: specificDates,
            propertyId: property_id,
          })
        )
      } catch (error) {
        console.log(`Error in Create Block Date in Homeyhuts ${property_id}:`, error);
        return;
      }
    }
     // Log Activity for Calendar Update
        emitPropertyActivityLog(this.propertyClient, {
          propertyId: property?.hhPropertyId.toString(),
          user: {
            source: 'System',
          },
          eventType: PropertyActivityEventType.AVAILABILITY_UPDATED, // From newly added enum
          source: 'channel_manager',
          changes: {
            dates: specificDates,
            availability: availability, // Assuming uniform availability update
          },
          description: `Channel Manager Calendar Updated Bulk : ${specificDates.length} dates`,
        });

    return specificDates;
  }

  //Craete Bulk Availability
  async createBulkAvailability(updateAvailabilityDto: UpdateAvailabilityDto) {
    console.log('UpdateAvailabilityDto', updateAvailabilityDto);
    const getProperty =
      await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
        new ObjectId(updateAvailabilityDto?.property_id),
      );
    console.log('getProperty', getProperty);

    const specificDates = getSpecificDates(
      updateAvailabilityDto?.date_from,
      updateAvailabilityDto?.date_to,
      updateAvailabilityDto?.days,
    );
    console.log(specificDates, 'specificDates');

    const dayMapping = {
      monday: 'mo',
      tuesday: 'tu',
      wednesday: 'we',
      thursday: 'th',
      friday: 'fr',
      saturday: 'sa',
      sunday: 'su',
    };

    const propertyList: any[] = [];
    const processedProperties = new Set();

    // Push main property first
    propertyList.push(getProperty);
    processedProperties.add(updateAvailabilityDto?.property_id.toString());

    // Fetch cluster mappings
    const clusterMappings: any = await lastValueFrom(
      this.propertyClient.send('getClusterAndMappings', updateAvailabilityDto?.property_id),
    );

    if (clusterMappings && clusterMappings.affectProperty?.length > 0) {
      const { triggerProperty, affectProperty } = clusterMappings;

      if (!processedProperties.has(triggerProperty.hhPropertyId.toString())) {
        processedProperties.add(triggerProperty.hhPropertyId.toString());
        propertyList.push(triggerProperty);
      }

      for (const property of affectProperty || []) {
        if (!processedProperties.has(property.hhPropertyId.toString())) {
          processedProperties.add(property.hhPropertyId.toString());

          const propertyDetail =
            await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
              new ObjectId(property?.hhPropertyId),
            );

          propertyList.push(propertyDetail);
        }
      }
    }

    const formattedDateRanges = [];

    await Promise.all(
      propertyList?.map(async (property) => {
        if (!property?.channexPropertyId) return; // Updated to check for `id` instead of `NextPaxPropertyId`

        if (updateAvailabilityDto?.availability > 0) {
          // Delete Bulk Availability in Homeyhuts
          try {
            await lastValueFrom(
              this.propertyClient.send('deleteBulkAvailability', {
                dates: specificDates,
                propertyId: property?.hhPropertyId,
              }),
            );

            // Log Activity for Unblock
            emitPropertyActivityLog(this.propertyClient, {
              propertyId: property?.hhPropertyId.toString(),
              user: {
                source: 'System',
              },
              eventType: 'channel_manager_calendar_update',
              source: 'channel_manager',
              changes: {
                dates: specificDates,
                status: 'unblocked',
                reason: 'ChannelManager Unblock',
              },
              description: `Channel Manager Unblocked: ${specificDates.length} dates`,
            });
          } catch (error) {
            console.log(`Error in Delete Block Date in Homeyhuts ${property.id}:`, error);
            return;
          }
        } else {
          // // 1. Create Bulk Availability in homeyhuts
          try {
            console.log('createBulkAvailability property', property?.hhPropertyId, specificDates);
            const contextData = this.propertyClient.send('createBulkAvailability', {
              blockType: BlockType.BLOCK,
              reason: 'ChannelManager Block',
              dates: specificDates,
              propertyId: property?.hhPropertyId,
            });
            await lastValueFrom(contextData);

            // Log Activity for Block
            emitPropertyActivityLog(this.propertyClient, {
              propertyId: property?.hhPropertyId.toString(),
              user: {
                source: 'System',
              },
              eventType: PropertyActivityEventType.AVAILABILITY_UPDATED,
              source: 'channel_manager',
              changes: {
                dates: specificDates,
                status: 'blocked',
                reason: 'ChannelManager Block',
              },
              description: `Channel Manager Blocked: ${specificDates.length} dates`,
            });
          } catch (error) {
            console.error(`Error in createBulkAvailability for ${property.id}:`, error);
            return;
          }
        }

        //We need to genrate PropertyId,RoomTypeId

        // 4. Update Availability in Channel Manager
        formattedDateRanges.push({
          property_id: property?.channexPropertyId,
          room_type_id: property?.roomTypeId,
          date_from: updateAvailabilityDto?.date_from,
          date_to: updateAvailabilityDto?.date_to,
          availability: updateAvailabilityDto?.availability,
          days: updateAvailabilityDto?.days.map((day) => dayMapping[day.toLowerCase()] || day),
        });
      }),
    );

    // Direct SDK call (queue logic removed)
    if (formattedDateRanges.length > 0) {
      const propertyId = formattedDateRanges[0]?.property_id;
      console.log(`[${new Date().toISOString()}] [CHANNEX_BULK_AVAILABILITY] START - propertyId=${propertyId}, payloadSize=${formattedDateRanges.length}`);
      try {
        const response = await this.channelManagerXSdk.createAvailability({ values: formattedDateRanges });
        console.log(`[${new Date().toISOString()}] [CHANNEX_BULK_AVAILABILITY] SUCCESS - propertyId=${propertyId}, response=${JSON.stringify(response)}`);
      } catch (error) {
        console.error(`[${new Date().toISOString()}] [CHANNEX_BULK_AVAILABILITY] ERROR - propertyId=${propertyId}, error=${error.message}`, error);
      }
    }

    return specificDates;
  }

  async getPropertyConnectedChannels(paginationDto: PaginationDto) {
    return await this.channelManagerXSdk.getPropertyConnectedChannels(paginationDto);
  }

  //Existing Code
  // async createAvailabilityForBlockDate(formattedDateRanges: any) {
  //   return await this.channelManagerXSdk.createAvailability(formattedDateRanges);
  // }

  // Direct SDK call (queue logic removed)
  async createAvailabilityForBlockDate(updateAvailabilityDto: UpdateAvailabilityDto) {
    const propertyId = (updateAvailabilityDto as any)?.values?.[0]?.property_id || 'unknown';
    const bookingId = (updateAvailabilityDto as any)?.bookingId || 'N/A';
    const payloadSize = (updateAvailabilityDto as any)?.values?.length || 0;
    const excludeChannels = (updateAvailabilityDto as any)?.excludeChannels || [];

    console.log(`[${new Date().toISOString()}] [CHANNEX_BLOCK_AVAILABILITY] START - bookingId=${bookingId}, propertyId=${propertyId}, payloadSize=${payloadSize}, excludeChannels=${excludeChannels.join(',') || 'none'}`);

    let valuesToSync = (updateAvailabilityDto as any)?.values || [];

    // Build a unique property map: key = "channexPropertyId::roomTypeId" → { channexPropertyId, roomTypeId, hhPropertyId, dates[] }
    const uniquePropertyMap = new Map<string, { channexPropertyId: string; roomTypeId: string; hhPropertyId: Types.ObjectId | undefined; dates: string[] }>();

    // Resolve hhPropertyId for every unique channexPropertyId + roomTypeId combination in the payload
    await Promise.all(
      valuesToSync.map(async (value) => {
        const key = `${value.property_id}::${value.room_type_id}`;
        if (!uniquePropertyMap.has(key)) {
          try {
            const propertySync = await this.getChannexProperty(value.property_id, value.room_type_id);
            const hhPropertyId = propertySync?.hhPropertyId ? new Types.ObjectId(propertySync.hhPropertyId) : undefined;
            console.log(`[CHANNEX_BLOCK_AVAILABILITY] hhPropertyId resolved: ${hhPropertyId} for channexPropertyId=${value.property_id}, roomTypeId=${value.room_type_id}`);
            uniquePropertyMap.set(key, { channexPropertyId: value.property_id, roomTypeId: value.room_type_id, hhPropertyId, dates: [] });
          } catch (err) {
            console.error(`[CHANNEX_BLOCK_AVAILABILITY] Failed to resolve hhPropertyId for channexPropertyId=${value.property_id}, roomTypeId=${value.room_type_id}:`, err?.message);
            uniquePropertyMap.set(key, { channexPropertyId: value.property_id, roomTypeId: value.room_type_id, hhPropertyId: undefined, dates: [] });
          }
        }
        uniquePropertyMap.get(key)!.dates.push(value.date);
      }),
    );

    // PRE-CHANNEX: Log "pending" for every property in the payload
    for (const entry of uniquePropertyMap.values()) {
      try {
        await this.createAvailabilityLog(
          entry.channexPropertyId,
          entry.hhPropertyId,
          { bookingId, roomTypeId: entry.roomTypeId, dates: entry.dates, excludeChannels },
          { status: 'pending', payloadSize },
        );
      } catch (logError) {
        console.error(`[CHANNEX_BLOCK_AVAILABILITY] Pre-log failed for channexPropertyId=${entry.channexPropertyId}:`, logError?.message);
      }
    }

    // NEW: Filter out excluded channels by rate_plan_id
    if (excludeChannels && excludeChannels.length > 0) {
      console.log('[CHANNEX_BLOCK_AVAILABILITY] Filtering rate plans...');
      valuesToSync = this.filterRatePlansByChannel(valuesToSync, excludeChannels);
      console.log(`[CHANNEX_BLOCK_AVAILABILITY] Filtered: ${payloadSize} → ${valuesToSync.length} rate plans`);
    }

    if (valuesToSync.length === 0) {
      console.log('[CHANNEX_BLOCK_AVAILABILITY] No rate plans to update after filtering');
      return { status: 'skipped', reason: 'all channels excluded' };
    }

    try {
      const response = await this.channelManagerXSdk.createAvailability({ values: valuesToSync });
      console.log(`[${new Date().toISOString()}] [CHANNEX_BLOCK_AVAILABILITY] SUCCESS - bookingId=${bookingId}, propertyId=${propertyId}, updated=${valuesToSync.length} rate plans`);

      // POST-CHANNEX: Log "success" for every property
      for (const entry of uniquePropertyMap.values()) {
        try {
          await this.createAvailabilityLog(
            entry.channexPropertyId,
            entry.hhPropertyId,
            { bookingId, roomTypeId: entry.roomTypeId, dates: entry.dates, excludeChannels },
            { status: 'success', updatedCount: valuesToSync.length, response },
          );
        } catch (logError) {
          console.error(`[CHANNEX_BLOCK_AVAILABILITY] Post-success log failed for channexPropertyId=${entry.channexPropertyId}:`, logError?.message);
        }
      }

      return { status: 'success', response, updatedCount: valuesToSync.length };
    } catch (error) {
      console.error(`[${new Date().toISOString()}] [CHANNEX_BLOCK_AVAILABILITY] ERROR - bookingId=${bookingId}, propertyId=${propertyId}, error=${error.message}`, error);

      // POST-CHANNEX: Log "error" for every property
      for (const entry of uniquePropertyMap.values()) {
        try {
          await this.createAvailabilityLog(
            entry.channexPropertyId,
            entry.hhPropertyId,
            { bookingId, roomTypeId: entry.roomTypeId, dates: entry.dates, excludeChannels },
            { status: 'error', error: error.message },
          );
        } catch (logError) {
          console.error(`[CHANNEX_BLOCK_AVAILABILITY] Post-error log failed for channexPropertyId=${entry.channexPropertyId}:`, logError?.message);
        }
      }

      return { status: 'error', error: error.message };
    }
  }

  // Helper: Filter rate plans by channel (simple rate_plan_id matching)
  private filterRatePlansByChannel(values: any[], excludeChannels: string[]): any[] {
    if (!excludeChannels || excludeChannels.length === 0) {
      return values;
    }

    return values.filter(value => {
      const ratePlanId = value.rate_plan_id?.toLowerCase() || '';

      // Check if this rate plan belongs to an excluded channel
      for (const channel of excludeChannels) {



        if (channel === 'AIRBNB') {
          if (ratePlanId.includes('airbnb')) {
            console.log(`[FILTER] 🚫 Excluding Airbnb rate plan: ${value.rate_plan_id}`);
            return false;
          }
        }

        if (channel === 'AGODA') {
          if (ratePlanId.includes('agoda')) {
            console.log(`[FILTER] 🚫 Excluding Agoda rate plan: ${value.rate_plan_id}`);
            return false;
          }
        }
      }

      // Not excluded - keep this rate plan
      console.log(`[FILTER] ✅ Keeping rate plan: ${value.rate_plan_id}`);
      return true;
    });
  }

  // Check if BDC rate plan exists for a property
  async checkBDCRatePlan(data: { propertyId: string }) {
    console.log('[CHECK_BDC_RATE_PLAN] Checking for property:', data.propertyId);

    // Get property sync details
    const propertySync = await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
      new ObjectId(data.propertyId)
    );

    if (!propertySync) {
      console.log('[CHECK_BDC_RATE_PLAN] Property not connected to Channex');
      return { hasBDCRatePlan: false, error: 'Property not connected to Channex' };
    }

    // Get all rate plans for this property
    const ratePlans = await this.channelManagerXSdk.getPropertyRatePlanBypropertyId(
      propertySync?.channexPropertyId
    );

    if (!ratePlans || ratePlans.length === 0) {
      console.log('[CHECK_BDC_RATE_PLAN] No rate plans found for property');
      return { hasBDCRatePlan: false, error: 'No rate plans found' };
    }

    // Find BDC rate plan by title
    const bdcRatePlan = ratePlans?.find(rp => {
      const title = rp.attributes?.title?.toLowerCase() || '';
      return title.includes('bdc') || title.includes('booking.com') || title.includes('bookingcom') || title.includes('BDC');
    });

    if (!bdcRatePlan) {
      console.log('[CHECK_BDC_RATE_PLAN] No BDC rate plan found');
      return { hasBDCRatePlan: false, ratePlanId: null };
    }

    console.log(`[CHECK_BDC_RATE_PLAN] Found BDC rate plan: ${bdcRatePlan.id} (${bdcRatePlan.attributes?.title})`);
    return {
      hasBDCRatePlan: true,
      ratePlanId: bdcRatePlan.id,
      ratePlanTitle: bdcRatePlan.attributes?.title
    };
  }

  // Apply stop sell to specific channel by rate_plan_id
  async applyChannelStopSell(data: {
    propertyId: string;
    dates: string[];
    channel: string;
  }) {
    console.log('[APPLY_CHANNEL_STOP_SELL] Starting', data);

    // Get property sync details
    const propertySync = await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
      new ObjectId(data.propertyId)
    );

    if (!propertySync) {
      console.error('[APPLY_CHANNEL_STOP_SELL] Property sync not found');
      return { success: false, error: 'Property not connected to Channex' };
    }
    console.log("propertySync", propertySync?.channexPropertyId)

    // Get all rate plans for this property
    const ratePlans = await this.channelManagerXSdk.getPropertyRatePlanBypropertyId(
      propertySync?.channexPropertyId
    );

    // Find the rate plan for the specified channel
    // Check ALL rate plans (no filtering by derived/parent)
    const channelRatePlan = ratePlans?.find(rp => {

      // Check the TITLE field (not the ID)
      const title = rp.attributes?.title?.toLowerCase() || '';
      console.log("Rate plan title:", rp.attributes?.title)

      if (data.channel === 'BOOKING_COM' ||
        data.channel === 'BOOKING.COM' ||
        data.channel === 'Booking.com' ||
        data.channel === 'BDC rate plan') {
        // Look for "bdc" OR "booking" in the title
        const isBookingCom = title.includes('bdc') ||
          title.includes('booking.com') ||
          title.includes('bookingcom');

        if (isBookingCom) {
          console.log(`[FOUND] Booking.com rate plan: ${rp.attributes?.title}`);
        }

        return isBookingCom;
      }

      return false;
    });
    console.log("channelRatePlan", channelRatePlan)

    if (!channelRatePlan) {
      console.error(`[APPLY_CHANNEL_STOP_SELL] ${data.channel} rate plan not found`);
      return { success: false, error: `${data.channel} rate plan not found` };
    }

    console.log(`[APPLY_CHANNEL_STOP_SELL] Found rate plan: ${channelRatePlan.id}`);

    // Apply stop sell for each date
    const stopSellUpdates = data.dates.map(date => ({
      property_id: propertySync.channexPropertyId,
      rate_plan_id: channelRatePlan.id,
      date: date,
      stop_sell: true, // This is the key - blocks this rate plan
    }));
    console.log("stopSellUpdates", stopSellUpdates)

    console.log(`[APPLY_CHANNEL_STOP_SELL] Applying stop sell to ${stopSellUpdates.length} dates`);

    try {
      // Use Channex SDK to update restrictions (stop_sell)
      await this.channelManagerXSdk.updateRestrictions({ values: stopSellUpdates });
      console.log('[APPLY_CHANNEL_STOP_SELL] Successfully applied stop sell');
      return { success: true, ratePlanId: channelRatePlan.id, dates: data.dates };
    } catch (error) {
      console.error('[APPLY_CHANNEL STOP_SELL] Error:', error);
      return { success: false, error: error.message };
    }
  }

  // Remove stop sell from specific channel (set stop_sell = false)
  async removeChannelStopSell(data: {
    propertyId: string;
    dates: string[];
    channel: string;
  }) {


    // Get property sync details
    const propertySync = await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
      new ObjectId(data.propertyId)
    );

    if (!propertySync) {
      console.error('[REMOVE_CHANNEL_STOP_SELL] Property sync not found');
      return { success: false, error: 'Property not connected to Channex' };
    }

    // Get all rate plans for this property
    const ratePlans = await this.channelManagerXSdk.getPropertyRatePlanBypropertyId(
      propertySync?.channexPropertyId
    );

  const channelRatePlan = ratePlans?.find(rp => {

      // Check the TITLE field (not the ID)
      const title = rp.attributes?.title?.toLowerCase() || '';

      if (data.channel === 'BOOKING_COM' ||
        data.channel === 'BOOKING.COM' ||
        data.channel === 'Booking.com' ||
        data.channel === 'BDC rate plan') {
        // Look for "bdc" OR "booking" in the title
        const isBookingCom = title.includes('bdc') ||
          title.includes('booking.com') ||
          title.includes('bookingcom') ||
          title.includes('booking com') ||
          title.includes('booking.com') ||
          title.includes('booking.com') ||
          title.includes('BDC rate plan')

        if (isBookingCom) {
          console.log(`[FOUND] Booking.com rate plan: ${rp.attributes?.title}`);
        }

        return isBookingCom;
      }

      return false;
    });



    if (!channelRatePlan) {
      console.error(`[REMOVE_CHANNEL_STOP_SELL] ${data.channel} rate plan not found`);
      return { success: false, error: `${data.channel} rate plan not found` };
    }

    console.log(`[REMOVE_CHANNEL_STOP_SELL] Found rate plan: ${channelRatePlan.id}`);

    // Remove stop sell for each date (set stop_sell = false)
    const stopSellUpdates = data.dates.map(date => ({
      property_id: propertySync.channexPropertyId,
      rate_plan_id: channelRatePlan.id,
      date: date,
      stop_sell: false, // KEY: Reopen the channel
    }));

    console.log(`[REMOVE_CHANNEL_STOP_SELL] Removing stop sell from ${stopSellUpdates.length} dates`);

    try {
      const result = await this.channelManagerXSdk.updateRestrictions({ values: stopSellUpdates });
      console.log('[REMOVE_CHANNEL_STOP_SELL] Successfully removed stop sell');
      return { success: true, ratePlanId: channelRatePlan.id, dates: data.dates.length };
    } catch (error) {
      console.error('[REMOVE_CHANNEL_STOP_SELL] Error:', error);
      return { success: false, error: error.message };
    }
  }

  async getPropertyInfoHHPropertyId(hhPropertyId: string) {
    try{
    const propertyId = new ObjectId(hhPropertyId);

    const getProperty =
      await this.repositories.channelPropertySyncRepository.getChannelPropertySync(propertyId);

    if (getProperty?.hhPropertyId) {
      return getProperty;
    }
    return false;
  } catch (error) {
    console.error('Error in getPropertyInfoHHPropertyId:', error);
    throw new BadRequestException('Invalid hhPropertyId or property not found', error);
  }
  }

  async getConnectedPropertyList(propertyListDto: PropertyListDto) {
    // 1. Fetch all connected properties
    const connectedProperties =
      await this.repositories.channelPropertySyncRepository.getAllConnectedPropertySync(
        propertyListDto,
      );

    const connectedPropertyIds =
      connectedProperties?.data?.map((property) => property.hhPropertyId) || [];

    // 2. Prepare TCP payload
    const tcpPayload: any = {
      page: Number(propertyListDto?.page),
      pageSize: Number(propertyListDto?.pageSize),
    };

    if (propertyListDto?.search) {
      // If search is present, add search text
      tcpPayload.search = propertyListDto.search;
    } else {
      // If no search, add propertyIds to filter
      tcpPayload.propertyIds = connectedPropertyIds;
    }

    // 3. Call TCP
    const searchResult = await lastValueFrom(
      this.propertyClient.send('getPropertySerialIdsOrSearch', tcpPayload),
    );

    // 4. If search is present, filter the searched results using connectedPropertyIds

    let searchedProperties = searchResult !== false ? searchResult.propertiesWithData || [] : [];
    if (propertyListDto?.search) {
      const connectedPropertyIdsFromSearch = searchedProperties.map(
        (property) => property.propertyDetail._id,
      );

      // Using the getConnectedPropertiesByHHPropertyIds function to check the properties
      const connectedPropertiesDetails =
        await this.repositories.channelPropertySyncRepository.getConnectedPropertiesByHHPropertyIds(
          connectedPropertyIdsFromSearch,
        );

      // Filter the results if the IDs match the connected properties
      searchedProperties = searchedProperties.filter((property) => {
        return connectedPropertiesDetails.data.some((connectedProperty) => {
          return (
            connectedProperty.hhPropertyId.toString() === property.propertyDetail._id.toString()
          );
        });
      });
    }

    return {
      data: searchedProperties,
      page: +propertyListDto?.page,
      pageSize: +propertyListDto?.pageSize,
      totalCount: searchedProperties.length, // TCP will handle filtering if no search
    };
  }

  //Get Property Inventory
  async getPropertyInventory(getPropertyRateInvenotryDto: GetPropertyRateInvenotryDto) {
    return await this.channelManagerXSdk.getPropertyInventory(getPropertyRateInvenotryDto);
  }

  async getPropertyRate(getPropertyRateInvenotryDto: GetPropertyRateInvenotryDto) {
    const { propertyId, fromDate, toDate } = getPropertyRateInvenotryDto;

    // Step 1: Get Channex Property
    const getProperty =
      await this.repositories.channelPropertySyncRepository.getChannelProperty(propertyId);
    const homeyhutsPropertyId = getProperty?.hhPropertyId;

    // Step 2: Get Homeyhuts prices
    const propertyManagePrice = await lastValueFrom(
      this.propertyClient.send('getPropertyPrices', homeyhutsPropertyId),
    );

    const defaultPrice = parseFloat(propertyManagePrice?.defaultPrice ?? '0');

    // Step 3: Get existing rate data from SDK
    const sdkRates = await this.channelManagerXSdk.getPropertyRate(getPropertyRateInvenotryDto);

    // Step 4: Inject homeyhuts pricing
    const start = new Date(fromDate);
    const end = new Date(toDate);
    const homeyhutsRates: Record<string, { rate: string }> = {};

    // Map price ranges for easy lookup
    const priceMap = new Map<string, number>();
    for (const priceEntry of propertyManagePrice?.data || []) {
      const priceStart = new Date(priceEntry.startDate);
      const priceEnd = new Date(priceEntry.endDate);
      const priceValue = parseFloat(priceEntry.price?.$numberDecimal ?? '0');

      for (let d = new Date(priceStart); d <= priceEnd; d.setDate(d.getDate() + 1)) {
        const dateStr = d.toISOString().split('T')[0];
        priceMap.set(dateStr, priceValue);
      }
    }

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split('T')[0];
      const rate = priceMap.get(dateStr) ?? defaultPrice;

      homeyhutsRates[dateStr] = {
        rate: rate.toString(),
      };
    }

    return {
      ...sdkRates,
      homeyhuts: homeyhutsRates,
    };
  }

  async createPricing(updateRatesDto: UpdateRatesDto) {
    const channexPayload: any[] = [];
    const homeyhutsRateData: Record<string, number> = {};
    const homeyhutsPropertyId: string = updateRatesDto.values?.find(
      (el) => el.rate_plan_id === 'homeyhuts',
    )?.property_id;

    for (const item of updateRatesDto.values) {
      const { property_id, rate_plan_id, date, rate } = item;

      if (rate_plan_id === 'homeyhuts') {
        homeyhutsRateData[date] = rate;
      } else {
        channexPayload.push({ property_id, rate_plan_id, date, rate });
      }
    }

    const promises: Promise<any>[] = [];

    // Channex API call - Direct SDK call (queue logic removed)
    if (channexPayload.length > 0) {
      const propertyId = channexPayload[0]?.property_id;
      console.log(`[${new Date().toISOString()}] [CHANNEX_RATE] START - propertyId=${propertyId}, payloadSize=${channexPayload.length}`);
      promises.push(
        this.channelManagerXSdk.createPricing({ values: channexPayload })
          .then((response) => {
            console.log(`[${new Date().toISOString()}] [CHANNEX_RATE] SUCCESS - propertyId=${propertyId}, response=${JSON.stringify(response)}`);
            return response;
          })
          .catch((error) => {
            console.error(`[${new Date().toISOString()}] [CHANNEX_RATE] ERROR - propertyId=${propertyId}, error=${error.message}`, error);
            throw error;
          }),
      );
    }

    // HomeyHuts via TCP call
    if (homeyhutsPropertyId && Object.keys(homeyhutsRateData).length > 0) {
      promises.push(this.updateRateHomeyhuts(homeyhutsPropertyId, homeyhutsRateData));
    }

    const results = await Promise.all(promises);
    return { message: 'Rates updated', results };
  }

  async getChannexProperty(channexPropertyId: string, roomTypeId: string) {
    return this.repositories.channelPropertySyncRepository.getChannexProperty(
      channexPropertyId,
      roomTypeId,
    );
  }

  private async updateRateHomeyhuts(propertyId: string, rateData: any) {
    const entries = Object.entries(rateData).map(([date, price]) => ({
      date,
      price: Number(price),
    }));

    const results = [];

    for (const entry of entries) {
      try {
        const result = await lastValueFrom(
          this.propertyClient.send('createManagePriceForCM', {
            propertyId,
            startDate: entry.date,
            endDate: entry.date,
            price: entry.price.toString(),
          }),
        );

        if (Array.isArray(result)) {
          results.push(...result);
        } else {
          results.push(result);
        }
      } catch (error) {
        // Log error but continue with other dates
        console.error(
          `Failed to update price for date ${entry.date} (₹${entry.price}):`,
          error?.message || error?.toString() || 'Unknown error',
        );
        // Optionally: collect errors to return
        // errors.push({ date: entry.date, price: entry.price, error: error.message });
      }
    }

    // Log Activity for Rate Update
    emitPropertyActivityLog(this.propertyClient, {
      propertyId: propertyId.toString(),
      user: {
        source: 'System',
      },
      eventType: 'RATE_UPDATED', // From newly added enum
      source: 'channel_manager',
      changes: {
        dates: entries.map(e => e.date),
        price: entries[0]?.price, // Assuming uniform price update
      },
      description: `Channel Manager Rate Updated: ${entries.length} dates`,
    });

    return results;
  }

  /**
   * Updates bulk rates for both HomeHuts and Channex systems
   * @param updateBulkRatesDto - DTO containing rate update parameters
   * @returns Message indicating successful rate update with results
   */
  async updateBulkRate(updateBulkRatesDto: UpdateBulkRatesDto) {
    // Destructure required properties from DTO
    const { from, to, days, price, propertyId, hhPropertyId } = updateBulkRatesDto;

    // Get array of specific dates based on date range and days
    const specificDates = getSpecificDates(from, to, days);
    console.log('specificDates avail', specificDates);

    // Extract HomeHuts specific rate
    const homeyhutsRate = price?.homeyhuts;
    const homeyhutsRateData: Record<string, number> = {};
    const channexRatesPayload = [];

    // Mapping for converting full day names to abbreviated versions
    const dayMapping = {
      monday: 'mo',
      tuesday: 'tu',
      wednesday: 'we',
      thursday: 'th',
      friday: 'fr',
      saturday: 'sa',
      sunday: 'su',
    };

    // Convert day names to abbreviated format
    const mappedDays = days.map((day) => dayMapping[day.toLowerCase()] || day);

    // Prepare rate data for HomeHuts system
    if (homeyhutsRate) {
      for (const date of specificDates) {
        homeyhutsRateData[date] = homeyhutsRate;
      }
    }

    // Build payload for Channex rate updates
    for (const [ratePlanId, rate] of Object.entries(price)) {
      if (ratePlanId !== 'homeyhuts') {
        channexRatesPayload.push({
          property_id: propertyId,
          rate_plan_id: ratePlanId,
          date_from: from,
          date_to: to,
          rate: rate,
          days: mappedDays,
        });
      }
    }
    console.log('homeyhutsRateData:', homeyhutsRateData);
    // Prepare promises for parallel execution
    const promises = [];

    // Add HomeHuts rate update promise if applicable
    if (homeyhutsRate) {
      promises.push(this.updateRateHomeyhuts(hhPropertyId, homeyhutsRateData));
    }

    // Add Channex rate update promise if payload exists - Direct SDK call (queue logic removed)
    if (channexRatesPayload.length > 0) {
      const propertyId = channexRatesPayload[0]?.property_id;
      console.log(`[${new Date().toISOString()}] [CHANNEX_BULK_RATE] START - propertyId=${propertyId}, payloadSize=${channexRatesPayload.length}`);
      promises.push(
        this.channelManagerXSdk.createPricing({ values: channexRatesPayload })
          .then((response) => {
            console.log(`[${new Date().toISOString()}] [CHANNEX_BULK_RATE] SUCCESS - propertyId=${propertyId}, response=${JSON.stringify(response)}`);
            return response;
          })
          .catch((error) => {
            console.error(`[${new Date().toISOString()}] [CHANNEX_BULK_RATE] ERROR - propertyId=${propertyId}, error=${error.message}`, error);
            throw error;
          }),
      );
    }

    // Execute all updates concurrently
    const results = await Promise.all(promises);
    // Log Activity for Rate Update
    emitPropertyActivityLog(this.propertyClient, {
      propertyId: propertyId.toString(),
      user: {
        source: 'System',
      },
      eventType: 'RATE_UPDATED', // From newly added enum
      source: 'channel_manager',
      changes: {
        dates: specificDates,
        price: price, // Assuming uniform price update
      },
      description: `Channel Manager Rate Updated: ${specificDates.length} dates`,
    });
    return { message: 'Rates updated successfully', results };
  }

  async getBookingRevision(revisionId: string) {
    const result = await this.channelManagerXSdk.fetchBookingRevisionFromPMS(revisionId);
    const propertyData = await this.repositories.channelPropertySyncRepository.getChannelProperty(
      result?.payload?.property_id,
    );
    try {
      const request = {
        revisionId: revisionId,
      };
      await this.repositories.channexBookingLogsRepository.createBookingLogs(
        result?.relationships.data.property?.id,
        new ObjectId(propertyData?.hhPropertyId),
        request,
        result,
      );
    } catch (error) {
      console.log(error);
    }
    return result;
  }

  async createWebhookLog(d: {
    channexPropertyId: string;
    hhPropertyId?: Types.ObjectId;
    request: object;
    response: object;
  }) {
    try {
      await this.repositories.channexBookingLogsRepository.createBookingLogs(
        d.channexPropertyId,
        d.hhPropertyId,
        d.request,
        d.response,
      );
    } catch (error) {
      console.log(error);
    }
  }

  async updateRateByPercentage(data: UpdateRateByPercentageDto[]) {
    await Promise.all(
      data.map(async (item) => {
        const d = await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
          new ObjectId(item.propertyId),
        );

        if (d) {
          const ratePlans = await this.channelManagerXSdk.getPropertyRatePlanByRoomId(d.roomTypeId);

          const ratePlanIds = (ratePlans || [])
            ?.filter(
              (f) =>
                !(f.attributes.rate_mode === 'derived' && f?.relationships?.parent_rate_plan?.data),
            )
            ?.map((el) =>
              (el?.attributes?.rate_mode === 'manual'
                ? el?.attributes?.options
                : el?.attributes?.options?.filter((f) => f.is_primary)
              )?.map((ell) => ell.id),
            )
            ?.flat();

          if (ratePlanIds.length > 0) {
            const postData = [];

            // Check if priceList is provided (actual calculated prices)
            if (item.priceList && item.priceList.length > 0) {
              // Use actual calculated prices from priceList
              item.priceList.forEach((priceItem) => {
                ratePlanIds?.forEach((rp) => {
                  const rate = Math.max(Math.round(Number(priceItem.price) * 100), 0);

                  postData.push({
                    property_id: d.channexPropertyId,
                    rate_plan_id: rp,
                    date: priceItem.date,
                    rate,
                  });
                });
              });
            } else {
              // Fallback to old percentage-based calculation
              const fromDate = item?.datesList?.reduce((min, curr) =>
                dayjs(curr).isBefore(dayjs(min)) ? curr : min,
              );

              const toDate = item?.datesList.reduce((max, curr) =>
                dayjs(curr).isAfter(dayjs(max)) ? curr : max,
              );

              const rates = await this.channelManagerXSdk.getPropertyRate({
                fromDate,
                toDate,
                propertyId: d.channexPropertyId,
              });

              item?.datesList?.forEach((date) => {
                ratePlanIds?.forEach((rp) => {
                  let rate = Number(rates?.[rp]?.[date]?.rate);

                  if (item.type === 'increaseBy') {
                    rate = Math.max(rate + rate * (item.value / 100), 0);
                  }

                  if (item.type === 'decreaseBy') {
                    rate = Math.max(rate - rate * (item.value / 100), 0);
                  }

                  if (isNaN(rate)) {
                    rate = 0;
                  } else {
                    rate = Math.floor(rate) * 100;
                  }

                  postData.push({
                    property_id: d.channexPropertyId,
                    rate_plan_id: rp,
                    date,
                    rate,
                  });
                });
              });
            }

            // Direct SDK call (queue logic removed)
            await this.channelManagerXSdk.createPricing({
              values: postData,
            });
          }
        }
      }),
    );

    return { message: 'Rates updated successfully' };
  }

  async updateManagePriceRates({
    hhPropertyId,
    dates,
    price,
  }: UpdateManagePriceRatesDto) {
    if (!ObjectId.isValid(hhPropertyId)) {
      throw new BadRequestException('Invalid Homeyhuts property id');
    }

    const uniqueDates = Array.from(
      new Set(
        (dates || [])
          .map((date) => dayjs(date).format('YYYY-MM-DD'))
          .filter((dateStr) => dayjs(dateStr, 'YYYY-MM-DD', true).isValid()),
      ),
    );

    if (!uniqueDates.length) {
      return { message: 'No valid dates provided for rate sync' };
    }

    const numericPrice = Number(price);

    if (Number.isNaN(numericPrice)) {
      throw new BadRequestException('Invalid price value');
    }

    const mapping =
      await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
        new ObjectId(hhPropertyId),
      );


    if (!mapping) {
      return { message: 'Channex mapping not found for property' };
    }

    const ratePlans = await this.channelManagerXSdk.getPropertyRatePlanByRoomId(mapping.roomTypeId);

    const ratePlanIds =
      ratePlans
        ?.filter(
          (ratePlan) =>
            !(
              ratePlan.attributes.rate_mode === 'derived' &&
              ratePlan?.relationships?.parent_rate_plan?.data
            ),
        )
        ?.flatMap((ratePlan) =>
          (ratePlan?.attributes?.rate_mode === 'manual'
            ? ratePlan?.attributes?.options
            : ratePlan?.attributes?.options?.filter((option) => option.is_primary)
          )?.map((option) => option.id),
        )
        ?.filter(Boolean) || [];

    if (!ratePlanIds.length) {
      return { message: 'No eligible rate plans found for property' };
    }

    const cents = Math.max(Math.round(numericPrice * 100), 0);

    const values = ratePlanIds.flatMap((ratePlanId) =>
      uniqueDates.map((date) => ({
        property_id: mapping.channexPropertyId,
        rate_plan_id: ratePlanId,
        date,
        rate: cents,
      })),
    );


    if (!values.length) {
      return { message: 'No rate payload generated for sync' };
    }
    // Direct SDK call (queue logic removed)
    await this.channelManagerXSdk.createPricing({
      values,
    });

    // Log Activity for Price Update
    emitPropertyActivityLog(this.propertyClient, {
      propertyId: hhPropertyId,
      user: {
        source: 'System',
      },
      eventType: 'channel_manager_rate_plan_update',
      source: 'channel_manager',
      changes: {
        dates: uniqueDates,
        price: numericPrice,
      },
      description: `Channel Manager Price Updated: ${uniqueDates.length} dates, Price: ${numericPrice}`,
    });

    return {
      message: 'Manage price sync completed',
      count: values.length,
    };
  }

  async getRoomsDetails(propertyId: string) {
    const rooms = await this.channelManagerXSdk.getPropertyRoomTypeByPropertyId(propertyId);
    const hhProperties = (
      await this.repositories.channelPropertySyncRepository.getChannelPropertySyncByChannexId(
        propertyId,
      )
    )?.reduce((acc, cur) => ({ ...acc, [cur?.roomTypeId]: cur.hhPropertyId }), {});

    const data = await Promise.all(
      rooms
        ?.sort((a, b) => a.attributes.position - b.attributes.position)
        ?.map(async (room) => {
          const ratePlans = await this.channelManagerXSdk.getPropertyRatePlanByRoomId(room.id);
          const propertyBasicDetails = hhProperties?.[room.id]
            ? (
              await lastValueFrom(
                this.propertyClient.send('getPropertyBasicDetails', [hhProperties[room.id]]),
              )
            )?.[0]
            : {};

          return {
            id: room.id,
            propertyBasicDetails: propertyBasicDetails,
            attributes: {
              id: room.id,
              title: room.attributes.title,
              occ_adults: room.attributes.occ_adults,
              occ_children: room.attributes.occ_children,
              occ_infants: room.attributes.occ_infants,
              default_occupancy: room.attributes.default_occupancy,
            },
            ratePlans: ratePlans?.map((el) => ({
              id: el.id,
              attributes: {
                id: el.id,
                title: el.attributes.title,
                rate_mode: el.attributes.rate_mode,
                options: el.attributes.options,
                sell_mode: el.attributes.sell_mode,
              },
              relationships: el.relationships,
            })),
          };
        }),
    );

    return data;
  }

  getConnectedPropertiesByHHPropertyIds(hhPropertyIds: string[]) {
    return this.repositories.channelPropertySyncRepository.getConnectedPropertiesByHHPropertyIds(
      hhPropertyIds,
    );
  }

  async isPropertyConnectedToChannex(hhPropertyId: Types.ObjectId) {
    const propertySync =
      await this.repositories.channelPropertySyncRepository.getChannelPropertySync(hhPropertyId);
    return {
      isConnected: !!propertySync,
      channexPropertyId: propertySync?.channexPropertyId || null,
    };
  }

  async getAllConnectedHHPropertyIds() {
    return await this.repositories.channelPropertySyncRepository.getAllConnectedHHPropertyIds();
  }

  async updateDectivateProperty(hhPropertyId: Types.ObjectId) {
    await this.repositories.channelPropertySyncRepository.updateChannexProperty(
      new Types.ObjectId(hhPropertyId),
    );
    return {
      message: 'Deactvation from channex HH Done',
    };
  }

  async getChannelInfo(channelId: string) {
    return await this.channelManagerXSdk.getChannelInfo({ channel_id: channelId });
  }

  async updateChannelBookingSetting(channelId: string, data: any) {
    const [response, errors] = await this.channelManagerXSdk.putChannelBookingSetting({
      data,
      channel_id: channelId,
    });

    if (errors) {
      throw new BadRequestException(errors?.details?.booking_setting?.join(', '));
    }

    return response;
  }

  async updateChannelPriceSetting(channelId: string, data: any) {
    const [response, errors] = await this.channelManagerXSdk.putChannelPriceSetting({
      data,
      channel_id: channelId,
    });

    if (errors) {
      throw new BadRequestException(errors?.details?.pricing_setting?.join(', '));
    }

    return response;
  }

  async updateChannelAvailabilityRule(channelId: string, data: any) {
    const [response, errors] = await this.channelManagerXSdk.putChannelAvailabilityRule({
      data,
      channel_id: channelId,
    });

    if (errors) {
      throw new BadRequestException(errors?.details?.availability_rule?.join(', '));
    }

    return response;
  }

  async fullSyncChannel(addFullSyncLogsDto: AddFullSyncLogsDto) {
    const response = await this.channelManagerXSdk.fullSyncChannel(addFullSyncLogsDto.channelId);
    const fullSyncLogs = await this.repositories.channelFullSyncLogsRepository.create({
      channelId: addFullSyncLogsDto.channelId,
      channelName: addFullSyncLogsDto.channelName,
      hhPropertyId: new Types.ObjectId(addFullSyncLogsDto.hhPropertyId),
      response,
      syncType: 'FULL_SYNC',
      request: {},
    });
    return {
      message: 'Full sync completed',
      response,
      createdAt: fullSyncLogs?.createdAt,
    };
  }

  async addFullSyncLogs(channelId: string, hhPropertyId: Types.ObjectId, syncType: string, response: any, request: any, channelName: string) {
    const fullSyncLogs = await this.repositories.channelFullSyncLogsRepository.create({
      channelId,
      hhPropertyId,
      syncType,
      response,
      request,
      channelName,
    });
    console.log(fullSyncLogs);
    return {
      message: 'Full sync completed',
      response,
      createdAt: fullSyncLogs?.createdAt,
    };
  }

  async getFullSyncLogs(addFullSyncLogsDto: AddFullSyncLogsDto) {
    let fullSyncLogs;
    if (addFullSyncLogsDto.channelName === 'homeyhuts') {
      fullSyncLogs = await this.repositories.channelFullSyncLogsRepository.getSyncByChannelIdAndHomeyhutsPropertyId(addFullSyncLogsDto.hhPropertyId, addFullSyncLogsDto.channelName);
      if (!fullSyncLogs) {
        return {
          message: 'No full sync data found',
        };
      }
      return {
        message: 'Full sync completed',
        createdAt: fullSyncLogs?.createdAt,
      };
    } else {
      fullSyncLogs = await this.repositories.channelFullSyncLogsRepository.getLatestSyncByChannelIdAndChannelName(addFullSyncLogsDto.channelId, addFullSyncLogsDto.channelName);
      if (!fullSyncLogs) {
        return {
          message: 'No full sync data found',
        };
      }
      return {
        message: 'Full sync completed',
        createdAt: fullSyncLogs?.createdAt,
      };
    }
  }
  async createAvailabilityLog(channexPropertyId?: string, hhPropertyId?: Types.ObjectId, request?: object, response?: object) {
    return await this.repositories.createAvailabilityLogRepository.createAvailabilityLog(channexPropertyId, hhPropertyId, request, response);
  }

  async getPropertyRestrictions(getPropertyRestrictionsDto: GetPropertyRestrictionsDto) {
    return await this.channelManagerXSdk.getPropertyRestrictions(getPropertyRestrictionsDto);
  }

  async updateRestrictions(updateRatesDto: UpdateRatesDto) {
    return await this.channelManagerXSdk.updateRestrictions(updateRatesDto);
  }

  /**
   * Fetch Channex rates for a given HH property ID and date range.
   * Returns a flat map of { [date: string]: number } using the primary (non-derived) rate plan.
   */
  async getChannexRatesForSync(data: {
    hhPropertyId: string;
    fromDate: string;
    toDate: string;
  }): Promise<{ channexPropertyId: string | null; rates: Record<string, number> }> {
    const mapping = await this.repositories.channelPropertySyncRepository.getChannelPropertySync(
      new ObjectId(data.hhPropertyId),
    );

    if (!mapping) {
      return { channexPropertyId: null, rates: {} };
    }

    const sdkRates = await this.channelManagerXSdk.getPropertyRate({
      propertyId: mapping.channexPropertyId,
      fromDate: data.fromDate,
      toDate: data.toDate,
    });
    console.log("SDK Rates for property:", sdkRates);


    // Pick primary (non-derived) rate plan IDs
    const ratePlans = await this.channelManagerXSdk.getPropertyRatePlanByRoomId(mapping.roomTypeId);

    console.log("All Rate Plans for property:", ratePlans?.map((rp: any) => ({
      id: rp.id,
      title: rp.attributes?.title,
      rate_mode: rp.attributes?.rate_mode,
      is_derived: rp.attributes?.rate_mode === 'derived' && rp?.relationships?.parent_rate_plan?.data ? true : false,
    })));
    const primaryRatePlanIds =
      ratePlans
        ?.filter(
          (rp: any) =>
            !(rp.attributes?.rate_mode === 'derived' && rp?.relationships?.parent_rate_plan?.data),
        )
        ?.flatMap((rp: any) =>
          (rp.attributes?.rate_mode === 'manual'
            ? rp.attributes?.options
            : rp.attributes?.options?.filter((o: any) => o.is_primary)
          )?.map((o: any) => o.id),
        )
        ?.filter(Boolean) || [];
        console.log("Primary Rate Plan IDs for sync:", primaryRatePlanIds);

    const dateRateMap: Record<string, number> = {};

    for (const rpId of primaryRatePlanIds) {
      const rpRates: Record<string, { rate: string }> = sdkRates?.[rpId] ?? {};
      for (const [date, value] of Object.entries(rpRates)) {
        const numRate = Number(value?.rate ?? 0);
        if (!dateRateMap[date]) {
          dateRateMap[date] = numRate;
        }
      }
    }

    return { channexPropertyId: mapping.channexPropertyId, rates: dateRateMap };
  }
}
