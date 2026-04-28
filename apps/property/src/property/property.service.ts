import { ClientSession, PipelineStage, Types } from 'mongoose';
import { lastValueFrom } from 'rxjs';

import { whatsappTemplates } from '@app/common';
import { GetPropertyLogsDto } from './dto/getPropertyLogs.dto';
import { UnifiedSearchDto } from './dto/unifiedSearch.dto';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import axios from 'axios';
import ical from 'ical-generator';

import {
  AUTH_SERVICE,
  BlockType,
  BOOKING_SERVICE,
  CHANNEL_MANAGER_SERVICE_X,
  convertDateIntoDays,
  generateRandomString,
  GstDisplayMode,
  guestRoleId,
  HOST_IT_YOURSELF,
  longTermCancellationPolicy,
  NOTIFICATIONS_SERVICE,
  PlanTypes,
  PropertyCurrentSteps,
  PropertyFileType,
  PropertyStatusType,
  sendResponse,
  standardCancellationPolicy,
  TRAVEL_AGENT_SERVICE,
  travelAgentCode,
  UserDocument,
  UserSubTypeCode,
} from '@app/common';
import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PropertyActivityEventType, PropertyActivitySource } from '@app/common';
import { PropertyActivityLogDocument } from '@app/common/models/propertyActivityLog.schema';
import dayjs from 'dayjs';
import { ObjectId } from 'mongodb';

import { PropertyAddressService } from '../propertyAddress/propertyAddress.service';
import { PropertyFilesService } from '../propertyFiles/propertyFiles.service';
import { PropertySettingsService } from '../propertySettings/propertySettings.service';

import { PropertyRatingDocument } from '@app/common/models/propertyRating.schema';
import { Workbook } from 'exceljs';
import { addPricePipeline, parseExternalCalendarData } from '../utils';
import { GetFeaturedListDto, GetRegStatusList } from './dto/getFeaturedList.dto';
import { GetNonFeaturedListDto } from './dto/getNonFeaturedList.dto';
import {
  GetDeletedPropertyAdminListDto,
  GetPropertyAdminListDto,
} from './dto/getpropertyAdminList.dto';
import { GetPropertyBookingDto } from './dto/getPropertyBooking.dto';
import { GetPropertySerialIdDto } from './dto/getPropertyBySerialId.dto';
import { GetPropertyCityDto } from './dto/getPropertyCities.dto';
import {
  GetAdminPropertyManageListDto,
  GetPropertyListDto,
  UpdatePropertyBookingStatusDto,
} from './dto/getPropertyList.dto';
import { GetPropertyVerificationListDto } from './dto/getPropertyVerificationList.dto';
import { PropertyDetailDto } from './dto/propertyDetail.dto';
import { GetPropertyOccupancyDto } from './dto/propertyOccupancy.dto';
import { GetPropertyOccupancyExportDto } from './dto/propertyOccupancyExport.dto';
import { UpdatePropertyCurrentStepDto } from './dto/updatePropertyCurrentStep.dto';
import { UpdatePropertySettingValuedDto } from './dto/updatePropertySettingValue.dto';
import { UpdatePropertyStatusdDto } from './dto/updatePropertyStatus.dto';
import { UpdatePropertyGstDto } from './dto/updatePropertyGst.dto';
import { PropertyRepository } from './property.repository';
import { Logger } from '@nestjs/common';
//prettier-ignore
import { PropertyBlockDate, PropertyPrice } from '@app/common/interfaces/property.interface';

import { PropertyAccommodationTypeService } from '../accommodationType/accommodationType.service';
import { AdminFeesAndTaxService } from '../adminFeesAndTax/adminFeesAndTax.service';
import { ChatBotUserQueriesService } from '../chatBotUserQueries/chatBotUserQueries.service';
import { PropertyAddressDto } from '../propertyAddress/dto/propertyAddress.dto';
import { PropertyAmenitiesService } from '../propertyAmenities/propertyAmenities.service';
import { PropertyBlockDateService } from '../propertyBlockDate/propertyBlockDate.service';
import { PropertyClusterService } from '../propertyCluster/propertyCluster.service';
import { PropertyCopyService } from '../propertyCopy/propertyCopy.service';
import { PropertyLikeService } from '../propertyLike/propertyLike.service';
import { GetAllPropertyPriceDto } from '../propertyManagePrice/dto/createManagePrice.dto';
import { PropertyManagePriceService } from '../propertyManagePrice/propertyManagePrice.service';
import { PropertyMasterSettingsService } from '../propertyMasterSettings/propertyMasterSettings.service';
import { PropertyShareCountService } from '../propertyShareCount/propertyShareCount.service';
import { PropertyTypeService } from '../propertyType/propertyType.service';
import { PropertyUniqueService } from '../propertyUnique/propertyUnique.service';
import { PropertyViewCountService } from '../propertyViewCount/propertyViewCount.service';
import { TripRatingService } from '../trip-rating/trip-rating.service';
import { PropertySeoService } from '../propertySeo/propertySeo.service';
import { BookingPropertyDetailDto } from './dto/bookingPropertyDetail.dto';
import { ChatBotUserQueryDto } from './dto/chatBotUserQuery.dto';
import { CreateTripRating } from './dto/createTripRating.dto';
import { GetCancellationPolicyDto } from './dto/getCancellationPolicyInfo.dto';
import { CreatePropertyBookingLeadDto } from './dto/getPropertyBooking.dto';
import { GetPropertyListForClusterDto } from './dto/getPropertyListForCluster.dto';
import { ImportExternalCalendarsDto } from './dto/importCalendar.dto';
import { PropertyInfoForChatbotDto } from './dto/propertyInfoForChatBot.dto';
import { UpdatePropertyOwnerIdDto } from './dto/updatePropertyOwnerId.dto';
import { UpdateTripRating } from './dto/updateTripRating.dto';
import property from 'ical.js/dist/types/property';
type PropertyRatingView = Omit<PropertyRatingDocument, 'user'> & { userDetails: any };

interface BlockDocument {
  _id: Types.ObjectId;
  status?: boolean;
  deleted?: boolean;
  deletedAt?: null | Date;
  blockType: string;
  reason: string;
  startDate: Date;
  endDate: Date;
  propertyId?: Types.ObjectId;
  bookingId?: Types.ObjectId;
  blockId: string;
  createdAt?: Date;
  updatedAt?: Date;
}

type PartialBlockDocument = Partial<BlockDocument>;

@Injectable()
export class PropertyService {
  constructor(
    @Inject(forwardRef(() => PropertyFilesService))
    private readonly propertyFilesService: PropertyFilesService,
    @Inject(NOTIFICATIONS_SERVICE)
    private readonly notificationService: ClientProxy,
    @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
    private readonly propertyRepository: PropertyRepository,
    private readonly propertySettingsService: PropertySettingsService,
    private readonly propertyBlockDateService: PropertyBlockDateService,
    private readonly propertyAddressService: PropertyAddressService,
    private readonly propertyTypeService: PropertyTypeService,
    private readonly propertyUniqueService: PropertyUniqueService,
    private readonly propertyAccommodationTypeService: PropertyAccommodationTypeService,
    private readonly propertyAmenitiesService: PropertyAmenitiesService,
    private readonly propertyMasterSettingsService: PropertyMasterSettingsService,
    private readonly adminFeesAndTaxService: AdminFeesAndTaxService,
    private readonly configService: ConfigService,
    @Inject(BOOKING_SERVICE)
    private readonly bookingClient: ClientProxy,

    @Inject(CHANNEL_MANAGER_SERVICE_X)
    private readonly channelManagerXClient: ClientProxy,
    private readonly propertyLikeService: PropertyLikeService,
    private readonly propertyShareCountService: PropertyShareCountService,
    @Inject(forwardRef(() => PropertyViewCountService))
    private readonly propertyViewCountService: PropertyViewCountService,
    private readonly PropertyCopyService: PropertyCopyService,
    private readonly chatBotUserQueriesService: ChatBotUserQueriesService,
    @Inject(TRAVEL_AGENT_SERVICE)
    private readonly travelAgentClient: ClientProxy,
    private readonly propertyClusterService: PropertyClusterService,
    private readonly propertyManagePriceService: PropertyManagePriceService,
    @Inject(HOST_IT_YOURSELF)
    private readonly hostItYourselfClient: ClientProxy,
    private readonly tripRatingService: TripRatingService,
    private readonly propertySeoService: PropertySeoService,
    private readonly eventEmitter: EventEmitter2,
    @InjectModel(PropertyActivityLogDocument.name)
    private readonly propertyActivityLogModel: Model<PropertyActivityLogDocument>,
  ) { }


  async logPropertyActivity(payload: any) {
    this.eventEmitter.emit('property.activity', payload);
  }

  async sendCreateAndUpdatePropertyNotification(propertyStatus, context) {
    let activity;
    switch (propertyStatus) {
      case 'pending_approval':
        activity = 'PROPERTY_ONBOARDING_MAILS';
        break;
      case 'declined':
        activity = 'ADMIN_DECLINE_PROPERTY';
        break;
      case 'activated':
        activity = 'ADMIN_ACTIVATED_PROPERTY';
        break;
      case 'requested_info':
        activity = 'ADMIN_REQUESTED_INFO_PROPERTY';
        break;
      case 'reactivated':
        activity = 'REACTVATED_PROPERTY';
        break;
      case 'deactivated':
        activity = 'ADMIN_DEACTIVATED_PROPERTY';
        break;
      default:
        return; // If the property status does not match any case, do nothing.
    }
    const propertyNotify = this.notificationService.send('triggerActivity', {
      activity: activity,
      context: context,
    });
    await lastValueFrom(propertyNotify);
  }

  async createAndUpdateProperty(user, propertyDetailDto: PropertyDetailDto) {
    let property; // Variable to store the created or updated property

    if (propertyDetailDto?.propertySerialId) {
      // Update existing property
      const propertyDetails = await this.propertyRepository.getPropertyBySerialId({
        propertySerialId: propertyDetailDto.propertySerialId,
      });
      property = await this.propertyRepository.updateProperty(propertyDetailDto);

      if (
        property.propertyStatus !== propertyDetails.propertyStatus &&
        property.propertyStatus === 'pending_approval'
      ) {
        await this.sendCreateAndUpdatePropertyNotification(property.propertyStatus, {
          toHostMail: user.email,
          hostName: user.firstName,
          propertyName: property.title,
          createdDate: dayjs(property.createdAt).format('YYYY-MM-DD'),
          propertyAddress: propertyDetails?.address,
        });

        // Update host request form
        try {
          await lastValueFrom(
            this.hostItYourselfClient.send('update-host-request-form', {
              userId: user?._id,
              data: {
                IsListing: true,
              },
            }),
          );
        } catch (error) {
          console.log('error in updating host request form', error);
        }
      }
    } else {
      // Create new property
      if (!propertyDetailDto.agreedTermsAndConditions) {
        throw new UnprocessableEntityException('Agreed Terms & Condition is Mandatory');
      }

      property = await this.propertyRepository.createProperty(user, propertyDetailDto);


      try {
        if (propertyDetailDto.propertyCurrentStep === 'property_type') {
          await this.sendRoleNotifications('HOST_START_LIST_PROPERTY', {
            toHostMail: user.email,
            hostName: user.firstName,
          });
        }
      } catch (err) {
        console.log("Error", err)
      }

      if (property.propertyStatus === 'pending_approval') {
        const getPropertyAddressDto = { propertySerialId: property.propertySerialId };
        // const propertyAddress =
        //   await this.propertyAddressService.getPropertyAddress(getPropertyAddressDto);
        try {
          const propertyNotify = this.notificationService.send('triggerActivity', {
            activity: 'PROPERTY_ONBOARDING_MAILS',
            conttext: {
              toHostMail: user.email,
              hostName: user.firstName,
              propertyName: propertyDetailDto.title,
              createdDate: dayjs(property.createdAt).format('YYYY-MM-DD'),
              propertyAddress: property?.address,
            },
          });
          await lastValueFrom(propertyNotify);
          const isNewProperty = !propertyDetailDto.propertySerialId;
          const isPublishStep =
            propertyDetailDto.propertyCurrentStep === PropertyCurrentSteps.PUBLISHPROPERTY;

          if (isNewProperty || isPublishStep) {
            const eventType = isNewProperty
              ? PropertyActivityEventType.PROPERTY_CREATED
              : PropertyActivityEventType.PROPERTY_UPDATED;

            // Construct user object for logging
            const logUser = {
              userId: user?._id,
              name: user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : undefined,
              email: user?.email,
              phone: user?.phone,
              role: user?.userSubType,
            };

            const source = user?.isAdmin ? PropertyActivitySource.ADMIN : PropertyActivitySource.HOST;

            this.eventEmitter.emit('property.activity', {
              propertyId: property._id,
              user: logUser,
              eventType,
              source,
              changes: propertyDetailDto,
              description: isNewProperty
                ? `New property ${property.title} created`
                : `Property ${property.title} pending approval`,
            });
          }
        } catch (err) {
          console.log('Error', err);
        }
      }

      const createPropertySettingDto = {
        propertySerialId: property.propertySerialId,
        standardCancellationPolicy: standardCancellationPolicy,
        longTermCancellationPolicy: longTermCancellationPolicy,
      };
      await this.propertySettingsService.createPropertySettings(createPropertySettingDto, user);
    }

    // Common operation for adding video link after both create and update
    if (propertyDetailDto.videoLink) {
      await this.propertyFilesService.AddedVideoLink(property._id, propertyDetailDto.videoLink);
    }

    // Async Activity Logging
    // Only log if it's a new property OR if it's the final publish step



    return property;
  }

  async updatePropertyStatsFromExcel(file: any) {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    const workbook = new Workbook();
    await workbook.xlsx.load(file.buffer);

    const worksheet = workbook.getWorksheet(1);
    const results = {
      success: 0,
      failed: 0,
      errors: [],
    };

    // Iterate over rows starting from the second row (assuming first row is header)
    // using for loop instead of eachRow to handle async properly if needed, 
    // though eachRow is synchronous in exceljs common usage, we need to await db calls.
    // worksheet.eachRow header handling:

    // Get headers map
    const headers: { [key: string]: number } = {};
    const headerRow = worksheet.getRow(1);
    headerRow.eachCell((cell, colNumber) => {
      headers[cell.value?.toString().trim()] = colNumber;
    });

    const propertySerialIdCol = headers['propertySerialId'];
    const likeCol = headers['LikeCount'];
    const shareCountCol = headers['shareCount'];

    if (!propertySerialIdCol || !likeCol || !shareCountCol) {
      throw new BadRequestException('Missing required columns: propertySerialId, like, shareCount');
    }

    const rows = worksheet.getRows(2, worksheet.rowCount - 1) || [];

    for (const row of rows) {
      try {
        const propertySerialId = row.getCell(propertySerialIdCol).value;
        const likeCount = row.getCell(likeCol).value;
        const shareCount = row.getCell(shareCountCol).value;

        if (propertySerialId) {
          await this.propertyRepository.updatePropertyStats(
            Number(propertySerialId),
            Number(likeCount || 0),
            Number(shareCount || 0),
          );
          results.success++;
        }
      } catch (error) {
        results.failed++;
        results.errors.push({
          row: row.number,
          error: error.message,
        });
      }
    }

    return results;
  }

  async updatePropertyStatus(updatePropertyStatusdDto: UpdatePropertyStatusdDto) {
    const getPropertyId = await this.propertyRepository.getPropertyBySerialId({
      propertySerialId: updatePropertyStatusdDto?.propertySerialId,
    });
    const propertyAddress = await this.propertyAddressService.getPropertyAddress({
      propertySerialId: getPropertyId?.propertySerialId,
    });
    let planType = null;
    try {
      const planTypedata = await lastValueFrom(
        await this.authClient.send('get-host-by-user', getPropertyId?.hostUserId),
      );
      planType = planTypedata?.planType;
      if (!planType) {
        planType = PlanTypes.HH_MANAGED;
      }
    } catch (err) {
      console.log('error', err);
    }
    const userId = getPropertyId?.hostUserId || getPropertyId?.users[0].userId;
    const role = 'property_owner';

    console.log(`[PropertyActivationDebug] Updating status for property ${getPropertyId?._id} to ${updatePropertyStatusdDto?.propertyStatus}`);
    console.log(`[PropertyActivationDebug] Current Status: ${getPropertyId?.propertyStatus}`);

    if (updatePropertyStatusdDto?.propertyStatus === PropertyStatusType.ACTIVATED && getPropertyId?.defaultPrice < 500) {
      throw new UnprocessableEntityException(
        "Check base price it's below 500",
      );
    }


    const updatePropertyStatus = await this.propertyRepository.updatePropertyStatus(
      getPropertyId?._id,
      updatePropertyStatusdDto,
      planType,
      userId,
      role,
    );
    let managedService = 'diy';
    if (getPropertyId?.planType === PlanTypes.HH_MANAGED) {
      managedService = 'half-service';
    }
    await this.propertySettingsService.createPropertySettings({
      managedService: managedService,
      propertySerialId: getPropertyId?.propertySerialId,
    });

    if (
      updatePropertyStatus &&
      updatePropertyStatus?.propertyStatus !== getPropertyId?.propertyStatus
    ) {
      const hostUserDetail = await this.authClient.send(
        'getUserById',
        getPropertyId?.users[0].userId,
      );
      const hostDetails = await lastValueFrom(hostUserDetail);
      // send Mail To host on status change
      let context = {
        propertyName: getPropertyId?.title,
        message: updatePropertyStatusdDto?.declinedReason,
        propertyUrl: `${this.configService.get('PROPERTY_PAGE')}${getPropertyId?.propertySerialId}`,
        propertyId: getPropertyId?.propertySerialId,
        propertyAddress: propertyAddress?.address,
        toHostMail: hostDetails?.email,
        hostName: hostDetails?.firstName,
        toPropertyOwnerMail: '',
        propertyOwnerName: '',
      };

      if (
        getPropertyId.users?.length > 1 &&
        getPropertyId?.users[0].userId !== getPropertyId?.users[1].userId
      ) {
        const propertyOwner = await this.authClient.send(
          'getUserById',
          getPropertyId?.users[1].userId,
        );
        const propertyOwnerDetails = await lastValueFrom(propertyOwner);
        context = {
          ...context,
          toPropertyOwnerMail: propertyOwnerDetails.email,
          propertyOwnerName: propertyOwnerDetails.firstName,
        };
      }

      // Set Default Value For Advance Booking Length in Property Settings
      if (updatePropertyStatusdDto.propertyStatus === PropertyStatusType.ACTIVATED) {
        await this.propertySettingsService.createPropertySettings({
          advanceBookingLength: 6,
          propertySerialId: getPropertyId?.propertySerialId,
        });

        // Auto-generate SEO metadata on property activation
        try {
          await this.propertySeoService.generateSeoForProperty(getPropertyId._id);
          console.log(`[PropertySEO] SEO auto-generated for property ${getPropertyId._id}`);
        } catch (seoError) {
          console.log(`[PropertySEO] Error generating SEO for property ${getPropertyId._id}:`, seoError?.message);
        }

        try {
          const hostData = await lastValueFrom(
            this.authClient.send('get-host-by-user', getPropertyId?.hostUserId),
          );
          await lastValueFrom(
            this.hostItYourselfClient.send('add-property-to-plan', {
              userId: new Types.ObjectId(hostData?._id),
              propertyId: new Types.ObjectId(getPropertyId?._id),
            }),
          );
        } catch (error) {
          console.log('error in adding property plan', error);
        }
      }

      await this.sendCreateAndUpdatePropertyNotification(updatePropertyStatus?.propertyStatus, {
        ...context,
      });

      // Async Activity Logging for Status Change
      console.log(`[PropertyActivationDebug] Emitting property.activity event for status change`);
      const payload = {
        propertyId: getPropertyId._id,
        user: {
          userId: userId,
        },
        eventType: PropertyActivityEventType.STATUS_CHANGED,
        source: PropertyActivitySource.SYSTEM,
        changes: {
          oldStatus: getPropertyId.propertyStatus,
          newStatus: updatePropertyStatus.propertyStatus,
          reason: updatePropertyStatusdDto.declinedReason
        },
        description: `Property status changed from ${getPropertyId.propertyStatus} to ${updatePropertyStatus.propertyStatus}`
      };

      console.log(`[PropertyActivationDebug] Event Payload:`, JSON.stringify(payload, null, 2));

      this.eventEmitter.emit('property.activity', payload);
    }

    return updatePropertyStatus;
  }

  async getPropertyList() {
    return await this.propertyRepository.getPropertyList();
  }

  async getPropertyId(getPropertySerialIdDto: GetPropertySerialIdDto): Promise<any> {
    const propertyDetail = await this.propertyRepository.getPropertyId(getPropertySerialIdDto);
    if (propertyDetail) {
      return propertyDetail;
    }
    throw new BadRequestException('PropertyId Not Found');
  }

  async getProperty(conditions: any, selections: string[] = []): Promise<any> {
    const propertyDetail = await this.propertyRepository.getProperty(conditions, selections);
    if (propertyDetail) {
      return propertyDetail;
    }
    throw new BadRequestException('Property Not Found');
  }

  async getPropertyBySerialId(getPropertySerialIdDto: GetPropertySerialIdDto) {
    const propertyDetail =
      await this.propertyRepository.getPropertyBySerialId(getPropertySerialIdDto);
    const context = this.authClient.send('getUserList', propertyDetail.hostUserId);
    const hostUserList = await lastValueFrom(context);

    let propertyOwnerList: any = {};
    if (propertyDetail?.users?.length > 1) {
      const context = this.authClient.send('getUserList', propertyDetail.users[1].userId);
      propertyOwnerList = await lastValueFrom(context);
    }

    if (propertyDetail) {
      const { files } = propertyDetail;
      const propertySettingDetail = propertyDetail?.settings
        ? propertyDetail?.settings
        : await this.propertySettingsService.getPropertySettings({
          propertyId: propertyDetail?._id,
        });

      const propertyCoverImage = files?.filter(
        (item) => item.type === PropertyFileType.PROPERTYCOVER,
      )?.[0];

      const propertyVideo = files?.filter(
        (item) => item.type === PropertyFileType.PROPERTYVIDEO,
      )?.[0];

      const ratingDetails = (await this.addPropertyRatingsDetails(
        propertyDetail?._id?.toString(),
      )) as PropertyRatingView[];

      const propertyAddress = propertyDetail?.address
        ? propertyDetail?.address
        : await this.propertyAddressService.getPropertyAddress(getPropertySerialIdDto);

      const {
        blockDates,
        managingPrices,
        settings,
        address,
        files: file,
        ...rest
      } = propertyDetail;
      const value = {
        ...rest,
        hostDetail: hostUserList[0] ? hostUserList[0] : null,
        propertyOwner: propertyOwnerList[0] ? propertyOwnerList[0] : null,
        propertySettingDetail,
        propertyCoverImage: propertyCoverImage?.fileUrl ? propertyCoverImage?.fileUrl : null,
        propertyVideo: propertyVideo?.fileUrl ? propertyVideo?.fileUrl : null,
        propertyAddress: propertyAddress ? propertyAddress : null,
        ratingDetails,
      };

      return value;
    }
    throw new BadRequestException('Property Not Found');
  }

  async findPropertyBySerialId(propertySerialId: number, selectOptions: string[]): Promise<any> {
    return await this.propertyRepository.findPropertyBySerialId(propertySerialId, selectOptions);
  }

  async addPropertyRatingsDetails(propertyId: string) {
    const ratings = await this.tripRatingService.getRatings(propertyId, {
      limit: 5,
      includeDeleted: false,
      sortBy: 'rating',
      sortOrder: 'desc',
      excludeAttributes: [
        'deletedAt',
        'createdAt',
        'updatedAt',
        'deleted',
        'propertyId',
        'createdBy',
      ],
    });
    // Batch fetch booking guest details for all ratingDetails
    let ratingDetails: PropertyRatingView[] = [];
    if (Array.isArray(ratings?.data) && ratings.data.length) {
      // Attach userDetails to each rating and remove raw user
      ratingDetails = ratings.data.map(({ user, ...rest }) => ({
        ...rest,
        userDetails: user
          ? {
            _id: user._id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            phone: user.phone,
            // userSubType: user.userSubType,
          }
          : null,
      }));
    }
    return ratingDetails;
  }

  async getPreviewPropertyV3(getPropertySerialIdDto: GetPropertySerialIdDto, user?: UserDocument) {
    // Fetch property by serial ID (with user context if provided)
    const propertyDetail = await this.propertyRepository.getPropertyBySerialId(
      getPropertySerialIdDto,
      user,
    );
    // Only allow preview for activated properties (guests/unauthenticated)
    if (!user && propertyDetail?.propertyStatus !== 'activated') {
      throw new BadRequestException('Property Not Found');
    }
    if (
      user &&
      user.userSubType?.toString() === guestRoleId?._id.toString() &&
      propertyDetail?.propertyStatus !== 'activated'
    ) {
      throw new BadRequestException('Property Not Found');
    }

    if (!propertyDetail) {
      throw new BadRequestException('Property Not Found');
    }

    // Use embedded settings array if present, else fallback to service
    const propertySettingDetail = Array.isArray((propertyDetail as any)?.settings)
      ? (propertyDetail as any).settings
      : await this.propertySettingsService.getPropertySettings({ propertyId: propertyDetail?._id });

    // Use embedded files array if present, else fallback to service
    const files: any[] = Array.isArray((propertyDetail as any)?.files)
      ? ((propertyDetail as any).files as any[])
      : await this.propertyFilesService.getPropertyFiles(getPropertySerialIdDto);

    // Filter images (by type/extension, not deleted)
    const propertyImages = files.filter((f) => {
      const type = (f?.type || '').toString().toLowerCase();
      const ext = (f?.extension || '').toString().toLowerCase();
      const isImageType = type === 'image';
      const isImageExt = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext);
      return !f?.deleted && f?.type !== 'property_verification' && (isImageType || isImageExt);
    });

    // Find first video file (by type/extension, not deleted)
    const videoFile = files.find((f) => {
      const type = (f?.type || '').toString().toLowerCase();
      const ext = (f?.extension || '').toString().toLowerCase();
      const isVideoType = type === 'video';
      const isVideoExt = ['mp4', 'mov', 'mkv', 'webm'].includes(ext);
      return !f?.deleted && (isVideoType || isVideoExt);
    });

    const ratingDetails = (await this.addPropertyRatingsDetails(
      propertyDetail?._id?.toString(),
    )) as PropertyRatingView[];

    // Fetch host user details (single call)
    let hostDetail: any = null;
    if (propertyDetail?.users.length > 0) {
      const hostUser = propertyDetail.users.find((user) => user.role === 'HHHost');
      const hostUserId = hostUser?.userId ?? propertyDetail.hostUserId;
      const context = this.authClient.send('getUserList', [hostUserId]);
      const hostUserList = await lastValueFrom(context);
      hostDetail = hostUserList?.[0] || null;
    }

    // Map accommodation type (if present)
    const mappedAccommodationType = await this.getAccommodationMapping(
      propertyDetail?.propertyAccommodationTypeId,
    );
    let planType = propertyDetail?.planType;
    try{
    if (hostDetail?.email === 'bookings@homeyhuts.com' || hostDetail?._id ===  "68d512feb67f11081baf0c34") {
      planType = PlanTypes.SUBCRIPTION;
    }
  }  catch(err) {
    console.log("Error in comparing host email for plan type", err)
  }

    // Build WhatsApp URL (use host countryCode if present, else default to '91')
    let whatappUrl = '';
    const hostPhone = hostDetail?.phone;
    console.log(hostPhone);
    if (hostDetail && hostDetail.phone) {
      const cc = hostDetail.countryCode || '91';
      whatappUrl = `https://api.whatsapp.com/send/?phone=${cc}${hostPhone}&text&type=phone_number&app_absent=0`;
    }
    const property = this.getPropertyWithExcludedFields(propertyDetail, [
      'blockDates',
      'managingPrices',
      'settings',
      'files',
      'address',
    ]);
    return {
      ...property,
      planType,
      propertySettingDetail,
      propertyImage: propertyImages,
      propertyVideo: videoFile?.fileUrl ? videoFile?.fileUrl : null,
      propertyAddress: (propertyDetail as any)?.address,
      hostDetail,
      ratingDetails,
      mappedAccommodationType,
      whatappUrl,
    };
  }
  // Returns a property object excluding specified fields
  getPropertyWithExcludedFields(property: any, excludedFields: string[]) {
    return Object.keys(property).reduce((acc, key) => {
      if (!excludedFields.includes(key)) {
        acc[key] = property[key];
      }
      return acc;
    }, {});
  }

  async getB2BPriceValue(user: UserDocument, checkIn?: string) {
    try {
      if (!user) return 0; // Return 0 if no user is provided

      // Fetch the user's role
      const userSubType = await lastValueFrom(
        this.authClient.send('getRole', { _id: user?.userSubType }),
      );

      // Check if the user's role matches the travel agent code
      if (userSubType.code === travelAgentCode) {
        //Commented travel agent in uat
        // const b2bPriceValue = await lastValueFrom(
        //   this.travelAgentClient.send('ratePlanValue', { checkIn: checkIn }),
        // );
        // // Convert to number and return
        // return Number(b2bPriceValue.$numberDecimal) || 0; // Return 0 if conversion fails
      }
    } catch (error) {
      console.error('Error fetching B2B price value:', error);
    }

    // Default return value if no valid B2B price value is found
    return 0;
  }

  async getPropertyBooking(
    getPropertySerialIdDto: GetPropertySerialIdDto,
    getPropertyBookingDto: GetPropertyBookingDto,
    user?: UserDocument,
  ) {
    const b2bPriceValue = null;
    // try {
    //   if (user) {
    //     b2bPriceValue = await this.getB2BPriceValue(user, getPropertyBookingDto?.checkIn);
    //   }
    // } catch (error) {
    //   console.log('error', error);
    // }
    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) };
    const guest =
      Number(getPropertyBookingDto?.adults || 0) + Number(getPropertyBookingDto?.children || 0);

    let promoDisPercent: number | undefined;
    if (getPropertyBookingDto?.promo) {
      const promoContextData = this.bookingClient.send(
        'getPromoCode',
        getPropertyBookingDto?.promo,
      );
      const promoData = await lastValueFrom(promoContextData);
      promoDisPercent = promoData?.discounts;
    }

    const propertyDetail = await this.propertyRepository.getPropertyBookingBySerialId(
      getPropertySerialIdDto,
      user,
      {
        checkIn: getPropertyBookingDto?.checkIn,
        checkOut: getPropertyBookingDto?.checkOut,
        promoDisPercent,
        b2bPrice: b2bPriceValue ?? undefined,
        guest,
        feesAndTax,
      },
    );

    if (propertyDetail) {
      const {
        propertyDetails,
        priceDetails,
        hotPrice,
        propertySettingDetail = [],
        files,
        address,
        ...restPropertyDetail
      } = propertyDetail;

      const propertyImages = files?.filter((f) => f?.type === PropertyFileType.PROPERTYIMAGE);

      const propertyVideo = files.find((f) => f?.type === PropertyFileType.PROPERTYVIDEO)?.[0];

      const propertyBlockDates =
        await this.propertyBlockDateService.getPropertyBlockDates(getPropertySerialIdDto);

      const context = this.authClient.send('getUserList', propertyDetail?.hostUserId);
      const hostUserList = await lastValueFrom(context);

      const mappedAccommodationType = await this.getAccommodationMapping(
        propertyDetail?.propertyAccommodationTypeId,
      );
        let planType = propertyDetail?.planType;
    try{
    if (hostUserList[0]?.email === 'bookings@homeyhuts.com' || hostUserList[0]?._id ===  "68d512feb67f11081baf0c34") {
      planType = PlanTypes.SUBCRIPTION;
    }
  }  catch(err) {
    console.log("Error in comparing host email for plan type", err)
  }
     

      const value = {
        ...restPropertyDetail,
        files,
        address,
        priceData: priceDetails,
        hotPrice,
        propertySettingDetail,
        propertyImage: propertyImages,
        propertyVideo: propertyVideo?.fileUrl ? propertyVideo?.fileUrl : null,
        propertyAddress: address,
        propertyBlockDates,
        hostDetail: hostUserList[0] ? hostUserList[0] : null,
        mappedAccommodationType,
      };

      return value;
    }
    throw new BadRequestException('No Property');
  }

  async getVerificationPropertyById(getPropertySerialIdDto: GetPropertySerialIdDto) {
    const getpropertyId = await this.propertyRepository.getPropertyId(getPropertySerialIdDto);
    if (getpropertyId?._id) {
      const { files, address, settings } = getpropertyId;
      const getpropertyDetail = await this.propertyRepository.getVerificationPropertyById(
        getpropertyId._id,
      );

      const propertyCoverImage = files?.find(
        (f) => f?.type === PropertyFileType.PROPERTYCOVER,
      )?.[0];

      const value = {
        ...getpropertyDetail,
        propertyCoverImage: propertyCoverImage?.fileUrl ? propertyCoverImage?.fileUrl : null,
        propertySettingDetail: settings,
        propertyAddress: address,
      };

      return value;
    }
    throw new BadRequestException('Property Not Found');
  }

  async updatePropertyCurrentStep(
    updatePropertyCurrentStepDto: UpdatePropertyCurrentStepDto,
  ): Promise<any> {
    return await this.propertyRepository.updatePropertyCurrentStep(updatePropertyCurrentStepDto);
  }

  /**
   * Build a propertyId → clusterInfo map from an array of cluster documents.
   */
  private buildClusterInfoMap(clusters: any[]) {
    const map = new Map<string, { clusterId: string; clusterName: string; isParent: boolean }>();
    for (const cluster of clusters) {
      for (const entry of cluster.propertyIds) {
        map.set(entry.hhPropertyId.toString(), {
          clusterId: cluster._id.toString(),
          clusterName: cluster.clusterName,
          isParent: entry.hhPropertyId.toString() === cluster.parentHHPropertyId.toString(),
        });
      }
    }
    return map;
  }

  /**
   * Group and sort an enriched property list so that:
   *  - Clustered properties are grouped together
   *  - Within each cluster: parent first, then children sorted by bedrooms desc
   *  - Cluster groups are sorted by the parent property's createdAt desc
   *  - Standalone properties are sorted by createdAt desc
   *  - Clusters and standalone are interleaved by createdAt desc (newest first)
   */
  private groupAndSortWithClusters(enrichedData: any[]): any[] {
    const clusterGroupMap = new Map<string, any[]>();
    const standalone: any[] = [];

    for (const p of enrichedData) {
      if (p.clusterInfo) {
        const id = p.clusterInfo.clusterId;
        if (!clusterGroupMap.has(id)) clusterGroupMap.set(id, []);
        clusterGroupMap.get(id).push(p);
      } else {
        standalone.push(p);
      }
    }

    // Within each cluster: parent first, then children by bedrooms desc
    for (const group of clusterGroupMap.values()) {
      group.sort((a, b) => {
        if (a.clusterInfo?.isParent && !b.clusterInfo?.isParent) return -1;
        if (!a.clusterInfo?.isParent && b.clusterInfo?.isParent) return 1;
        return (b.bedrooms ?? -1) - (a.bedrooms ?? -1);
      });
    }

    // Helper: get a timestamp for sorting (use parent's createdAt, fallback to earliest member's)
    const getClusterSortTime = (group: any[]): number => {
      const parent = group.find((p) => p.clusterInfo?.isParent);
      const ts = parent?.createdAt ?? group[0]?.createdAt;
      return ts ? new Date(ts).getTime() : 0;
    };

    // Sort cluster groups by parent's createdAt desc
    const sortedGroups = Array.from(clusterGroupMap.values()).sort(
      (a, b) => getClusterSortTime(b) - getClusterSortTime(a),
    );

    // Sort standalone by createdAt desc
    standalone.sort(
      (a, b) => (b.createdAt ? new Date(b.createdAt).getTime() : 0) - (a.createdAt ? new Date(a.createdAt).getTime() : 0),
    );

    // Interleave clusters and standalone by createdAt desc
    const result: any[] = [];
    let gi = 0;
    let si = 0;
    while (gi < sortedGroups.length && si < standalone.length) {
      const clusterTime = getClusterSortTime(sortedGroups[gi]);
      const standaloneTime = standalone[si].createdAt ? new Date(standalone[si].createdAt).getTime() : 0;
      if (clusterTime >= standaloneTime) {
        result.push(...sortedGroups[gi]);
        gi++;
      } else {
        result.push(standalone[si]);
        si++;
      }
    }
    while (gi < sortedGroups.length) {
      result.push(...sortedGroups[gi]);
      gi++;
    }
    while (si < standalone.length) {
      result.push(standalone[si]);
      si++;
    }

    return result;
  }

  /**
   * Find cluster sibling property IDs that are not already in the returned set.
   */
  private findMissingSiblingIds(
    enrichedData: any[],
    clusters: any[],
    returnedPropertyIds?: Set<string>,
  ): Types.ObjectId[] {
    const returnedIds = returnedPropertyIds ?? new Set(enrichedData.map((p) => p.propertyId?.toString()));
    const clusterIdsInPage = new Set(
      enrichedData.filter((p) => p.clusterInfo).map((p) => p.clusterInfo.clusterId),
    );

    const siblingIds: Types.ObjectId[] = [];
    for (const cluster of clusters) {
      if (clusterIdsInPage.has(cluster._id.toString())) {
        for (const entry of cluster.propertyIds) {
          const id = entry.hhPropertyId.toString();
          if (!returnedIds.has(id)) {
            siblingIds.push(new Types.ObjectId(id));
          }
        }
      }
    }
    return siblingIds;
  }

  async getManageList(getPropertyListDto: GetPropertyListDto, user: UserDocument) {
    const result = await this.propertyRepository.getManageList(getPropertyListDto, user);

    // Fetch all clusters visible to this user
    const clusters = await this.propertyClusterService.getClusterListForUser(user);

    // Build propertyId (string) → clusterInfo map
    const clusterInfoMap = this.buildClusterInfoMap(clusters);

    // Enrich paged records with clusterInfo
    const enrichedData = result.data.map((property) => ({
      ...property,
      clusterInfo: clusterInfoMap.get(property.propertyId?.toString()) ?? null,
    }));

    // Pull in cluster siblings not returned by pagination so the full cluster is shown
    if (clusters.length > 0) {
      const returnedPropertyIds = new Set<string>(enrichedData.map((p) => p.propertyId?.toString()));
      const siblingIds = this.findMissingSiblingIds(enrichedData, clusters, returnedPropertyIds);

      if (siblingIds.length > 0) {
        const siblings = await this.propertyRepository.getManageListByIds(siblingIds);
        enrichedData.push(
          ...siblings.map((p) => ({
            ...p,
            clusterInfo: clusterInfoMap.get(p.propertyId?.toString()) ?? null,
          })),
        );
      }
    }

    return {
      ...result,
      data: this.groupAndSortWithClusters(enrichedData),
    };
  }

  async getAdminPropertyManageList(
    getPropertyListDto: GetPropertyListDto,
    getAdminPropertyManageListDto: GetAdminPropertyManageListDto,
  ) {
    const result = await this.propertyRepository.getAdminPropertyManageList(
      getPropertyListDto,
      getAdminPropertyManageListDto,
    );

    // Fetch all clusters (admin sees all clusters; filter to ones touching this host's properties)
    const allClusters = await this.propertyClusterService.getClusterListForUser({ isAdmin: true } as any);

    const propertyList: any[] = result?.data?.propertyList ?? [];
    const returnedPropertyIdSet = new Set(propertyList.map((p) => p.propertyId?.toString()));

    // Keep only clusters that overlap with the returned property list
    const relevantClusters = allClusters.filter((cluster) =>
      cluster.propertyIds.some((entry) => returnedPropertyIdSet.has(entry.hhPropertyId.toString())),
    );

    // Build propertyId → clusterInfo map
    const clusterInfoMap = this.buildClusterInfoMap(relevantClusters);

    // Enrich property list with clusterInfo
    const enrichedPropertyList = propertyList.map((property) => ({
      ...property,
      clusterInfo: clusterInfoMap.get(property.propertyId?.toString()) ?? null,
    }));

    // Always pull in cluster siblings not returned by pagination so the full cluster is shown
    if (relevantClusters.length > 0) {
      const siblingIds = this.findMissingSiblingIds(enrichedPropertyList, relevantClusters, returnedPropertyIdSet);

      if (siblingIds.length > 0) {
        const siblings = await this.propertyRepository.getAdminManageListByIds(
          siblingIds,
          getAdminPropertyManageListDto,
        );
        enrichedPropertyList.push(
          ...siblings.map((property) => ({
            ...property,
            clusterInfo: clusterInfoMap.get(property.propertyId?.toString()) ?? null,
          })),
        );
      }
    }

    return {
      ...result,
      data: {
        ...result.data,
        propertyList: this.groupAndSortWithClusters(enrichedPropertyList),
      },
    };
  }

  async getManageListCities(getPropertyCityDto: GetPropertyCityDto) {
    return await this.propertyRepository.getManageListCities(getPropertyCityDto);
  }

  async updatePropertySettingValue(
    updatePropertySettingValuedDto: UpdatePropertySettingValuedDto,
    user: UserDocument,
  ) {
    const _id = user?.userSubType?._id;
    const context = await this.authClient.send('getRole', {
      _id,
    });
    const userSubType = await lastValueFrom(context);
    if (userSubType?.code === UserSubTypeCode.PROPERTY_OWNER) {
      throw new UnprocessableEntityException('Read only access property_owner');
    }
    let propertyActivateMail: boolean = false;
    let propertyDeactivationRequestMail: boolean = false;
    let instantBookingMail: boolean = false;
    let val = '';

    const propertyId = await this.propertyRepository.findOne({
      propertySerialId: updatePropertySettingValuedDto?.propertySerialId,
    });

    if (propertyId && updatePropertySettingValuedDto?.propertyStatus) {
      if (updatePropertySettingValuedDto.propertyStatus === PropertyStatusType.ACTIVATED) {
        const masterSettingsValue =
          await this.propertyMasterSettingsService.getPropertyMasterSettingsList();
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === 'managedservicetype',
        )?._id;
        const propertySettingsData = await this.propertySettingsService.getPropertySettings({
          propertyId: propertyId._id,
        });
        const check = propertySettingsData.find((item) =>
          item.propertyMasterSettingsId._id.equals(propertyMasterSettingsId),
        );
        const isManagedServiceSelected = propertyId?.settings?.find(
          (setting) => setting.propertyMasterSettingsCode === 'managedservicetype',
        );

        if (!check || !isManagedServiceSelected) {
          throw new BadRequestException({
            message: 'select managed Service Type',
            data: {
              isServiceTypeSelected: false,
            },
          });
        }
        propertyActivateMail = true;
      }

      if (updatePropertySettingValuedDto?.propertyStatus === PropertyStatusType.DEACTIVATED) {
        const currentDate = new Date(Date.now());
        const formattedDate = currentDate.toISOString();

        const context = this.bookingClient.send('getBookingDates', propertyId?._id);
        const bookingDates = await lastValueFrom(context);

        const futureBookings = bookingDates.filter((booking) => {
          return new Date(booking.checkInDate) > new Date(formattedDate);
        });

        if (user?.isAdmin === true && futureBookings.length > 0) {
          throw new UnprocessableEntityException(
            'You have future bookings available, please cancel the bookings and then deactivate the property',
          );
        }
        if (futureBookings.length > 0 && user?.isAdmin === false) {
          propertyDeactivationRequestMail = true;
          delete updatePropertySettingValuedDto.propertyStatus;
        }
        if (user?.isAdmin) {
          propertyDeactivationRequestMail = true;
        }
        try {
          const hostData = await lastValueFrom(
            this.authClient.send('get-host-by-user', propertyId?.hostUserId),
          );
          await this.hostItYourselfClient.send('remove-property-from-plan', {
            propertyId: propertyId?._id,
            userId: hostData?._id,
          });
        } catch (error) {
          console.log('error in adding property plan', error);
        }
      }

      if (
        updatePropertySettingValuedDto.isInstantBooking === true ||
        updatePropertySettingValuedDto.isInstantBooking === false
      ) {
        if (updatePropertySettingValuedDto.isInstantBooking === true) {
          val = 'ON';
        } else if (updatePropertySettingValuedDto.isInstantBooking === false) {
          val = 'OFF';
        }
        instantBookingMail = true;
      }
    }

    const property = await this.propertyRepository.updatePropertySettingValue(
      propertyId?._id,
      updatePropertySettingValuedDto,
    );

    const propertyAddress = await this.propertyAddressService.getPropertyAddress({
      propertySerialId: updatePropertySettingValuedDto?.propertySerialId,
    });
    // host to send emails
    const hostUserDetail = await this.authClient.send('getUserById', property?.users[0].userId);
    const hostDetails = await lastValueFrom(hostUserDetail);

    const contextData = {
      propertytitle: property?.title,
      propertyAddress: propertyAddress?.address,
      propertyId: property?.propertySerialId,
    };
    let PropertyStatus = '';
    if (propertyActivateMail) {
      PropertyStatus = 'reactivated';
    }
    if (propertyDeactivationRequestMail) {
      PropertyStatus = 'deactivated';
    }

    if (PropertyStatus) {
      if (property.users[0].userId !== property.users[1].userId) {
        const propertyOwnerDetails = await this.authClient.send(
          'getUserById',
          property?.users[1].userId,
        );
        const propertyOwner = await lastValueFrom(propertyOwnerDetails);
        await this.sendCreateAndUpdatePropertyNotification(PropertyStatus, {
          toHostMail: propertyOwner?.email,
          hostName: propertyOwner?.firstName,
          ...contextData,
        });
      }

      await this.sendCreateAndUpdatePropertyNotification(PropertyStatus, {
        toHostMail: hostDetails?.email,
        hostName: hostDetails?.firstName,
        ...contextData,
      });
    }
    return property;
  }

  async getPropertyVerificationList(
    getPropertyVerificationListDto: GetPropertyVerificationListDto,
  ) {
    return await this.propertyRepository.getPropertyVerificationList(
      getPropertyVerificationListDto,
    );
  }

  async getPropertySearchFilter() {
    const moreFiltersValue = [];

    const propertyType = await this.propertyTypeService.getPropertyTypeId();
    const propertyUnique = await this.propertyUniqueService.getPropertyUniqueListId();

    const propertyAccomadation =
      await this.propertyAccommodationTypeService.getAccommodationTypeList();
    if (propertyAccomadation) {
      moreFiltersValue.push({
        filterName: 'Type of Place',
        key: 'typeOfPlace',
        groups: [
          {
            group: null,
            filters: propertyAccomadation.map((item) => ({ _id: item?._id, name: item.name })),
            fold: false,
          },
        ],
      });
    }

    const propertyAmenities = await this.propertyAmenitiesService.propertyAmenitiesForFilter();

    if (propertyAmenities) {
      moreFiltersValue.push({
        filterName: 'Amenities',
        key: 'amenities',
        groups: propertyAmenities.map((item: any) => ({
          group: item.name,
          filters: item.list.map((val: any) => ({ _id: val._id, name: val.name })),
        })),
      });
    }

    const propertyMasterSettings =
      await this.propertyMasterSettingsService.getMasterSettingsSearchFilter();

    if (!propertyMasterSettings || propertyMasterSettings.length === 0) {
      return null;
    }

    if (propertyMasterSettings) {
      moreFiltersValue.push({
        filterName: 'House Rules',
        key: 'houseRules',
        groups: propertyMasterSettings
          .map((item: any) => {
            const selectedOptions = item?.options?.slice(0, 3); // Select the first three options
            return {
              group: null,
              filters: selectedOptions?.map((options) => ({
                _id: options.value,
                name: options.label,
              })),
              fold: false,
            };
          })
          .flat(),
      });
    }

    const specialGetaways = [
      {
        _id: 'destinationWedding',
        name: 'Destination Wedding',
      },
      {
        _id: 'romanticGetaway',
        name: 'Romantic Getaway',
      },
      {
        _id: 'celebrations',
        name: 'Celebrations',
      },
    ];

    const discount = [
      {
        _id: 'lastMinuteDeal',
        name: 'Last Minute Deals',
      },
      {
        _id: 'weeklyDiscount',
        name: 'Weekly Bookings Discount',
      },
      {
        _id: 'monthlyDiscount',
        name: 'Monthly Bookings Discount',
      },
      {
        _id: 'moreThanMonthDiscount',
        name: 'Three Months and More',
      },
    ];

    return {
      propertyType: propertyType,
      uniqueFeatures: propertyUnique,
      specialGateways: specialGetaways,
      discount: discount,
      moreFilters: moreFiltersValue,
    };
  }

  async getPropertyDataForCM(propertyId: Types.ObjectId): Promise<any> {
    const propertyDetail = await this.propertyRepository.getPropertyDetailForCM(propertyId);
    if (propertyDetail) {
      const { files, address, settings } = propertyDetail;
      const propertyImage = files
        ?.filter(
          (item: any) =>
            item.type === PropertyFileType.PROPERTYIMAGE ||
            item.type === PropertyFileType.PROPERTYCOVER,
        )
        .sort((a: any, b: any) => a.fileOrder - b.fileOrder);

      const [propertyBlockDate, propertyManagePrice] = await Promise.all([
        this.propertyBlockDateService.checkPropertyBlockDates(propertyDetail?._id),
        this.propertyManagePriceService.getPropertyPriceForCM(propertyDetail?._id),
      ]);

      const value = {
        ...propertyDetail,
        propertySettingDetail: settings,
        propertyImage: propertyImage ? propertyImage : null,
        propertyBlockDate,
        propertyManagePrice,
      };

      return value;
    }
    throw new BadRequestException('Property Not Found');
  }

  getPropertyImagesAndVideo(propertyDetail: any) {
    const propertyImage = propertyDetail?.files
      ?.filter(
        (item: any) =>
          item.type === PropertyFileType.PROPERTYIMAGE ||
          item.type === PropertyFileType.PROPERTYCOVER,
      )
      .sort((a: any, b: any) => {
        // Define sort order: PROPERTYIMAGE first, then PROPERTYCOVER
        const order = [PropertyFileType.PROPERTYIMAGE, PropertyFileType.PROPERTYCOVER];
        return order.indexOf(a.type) - order.indexOf(b.type);
      });
    const propertyVideo = propertyDetail?.files?.filter(
      (item: any) => item.type === PropertyFileType.PROPERTYVIDEO,
    );
    return {
      propertyImage,
      propertyVideo,
    };
  }

  async getPropertySerialData(propertyId: Types.ObjectId): Promise<any> {
    const propertyDetail = await this.propertyRepository.findOneProperty(propertyId);
    if (propertyDetail) {
      const { settings, address } = propertyDetail;
      const { propertyImage: images, propertyVideo: videos } =
        this.getPropertyImagesAndVideo(propertyDetail);

      const propertySettingDetail = settings
        ? settings
        : await this.propertySettingsService.getPropertySettings({
          propertyId: propertyDetail?._id,
        });

      const propertyImage = images;

      const propertyVideo = videos?.[0];

      const mappedAccommodationType = await this.getAccommodationMapping(
        propertyDetail?.propertyAccommodationTypeId,
      );

      const context = this.authClient.send('getUserList', propertyDetail?.hostUserId);
      const hostUserList = await lastValueFrom(context);

      const value = {
        ...propertyDetail,
        propertySettingDetail,
        propertyImage: propertyImage ? propertyImage : null,
        propertyVideo: propertyVideo?.fileUrl ? propertyVideo?.fileUrl : null,
        propertyAddress: address,
        hostUserList: hostUserList[0] ? hostUserList[0] : null,
        mappedAccommodationType: mappedAccommodationType ? mappedAccommodationType : null,
      };

      return value;
    }
    throw new BadRequestException('Property Not Found');
  }

  async getPropertySerialDatas(propertyId: Types.ObjectId[]) {
    const propertyDetails = await this.propertyRepository.getPropertyById(propertyId);

    const propertiesWithData = [];

    if (propertyDetails && propertyDetails?.length > 0) {
      for (const propertyDetail of propertyDetails) {
        const { settings, address, files } = propertyDetail;
        const coverFile = files?.find(
          (item: any) => item.type === PropertyFileType.PROPERTYCOVER,
        )?.[0];

        const propertyCoverImage = coverFile
          ? coverFile
          : await this.propertyFilesService.getPropertyCoverFiles({
            propertyId: propertyDetail._id, // Assuming propertyDetail has an _id field
          });

        const settingValues = {};
        settings?.forEach((setting) => {
          settingValues[setting?.propertyMasterSettingsCode] = setting?.value;
        });

        const context = this.authClient.send('getUserList', propertyDetail.hostUserId);
        const hostUserList = await lastValueFrom(context);

        let propertyOwner = [];
        if (propertyDetail.users.length > 1) {
          const contextOwner = this.authClient.send('getUserList', propertyDetail.users[1].userId);
          propertyOwner = await lastValueFrom(contextOwner);
        }

        propertiesWithData.push({
          propertyDetail,
          propertyImage: propertyCoverImage ? propertyCoverImage : null,
          propertyAddress: address,
          hostUserList: hostUserList[0] ? hostUserList[0] : null,
          propertyOwner: propertyOwner[0] ? propertyOwner[0] : null,
          bed: settingValues['bed'] || null,
          bedRoom: settingValues['bedRoom'] || null,
          guestAllowed: settingValues['guestAllowed'] || null,
          bathRoom: settingValues['bathRoom'] || null,
        });
      }

      return propertiesWithData;
    }
    return false;
  }

  async getPropertyWithHost(payload: any): Promise<any> {
    try {
      const {
        propertyIds,
        selectedAttributes = '_id title  propertySerialId hostUserId planType',
        needHostDetails = false,
        needFullAddress = false, // New flag to fetch full address with state name
      } = payload;
      // Input validation
      if (!propertyIds || !Array.isArray(propertyIds) || propertyIds.length === 0) {
        console.log('propertyIds:', propertyIds);
        throw new BadRequestException('propertyIds must be a non-empty array');
      }

      if (propertyIds.length > 100) {
        throw new BadRequestException('Cannot fetch more than 100 properties at once');
      }

      const filterQuery = { _id: { $in: propertyIds?.map((id) => new Types.ObjectId(id)) } };
      console.log(filterQuery);
      const properties = await this.propertyRepository.find(filterQuery, selectedAttributes);
      console.log('properties:', properties);

      // Fetch full address with state name if requested
      if (needFullAddress && properties?.length > 0) {
        try {
          // Get property addresses from PropertyAddress collection
          const propertyAddresses = await Promise.all(
            properties.map(async (property: any) => {
              const address = await this.propertyAddressService.getPropertyAddress({
                propertySerialId: property.propertySerialId,
              });
              return { propertyId: property._id.toString(), address };
            })
          );

          // Collect unique state ObjectIds
          const stateIds = [...new Set(
            propertyAddresses
              .filter((pa) => pa.address?.state)
              .map((pa) => pa.address.state)
          )];

          // Fetch state names from auth service
          let stateMap = new Map<string, string>();
          if (stateIds.length > 0) {
            try {
              const stateDetails = await Promise.race([
                lastValueFrom(this.authClient.send('getAllStateCitiesList', stateIds)),
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error('Auth service timeout for states')), 5000),
                ),
              ]) as any[];

              stateDetails?.forEach((state: any) => {
                stateMap.set(state._id?.toString(), state.name);
              });
            } catch (stateError) {
              Logger.warn('Failed to fetch state names from auth service', 'PropertyService');
            }
          }

          // Enrich properties with full address including state name
          const addressMap = new Map(
            propertyAddresses.map((pa) => [pa.propertyId, pa.address])
          );

          properties?.forEach((property: any) => {
            const fullAddress = addressMap.get(property._id.toString());
            if (fullAddress) {
              property.propertyAddress = {
                address: fullAddress.address,
                city: fullAddress.city,
                state: fullAddress.state ? stateMap.get(fullAddress.state.toString()) || fullAddress.state : null,
                pincode: fullAddress.pincode,
                latitude: fullAddress.latitude,
                longitude: fullAddress.longitude,
              };
            }
          });
        } catch (addressError) {
          Logger.error('Failed to fetch property addresses', addressError, 'PropertyService');
        }
      }

      if (!needHostDetails) {
        return properties;
      }

      // Extract and filter valid host user IDs
      const propertyHostUserIds = properties
        ?.filter((p) => p?.hostUserId)
        ?.map((property) => property.hostUserId);
      console.log('propertyHostUserIds:', propertyHostUserIds);
      if (!propertyHostUserIds || propertyHostUserIds.length === 0) {
        Logger.warn('No valid hostUserIds found in properties', 'PropertyService');
        return properties;
      }

      // Make TCP call to auth service with timeout and error handling
      try {
        const hostUsersDetails$ = this.authClient.send('get-host-users-bank-details', {
          hostUserIds: propertyHostUserIds,
          selectedAttributes: '_id user bankDetails',
        });

        // Add timeout to prevent indefinite hanging
        const hostUserDetailsData = await Promise.race([
          lastValueFrom(hostUsersDetails$),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Auth service timeout')), 5000),
          ),
        ]);
        console.log('hostUserDetailsData:', hostUserDetailsData);

        // Build lookup map with correct Map type
        const hostUserMap = new Map<string, any>();

        if (Array.isArray(hostUserDetailsData)) {
          hostUserDetailsData.forEach((hostUser: any) => {
            if (hostUser?.user) {
              hostUserMap.set(hostUser.user._id.toString(), hostUser);
            }
          });
        }

        // Enrich properties with host details
        properties?.forEach((property: any) => {
          if (property?.hostUserId) {
            property.hostDetails = hostUserMap.get(property.hostUserId.toString());
          }
        });
      } catch (error) {
        console.log(error);
        Logger.error('Failed to fetch host details from auth service', error, 'PropertyService');
        // Return properties without host details instead of failing completely
        Logger.warn(
          'Returning properties without host details due to auth service error',
          'PropertyService',
        );
      }
      console.log('in a PROPERTY SERVICE::: properties:', properties);
      return properties;
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      Logger.error('Error in getPropertyWithHost', error, 'PropertyService');
      throw new BadRequestException('Failed to fetch properties with host details');
    }
  }

  async getPropertySerialDatasOrSearch(
    propertyId?: Types.ObjectId[],
    search?: string,
    page?: number,
    pageSize?: number,
  ) {
    const propertyDetails = await this.propertyRepository.getPropertyByIdsOrSearch(
      propertyId,
      search,
      page,
      pageSize,
    );

    const propertiesWithData = [];

    if (propertyDetails && propertyDetails.data.length > 0) {
      for (const propertyDetail of propertyDetails.data) {
        const { files, address } = propertyDetail;
        const propertyCoverImage = files?.find(
          (item: any) => item.fileType === PropertyFileType.PROPERTYCOVER,
        )?.[0];

        propertiesWithData.push({
          propertyDetail,
          propertyImage: propertyCoverImage ? propertyCoverImage : null,
          propertyAddress: address,
        });
      }

      return {
        propertiesWithData,
        page: propertyDetails.page,
        pageSize: propertyDetails.pageSize,
        totalCount: propertyDetails.totalCount,
      };
    }
    return false;
  }

  async getPropertySerialIds(propertyId: Types.ObjectId[]) {
    const propertyDetails = await this.propertyRepository.getPropertyById(propertyId);

    const propertiesWithData = [];

    if (propertyDetails && propertyDetails.length > 0) {
      for (const propertyDetail of propertyDetails) {
        const { files, address, settings } = propertyDetail;
        const propertyCoverImage = files?.find(
          (item: any) => item.type === PropertyFileType.PROPERTYCOVER,
        )?.[0];

        const settingValues = {};
        settings?.forEach((setting) => {
          settingValues[setting?.propertyMasterSettingsCode] = setting?.value;
        });
        const context = this.authClient.send('getUserList', propertyDetail.hostUserId);
        const hostUserList = await lastValueFrom(context);

        let propertyOwner = [];
        if (propertyDetail?.users?.length > 1) {
          const contextOwner = this.authClient.send('getUserList', propertyDetail.users[1].userId);
          propertyOwner = await lastValueFrom(contextOwner);
        }

        propertiesWithData.push({
          propertyDetail,
          propertyImage: propertyCoverImage ? propertyCoverImage : null,
          propertyAddress: address,
          hostUserList: hostUserList[0] ? hostUserList[0] : null,
          propertyOwner: propertyOwner[0] ? propertyOwner[0] : null,
          bed: settingValues['bed'] || null,
          bedRoom: settingValues['bedRoom'] || null,
          guestAllowed: settingValues['guestAllowed'] || null,
          bathRoom: settingValues['bathRoom'] || null,
        });
      }

      return propertiesWithData;
    }
    return false;
  }

  async getHostProperty(propertyId: Types.ObjectId[]) {
    console.log('propertyId', propertyId);
    // Fetch the property details
    let propertyDetails;
    try {
      propertyDetails = await this.propertyRepository.getHostProperty(propertyId);
    } catch (error) {
      console.log('error', error);
    }
    console.log('propertyDetails');

    const propertiesWithData = [];

    if (propertyDetails && propertyDetails.length > 0) {
      for (const propertyDetail of propertyDetails) {
        const { files } = propertyDetail;
        // console if gile have property cover image
        // Fetch the property cover image
        const propertyCover = propertyDetail.files?.find(
          (item) => item.type === PropertyFileType.PROPERTYCOVER,
        );
        const propertyImage = propertyCover ? propertyCover : null;

        // Prepare userIds array and push the hostUserId
        const userIds = [propertyDetail.hostUserId];
        // If users array has more than one user, push the second user's userId
        if (propertyDetail?.users?.length > 1) {
          userIds.push(propertyDetail.users[1].userId);
        }
        let ratingDetails;
        try {
          ratingDetails = (await this.addPropertyRatingsDetails(
            propertyDetail?._id?.toString(),
          )) as PropertyRatingView[];
        } catch (error) {
          console.log('error', error);
        }

        // Fetch the host and owner information
        let hostUserList;
        try {
          const context = this.authClient.send('getHostAndOwner', userIds);
          hostUserList = await lastValueFrom(context);
        } catch (error) {
          console.log('error', error);
        }

        let propertyOwner = null;
        let hostUser = null;

        if (hostUserList && hostUserList?.length > 0) {
          if (userIds?.length > 1 && userIds[0] === userIds[1]) {
            hostUser = hostUserList[0] || null;
            propertyOwner = hostUser;
          } else {
            hostUser = hostUserList[0] || null;
            propertyOwner = hostUserList[1] || null;
          }

          // Push the processed property data into propertiesWithData
          propertiesWithData.push({
            title: propertyDetail?.title,
            propertySerialId: propertyDetail?.propertySerialId,
            propertyId: propertyDetail?._id,
            propertyImage: propertyImage ? propertyImage : null,
            hostUserList: hostUser ? hostUser : null,
            propertyOwner: propertyOwner ? propertyOwner : hostUser,
            ratingDetails,
          });
        }
      }

      return propertiesWithData;
    }

    return []; // Return an empty array if no propertyDetails exist
  }

  async getPropertyListAdmin(getPropertyAdminListDto: GetPropertyAdminListDto, user: UserDocument) {
    const result = await this.propertyRepository.getPropertyHostList(getPropertyAdminListDto, user);

    const clusters = await this.propertyClusterService.getClusterListForUser(user);

    const clusterInfoMap = this.buildClusterInfoMap(clusters);

    const enrichedData = (result.data ?? []).map((property) => ({
      ...property,
      clusterInfo: clusterInfoMap.get(property.propertyId?.toString()) ?? null,
    }));

    // Pull in cluster siblings not returned by pagination so the full cluster is shown
    if (clusters.length > 0) {
      const returnedPropertyIds = new Set<string>(enrichedData.map((p) => p.propertyId?.toString()));
      const siblingIds = this.findMissingSiblingIds(enrichedData, clusters, returnedPropertyIds);

      if (siblingIds.length > 0) {
        const siblings = await this.propertyRepository.getManageListByIds(siblingIds);
        enrichedData.push(
          ...siblings.map((p) => ({
            ...p,
            propertyTitle: p.title,
            clusterInfo: clusterInfoMap.get(p.propertyId?.toString()) ?? null,
          })),
        );
      }
    }

    return { ...result, data: this.groupAndSortWithClusters(enrichedData) };
  }

  async getFeaturedList(GetFeaturedListDto: GetFeaturedListDto) {
    return await this.propertyRepository.getFeaturedList(GetFeaturedListDto);
  }

  async addRating(propertyId: string, dto: CreateTripRating, user: UserDocument) {
    // Ensure propertyId is always treated as a string
    const safePropertyId = String(propertyId);
    return await this.tripRatingService.createRating(safePropertyId, user, dto);
  }

  async updateRating(
    { ratingId, propertyId }: { propertyId: string; ratingId: string },
    dto: UpdateTripRating,
    user: UserDocument,
  ) {
    return await this.tripRatingService.updateRating(propertyId, ratingId, user, dto);
  }

  async deleteRating(
    { ratingId, propertyId }: { propertyId: string; ratingId: string },
    user: UserDocument,
  ) {
    return await this.tripRatingService.softDeleteRating(propertyId, ratingId, user);
  }

  async getBookingPropertyId(propertySerialId: string) {
    return await this.propertyRepository.getPropertyId({
      propertySerialId: Number(propertySerialId),
    });
  }

  async getAllProperties(): Promise<any> {
    return await this.propertyRepository.find(
      { status: true, propertyStatus: 'activated' },
      { propertySerialId: true, updatedAt: true },
    );
  }

  async getPropertyUserId(userId: Types.ObjectId, role: Array<any>) {
    return await this.propertyRepository.getPropertyUserId(userId, role);
  }

  async getPropertyUser(userId: Types.ObjectId, title?: string) {
    return await this.propertyRepository.getPropertyUser(userId, title);
  }

  async getPropertyUserForPayment(userId: Types.ObjectId) {
    const propertyList = await this.propertyRepository.getPropertyUserForPayment(userId);

    if (!propertyList || propertyList.length === 0) {
      return { totalCount: 0 };
    }
    return { totalCount: propertyList.length }


    // Extract property _ids (ObjectId strings) for Channex lookup

  }

  async sendRoleNotifications(activity: string, context: Object) {
    const contextNotification = this.notificationService.send('triggerActivity', {
      activity: activity,
      context: context,
    });
    await lastValueFrom(contextNotification);
  }
  async updatePropertyOwnerId(
    propertyId: Types.ObjectId,
    updatePropertyOwnerIdDto: UpdatePropertyOwnerIdDto,
  ) {
    // Fetch the property details before update
    const previousProperty = await this.propertyRepository.findOneProperty(propertyId);
     
    // Update the property owner ID
    const updateProperty = await this.propertyRepository.updatePropertyOwnerId(
      propertyId,
      updatePropertyOwnerIdDto,
    );
    // Fetch the property address
    // const propertyAddress = await this.propertyAddressService.getPropertyAddress({
    //   propertySerialId: updateProperty?.propertySerialId,
    // });
    // Notify the new host if the host role exists
   

    const oldHHost = previousProperty.users.filter((user) => user.role === 'HHHost');
    const newHHHost = updateProperty.users.filter((user) => user.role === 'HHHost');
    if (oldHHost[0].userId !== newHHHost[0].userId) {
      const contextHost = this.authClient.send('getUserById', newHHHost[0].userId);
      const hostDetails = await lastValueFrom(contextHost);
      if(hostDetails?.email === 'bookings@homeyhuts.com' || hostDetails?._id === '68d512feb67f11081baf0c34'){
       const  planType = "HH_MANAGED"
        await this.propertyRepository.findOneAndUpdate({
          _id: propertyId,
        }, {
          planType: planType,
        });
      }
      await this.sendRoleNotifications('ADMIN_CHANGE_PROPERTY_HOST', {
        toHostMail: hostDetails.email,
        hostName: hostDetails.firstName,
        propertyName: updateProperty?.title,
        propertyId: updateProperty?.propertySerialId,
        propertyUrl: `${this.configService.get(
          'PROPERTY_PAGE',
        )}${updateProperty?.propertySerialId}`,
      });
    }
   

    // Identify the new owner and old owner
    const newOwner = updateProperty.users.find((user) => user.role === 'property_owner');
    const oldOwner = previousProperty.users.find((user) => user.role === 'property_owner');

    // Fetch details for new owner, old owner, and existing host
    const [newOwnerDetails, oldOwnerDetails] = await Promise.all([
      newOwner ? lastValueFrom(this.authClient.send('getUserById', newOwner.userId)) : null,
      oldOwner ? lastValueFrom(this.authClient.send('getUserById', oldOwner.userId)) : null,
    ]);

    // Notify the new owner
    if (newOwnerDetails.email !== oldOwnerDetails?.email) {
      const existingHostDetails = await this.authClient.send('getUserById', newHHHost[0].userId);
      const exitsHost = await lastValueFrom(existingHostDetails);
      const contextData = {
        subject: `Welcome! You Are Now the Owner of ${updateProperty?.title}`,
        toPropertyOwnerMail: newOwnerDetails.email,
        toMail: oldOwnerDetails?.email,
        propertyOwnerName: newOwnerDetails.firstName,
        hostName: exitsHost?.firstName,
        oldPropertyOwnerName: oldOwnerDetails?.firstName,
        newOwnerName: newOwnerDetails.firstName,
        propertyId: updateProperty?.propertySerialId,
        newOwnerEmail: newOwnerDetails.email,
        propertyName: updateProperty?.title,
        propertyUrl: `${this.configService.get(
          'PROPERTY_PAGE',
        )}${updateProperty?.propertySerialId}`,
        propertyAddress: previousProperty?.address,
        toHostMail: exitsHost?.email,
      };
      await this.sendRoleNotifications('ADMIN_CHANGE_PROPERTY_OWNER', contextData);
      // send Mail to old owner
    }

    return updateProperty;
  }


  async getPublishedProperty(): Promise<any> {
    return await this.propertyRepository.find({ propertyStatus: PropertyStatusType.ACTIVATED });
  }

  async getPropertyDetail(propertyId: Types.ObjectId) {
    return await this.propertyRepository.findOne({ _id: propertyId });
  }

  async getPropertyPriceCalc(
    propertyId: Types.ObjectId,
    getPropertyBookingDto: GetPropertyBookingDto,
  ) {
    const propertyDetail = await this.propertyRepository.findOne({ _id: propertyId });

    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) };

    if (propertyDetail) {
      const propertySettingDetail: any = await this.propertySettingsService.getPropertySettings({
        propertyId: propertyDetail?._id,
      });

      const pipeline: PipelineStage[] = [];

      pipeline.push({ $match: { _id: propertyDetail?._id } });

      pipeline.push({
        $addFields: {
          propertyDetails: propertyDetail,
        },
      });

      pipeline.push({
        $project: {
          propertyDetails: 1,
          _id: 0,
        },
      });
      const guest =
        Number(getPropertyBookingDto?.adults || 0) + Number(getPropertyBookingDto?.children || 0);

      pipeline.push({
        $addFields: {
          // cleaningFee: propertySettingDetail.find(
          //   (f) => f?.propertyMasterSettingsId?.code === 'cleaningFees',
          // ),
          isFirstBookingDiscount: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'isOfferFirstBooking',
          ),
          threeOrMoreDiscount: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'moreThanMonthDiscount',
          ),
          monthlyDiscount: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'monthlyDiscount',
          ),
          weeklyDiscount: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'weeklyDiscount',
          ),
          instantDiscount: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'instantDiscount',
          )?.value,
          // additionalTax: propertySettingDetail.find(
          //   (f) => f?.propertyMasterSettingsId?.code === 'additionalTax',
          // ),
          managedServiceType: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'managedservicetype',
          ),
          feesAndTax,
          guest,
          guestAllowed: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'guestAllowed',
          ),
          extraGuestFee: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'extraGuestFee',
          ),
        },
      });

      pipeline.push({ $limit: 10 });

      if (getPropertyBookingDto?.b2bPrice && getPropertyBookingDto?.promo) {
        const promoContextData = this.bookingClient.send(
          'getPromoCode',
          getPropertyBookingDto?.promo,
        );
        const promoData = await lastValueFrom(promoContextData);
        pipeline.push(
          ...addPricePipeline(
            {
              checkIn: getPropertyBookingDto?.checkIn,
              checkOut: getPropertyBookingDto?.checkOut,
              b2bPrice: Number(getPropertyBookingDto?.b2bPrice),
              promoDisPercent: promoData?.discounts,
            },
            'info',
          ),
        );
      } else if (getPropertyBookingDto?.promo) {
        const promoContextData = this.bookingClient.send(
          'getPromoCode',
          getPropertyBookingDto?.promo,
        );
        const promoData = await lastValueFrom(promoContextData);
        pipeline.push(
          ...addPricePipeline(
            {
              checkIn: getPropertyBookingDto?.checkIn,
              checkOut: getPropertyBookingDto?.checkOut,
              promoDisPercent: promoData?.discounts,
            },
            'info',
          ),
        );
      } else if (getPropertyBookingDto?.b2bPrice) {
        pipeline.push(
          ...addPricePipeline(
            {
              checkIn: getPropertyBookingDto?.checkIn,
              checkOut: getPropertyBookingDto?.checkOut,
              b2bPrice: Number(getPropertyBookingDto?.b2bPrice),
            },
            'info',
          ),
        );
      } else {
        pipeline.push(
          ...addPricePipeline(
            {
              checkIn: getPropertyBookingDto?.checkIn,
              checkOut: getPropertyBookingDto?.checkOut,
            },
            'info',
          ),
        );
      }

      const priceData = await this.propertyRepository.aggregate(pipeline);

      const value = {
        ...propertyDetail,
        managedServiceType: priceData[0].managedServiceType,
        priceData: priceData[0].priceDetails,
        hotPrice: priceData[0].hotPrice,
      };

      return value;
    }
    throw new BadRequestException('No Property');
  }

  async bookingPropertyDetail(bookingPropertyDetailDto: BookingPropertyDetailDto) {
    const propertyBlockDate = await this.propertyBlockDateService.checkBlockDate({
      startDate: bookingPropertyDetailDto?.startDate,
      endDate: bookingPropertyDetailDto?.endDate,
      propertyId: bookingPropertyDetailDto?.propertyId,
    });

    const propertyCancellationPolicy = await this.getCancellationPolicyInfo({
      checkIn: new Date(bookingPropertyDetailDto?.startDate),
      checkOut: new Date(bookingPropertyDetailDto?.endDate),
      propertyId: bookingPropertyDetailDto?.propertyId,
    });

    // Get property to retrieve propertySerialId
    const property = await this.propertyRepository.findOneProperty(
      bookingPropertyDetailDto?.propertyId,
    );
    if (!property) {
      throw new BadRequestException('Property not found');
    }

    // Get fees and tax data (same as getPropertyBooking)
    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) };

    // Calculate guest count (same as getPropertyBooking)
    const guest =
      Number(bookingPropertyDetailDto?.guestDetails?.adult || 0) +
      Number(bookingPropertyDetailDto?.guestDetails?.children || 0);

    // Get promo discount if promo code is provided (same as getPropertyBooking)
    let promoDisPercent: number | undefined;
    if (bookingPropertyDetailDto?.promo) {
      const promoContextData = this.bookingClient.send(
        'getPromoCode',
        bookingPropertyDetailDto?.promo,
      );
      const promoData = await lastValueFrom(promoContextData);
      promoDisPercent = promoData?.discounts;
    }

    // Get B2B price value (same as getPropertyBooking)
    let b2bPriceValue = null;
    if (bookingPropertyDetailDto?.b2bPrice) {
      b2bPriceValue = Number(bookingPropertyDetailDto.b2bPrice);
    }

    // Get property settings to retrieve managedServiceType (same as getPropertyPriceCalc)
    const propertySettingDetail: any = await this.propertySettingsService.getPropertySettings({
      propertyId: property._id,
    });

    const managedServiceType = propertySettingDetail.find(
      (f) => f?.propertyMasterSettingsId?.code === 'managedservicetype',
    );

    // Use the same price calculation as getPropertyBooking
    const propertyDetail = await this.propertyRepository.getPropertyBookingBySerialId(
      { propertySerialId: property.propertySerialId },
      undefined, // user is optional
      {
        checkIn: String(bookingPropertyDetailDto.startDate),
        checkOut: String(bookingPropertyDetailDto.endDate),
        promoDisPercent,
        b2bPrice: b2bPriceValue ?? undefined,
        guest,
        feesAndTax,
      },
    );

    if (propertyDetail) {
      const { propertyDetails, priceDetails, hotPrice, ...restPropertyDetail } = propertyDetail;

      // Return in the same format as getPropertyPriceCalc for backward compatibility
      // Spread the property document and add price-related fields, exactly like getPropertyPriceCalc
      const formattedPropertyDetail = {
        ...propertyDetails,
        managedServiceType: managedServiceType,
        priceData: priceDetails,
        hotPrice: hotPrice,
      };

      return {
        propertyBlockDate,
        propertyCancellationPolicy,
        propertyDetail: formattedPropertyDetail,
      };
    }

    throw new BadRequestException('No Property');
  }
  async getHostAndOwnerDetail(getPropertySerialIdDto: GetPropertySerialIdDto) {
    const propertyDetails =
      await this.propertyRepository.getPropertyBySerialId(getPropertySerialIdDto);
    const hostUserDetail = await this.authClient.send(
      'getUserById',
      propertyDetails?.users[0].userId,
    );
    const hostUser = await lastValueFrom(hostUserDetail);
    let propertyOwnerUser;
    if (propertyDetails?.users.length > 1) {
      const propertyOwnerUserDetail = await this.authClient.send(
        'getUserById',
        propertyDetails?.users[1].userId,
      );
      propertyOwnerUser = await lastValueFrom(propertyOwnerUserDetail);
    }
    return {
      hostUser: {
        name: hostUser?.firstName + ' ' + hostUser?.lastName,
        email: hostUser?.email,
        phone: hostUser?.phone,
        countryCode: hostUser?.countryCode,
      },
      propertyOwnerUser: propertyOwnerUser
        ? {
          name: `${propertyOwnerUser.firstName} ${propertyOwnerUser.lastName}`,
          email: propertyOwnerUser.email,
          phone: propertyOwnerUser.phone,
          countryCode: hostUser?.countryCode,
        }
        : 'No details',
    };
  }

  ///TODO: Check if the propertyId is valid
  async getCancellationPolicyInfo(getCancellationPolicyDto: GetCancellationPolicyDto) {
    let { checkIn, checkOut, propertySerialId, propertyId } = getCancellationPolicyDto;

    if (!propertyId && !propertySerialId) {
      throw new BadRequestException('propertyId or propertySerialId is must');
    }

    const cancellationMasterInfo: any =
      await this.propertyMasterSettingsService.getMasterSettingsByOptions({
        isCancellationPolicy: true,
      });

    if (cancellationMasterInfo?.length === 0) {
      throw new BadRequestException('No policies available.');
    }

    const noOfNights = convertDateIntoDays(checkIn, checkOut);

    const applicablePolicy = cancellationMasterInfo.find(
      (policy) =>
        (noOfNights >= policy?.range?.[0] && noOfNights <= policy?.range?.[1]) ||
        (policy?.range?.[0] === policy?.range?.[1] && noOfNights >= policy?.range?.[1]),
    );

    if (!applicablePolicy) {
      throw new BadRequestException('No applicable policy found for the given number of nights.');
    }

    if (!propertyId && propertySerialId) {
      const propertyInfo = await this.getPropertyId({
        propertySerialId: propertySerialId,
      });

      propertyId = propertyInfo?._id;
    }

    const propertySettingsInfo: any = await this.propertySettingsService.getPropertySettings({
      propertyId,
    });

    if (!propertySettingsInfo?.length) {
      throw new BadRequestException('property policy not found');
    }

    let selectedPolicy = null;
    propertySettingsInfo?.forEach((propertySettings) => {
      if (propertySettings?.propertyMasterSettingsId?.code === applicablePolicy?.code) {
        selectedPolicy = propertySettings?.propertyMasterSettingsId?.policyType?.find(
          (settings) => settings?.code === propertySettings?.value,
        );
      }
    });

    if (!selectedPolicy) {
      throw new NotFoundException('Cancellation policy not found');
    }

    return selectedPolicy;
  }

  async getPropertyInfoForChatbot(
    getPropertySerialIdDto: GetPropertySerialIdDto,
    propertyInfoForChatbotDto: PropertyInfoForChatbotDto,
  ) {
    const propertyDetail = await this.propertyRepository.getPropertyBySerialId({
      propertySerialId: getPropertySerialIdDto?.propertySerialId,
    });

    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) };

    if (propertyDetail) {
      const propertySettingDetail: any = await this.propertySettingsService.getPropertySettings({
        propertyId: propertyDetail?._id,
      });

      const propertyImages = await this.propertyFilesService.getPropertyFiles({
        propertySerialId: getPropertySerialIdDto?.propertySerialId,
      });

      const propertyAddress = await this.propertyAddressService.getPropertyAddress({
        propertySerialId: getPropertySerialIdDto?.propertySerialId,
      });

      const hostUserList = await lastValueFrom(
        this.authClient.send('getUserList', propertyDetail?.hostUserId),
      );

      const countryStateInfo = await lastValueFrom(
        this.authClient.send('getCountryState', propertyAddress?.state),
      );

      const pipeline: PipelineStage[] = [];

      const guest =
        Number(propertyInfoForChatbotDto?.adults || 0) +
        Number(propertyInfoForChatbotDto?.children || 0);

      pipeline.push({
        $match: { _id: propertyDetail?._id },
      });

      pipeline.push({
        $addFields: {
          propertyDetails: propertyDetail,
        },
      });

      pipeline.push({
        $project: {
          propertyDetails: 1,
          _id: 0,
        },
      });

      pipeline.push({
        $addFields: {
          guest,
          bed: propertySettingDetail.find((f) => f?.propertyMasterSettingsId?.code === 'bed'),
          bedRoom: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'bedRoom',
          ),
          bathRoom: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'bathRoom',
          )?.value,
          guestAllowed: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'guestAllowed',
          ),
          feesAndTax,
          // cleaningFee: propertySettingDetail.find(
          //   (f) => f?.propertyMasterSettingsId?.code === 'cleaningFees',
          // ),
          isFirstBookingDiscount: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'isOfferFirstBooking',
          ),
          threeOrMoreDiscount: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'moreThanMonthDiscount',
          ),
          monthlyDiscount: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'monthlyDiscount',
          ),
          weeklyDiscount: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'weeklyDiscount',
          ),
          instantDiscount: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'instantDiscount',
          )?.value,
          extraGuestFee: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'extraGuestFee',
          ),
          standardCancellationPolicy: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'standardCancellationPolicy',
          ),
          longTermCancellationPolicy: propertySettingDetail.find(
            (f) => f?.propertyMasterSettingsId?.code === 'longTermCancellationPolicy',
          ),
        },
      });

      pipeline.push({ $limit: 10 });

      pipeline.push(
        ...addPricePipeline(
          {
            checkIn: propertyInfoForChatbotDto?.checkIn,
            checkOut: propertyInfoForChatbotDto?.checkOut,
          },
          'info',
        ),
      );

      const priceData = await this.propertyRepository.aggregate(pipeline);

      const value = {
        _id: propertyDetail._id,
        propertySerialId: propertyDetail.propertySerialId,
        title: propertyDetail.title,
        neighbourhood: propertyDetail.neighbourhood,
        description: propertyDetail.description,
        defaultPrice: propertyDetail.defaultPrice,
        checkIn: propertyDetail.checkIn,
        checkOut: propertyDetail.checkOut,
        checkInInstruction: propertyDetail.checkInInstruction,
        propertyOwnerEmail: propertyDetail.propertyOwnerEmail,
        propertyOwnerName: propertyDetail.propertyOwnerName,
        minimumGuestAge: propertyDetail.minimumGuestAge,
        manageServiceType: propertyDetail.manageServiceType,
        createdAt: propertyDetail.createdAt,
        propertyType: propertyDetail.propertyTypeId,
        propertyAccommodationType: propertyDetail.propertyAccommodationTypeId,
        propertyAmenities: propertyDetail.propertyAmenitiesId,
        propertyUnique: propertyDetail.propertyUniqueId,
        priceData: priceData[0].priceDetails,
        bed: priceData[0].bed.value,
        bedRoom: priceData[0].bedRoom.value,
        bathRoom: priceData[0].bathRoom,
        guestAllowed: priceData[0].guestAllowed.value,
        hotPrice: priceData[0].hotPrice,
        shortTermCancellationPolicy: priceData[0].standardCancellationPolicy.value,
        longTermCancellationPolicy: priceData[0].longTermCancellationPolicy.value,
        propertyFiles: propertyImages,
        propertyHostDetails: hostUserList[0] ? hostUserList[0] : null,
        propertyAddress: {
          ...propertyAddress.toObject(),
          stateName: countryStateInfo?.stateName,
          countryName: countryStateInfo?.countryName,
        },
      };

      return value;
    }
    throw new BadRequestException('No Property');
  }

  async getUniuqueList() {
    return await this.propertyRepository.getPropertyUniqueDetailAndType();
  }

  async getPropertyFilterHomePage() {
    const result = await this.propertyRepository.getExperienceAndUniqueFeaturesforMobile();
    return result;
  }

  async getPropertyFilterHomePageWeb() {
    return this.propertyRepository.getExperienceAndUniqueFeatures();
  }

  async getExperienceList() {
    return this.propertyRepository.getExperience();
  }

  async getPropertyTypeFilterForChatBot() {
    const propertyType = await this.propertyTypeService.getPropertyTypeId();

    const propertyAmenities = await this.propertyAmenitiesService.propertyAmenitiesForFilter();
    const propertyUnique = await this.propertyUniqueService.getPropertyUniqueListId();
    const response = [
      {
        filterName: 'PropertyType',
        key: 'propertyType',
        description:
          "This filter is used to specify the types of properties the user is interested in. When a user queries for specific or multiple property types, you should provide the corresponding '_id' values from the 'filters' array.",
        context:
          "Use this filter when the user inquires about specific property types (e.g., 'apartment', 'villa'). Return the property type IDs as an array.",
        // example: `{propertyType: [${propertyType[0]._id}, ${propertyType[1]._id}]}`,
        filters: propertyType.map((type) => ({
          _id: type._id,
          name: type.name,
        })),
      },
      {
        filterName: 'Property Unique Features',
        key: 'propertyUnique',
        description:
          "Highlights distinctive features of properties. Allows users to search for properties with specific unique characteristics, such as 'Mountain View' or 'Lake Front'.",
        context:
          "Use this filter when the user specifies a unique feature they want (e.g., 'Mountain View'). Return the corresponding property unique feature IDs as an array.",
        // example: `{propertyUnique: [${propertyUnique[0]._id}, '${propertyUnique[1]._id}']}`,
        filters: propertyUnique.map((type) => ({
          _id: type._id,
          name: type.name,
        })),
      },
      {
        filterName: 'Property Amenities',
        key: 'amenities',
        description:
          "This filter is used to specify property amenities. The user can request specific amenities or groups of amenities. If a user requests a particular amenity, return the corresponding amenity ID(s). If they request a group (e.g., 'Essential amenities'), return all amenity IDs within that group.",
        context:
          "Use this filter when the user specifies particular amenities or categories of amenities. For groups like 'Essential amenities', return all IDs from that group.",
        // example: `{amenities: [${propertyAmenities[0]._id}, ${propertyAmenities[0]._id}]}`,
        groups: propertyAmenities.map((type) => ({
          groupName: type.name,
          filters: type.list.map((amenity) => ({
            _id: amenity._id,
            name: amenity.name,
          })),
        })),
      },
      {
        filterName: 'Beds',
        key: 'beds',
        description:
          'Specifies the number of beds in a property. The user provides a numeric value representing the desired number of beds.',
        context:
          'Use this filter when the user specifies a number of beds. Return the exact number of beds as provided by the user',
        // "example": "{beds: 2}"
      },
      {
        filterName: 'Bedrooms',
        key: 'bedrooms',
        description:
          'Specifies the number of bedrooms in a property. The user provides a numeric value representing the desired number of bedrooms..',
        context:
          'Use this filter when the user specifies a number of bedrooms. Return the exact number of bedrooms as provided by the user.',
        // "example": "{bedrooms: 3}"
      },
      {
        filterName: 'Bathrooms',
        key: 'bathrooms',
        description:
          'Specifies the number of bathrooms in a property. The user provides a numeric value representing the desired number of bathrooms.',
        context:
          'Use this filter when the user specifies a number of bathrooms. Return the exact number of bathrooms as provided by the user.',
        // "example": "{bathrooms: 2}"
      },
    ];
    return response;
  }

  async updatePropertyLike(propertyId: Types.ObjectId, user: UserDocument) {
    const propertyDetails = await this.propertyRepository.updatePropertyLike(propertyId, user._id);
    await this.propertyLikeService.addLikeProperty(
      user._id,
      propertyDetails?.userLikes[0].status,
      propertyId,
    );
    return propertyDetails;
  }

  async getPropertyById(propertyId: Types.ObjectId, select?: string) {
    return await this.propertyRepository.findOne({ _id: propertyId }, select);
  }

  async addShareCount(propertyId: Types.ObjectId, userId?: Types.ObjectId, meta_data?: any) {
    const propertyDetails = await this.propertyRepository.findOneAndUpdate(
      { _id: propertyId },
      { $inc: { shareCount: 1 } },
    );
    let propertyShare = {
      propertyShardId: propertyDetails?._id,
      meta_data: {},
    };
    const getPropertyViewCount = await this.propertyShareCountService.getShareViewCount(
      propertyId,
      meta_data,
    );
    propertyShare = {
      propertyShardId: getPropertyViewCount?._id,
      meta_data: getPropertyViewCount?.meta_data,
    };
    if (!getPropertyViewCount) {
      const propertyShareViewCount = await this.propertyShareCountService.createShareViewCount(
        propertyId,
        userId,
        meta_data,
      );
      const createPropertyViewCountDto = {
        propertyId: propertyId,
      };
      await this.propertyViewCountService.createPropertyViewCount(createPropertyViewCountDto);
      propertyShare = {
        propertyShardId: propertyShareViewCount?._id,
        meta_data: propertyShareViewCount?.meta_data,
      };
    }
    return {
      propertyShareId: propertyShare?.propertyShardId,
      propertyId: propertyDetails?._id,
      shareCount: propertyDetails?.shareCount,
      propertySerialId: propertyDetails?.propertySerialId,
      title: propertyDetails?.title,
    };
  }

  async updatePropertyShareCountView(propertyShareId: Types.ObjectId) {
    const propertyShareCount =
      await this.propertyShareCountService.updateViewCount(propertyShareId);
    return {
      propertyId: propertyShareCount?.propertyId,
      meta_data: propertyShareCount?.meta_data,
    };
  }
  //TODO: Add pagination
  async getSalesListPropertyInfo(propertyId: Types.ObjectId[], planType?: string) {
    const propertyDetails = await this.propertyRepository.getPropertyDetails(propertyId, planType);
    const propertiesWithData = [];

    if (propertyDetails && propertyDetails?.length > 0) {
      for (const propertyDetail of propertyDetails) {
        const { settings } = propertyDetail;
        const context = this.authClient.send('getHostAndOwner', propertyDetail.users[0].userId);
        const hostUserList = await lastValueFrom(context);

        let propertyOwner = [];
        if (propertyDetail.users?.length > 1) {
          const contextOwner = this.authClient.send(
            'getHostAndOwner',
            propertyDetail.users[1].userId,
          );
          propertyOwner = await lastValueFrom(contextOwner);
        }

        const propertyAddress = await this.propertyAddressService.getPropertyAddress({
          propertySerialId: propertyDetail.propertySerialId,
        });

        let stateName;
        try {
          const data = await lastValueFrom(
            this.authClient.send('getCountryState', propertyAddress?.state),
          );
          stateName = data?.stateName;
        } catch (error) {
          console.log('error', error);
        }
        const propertyCover = propertyDetail.files?.find(
          (item) => item.type === PropertyFileType.PROPERTYCOVER,
        );
        const propertyImage = propertyCover ? propertyCover : null;

        // const masterSettingsValue =
        //   await this.propertyMasterSettingsService.getPropertyMasterSettingsList();

        // const propertyMasterSettingsId = settings.find(
        //   (master) => master.code === 'managedservicetype',
        // )?._id;

        // const propertySettingsInfo =
        //   await this.propertySettingsService.getSettingUsingMasterSettingId(
        //     propertyDetail?._id,
        //     propertyMasterSettingsId,
        //   );

        propertiesWithData.push({
          title: propertyDetail.title,
          _id: propertyDetail._id,
          propertySerialId: propertyDetail.propertySerialId,
          status: propertyDetail.status,
          users: propertyDetail.users,
          planType: propertyDetail.planType,
          managedServiceType: settings.find(
            (item) => item.propertyMasterSettingsCode === 'managedservicetype',
          )?.value,
          hostUserDetail: hostUserList[0] ? hostUserList[0] : null,
          state: stateName,
          propertyImage: propertyImage ? propertyImage : null,
          city: propertyAddress?.city,
          propertyOwnerDetail: propertyOwner[0] ? propertyOwner[0] : null,
        });
      }
      return propertiesWithData;
    }
    return false;
  }

  async getSalesListPropertyInfoByPlanType(planType: string) {
    // Query all properties with the specified planType (pass empty array to get all)
    const propertyDetails = await this.propertyRepository.getPropertyDetails([], planType);
    const propertiesWithData = [];

    if (propertyDetails && propertyDetails?.length > 0) {
      for (const propertyDetail of propertyDetails) {
        propertiesWithData.push({
          _id: propertyDetail._id,
        });
      }
      return propertiesWithData;
    }
    return false;
  }

  async getNonFeaturedList(GetNonFeaturedListDto: GetNonFeaturedListDto) {
    return await this.propertyRepository.getNonFeaturedList(GetNonFeaturedListDto);
  }

  //TODO: use main propertySchema attributes
  async copyExistingProperty(user: UserDocument, propertySerialId: number, title?: string) {
    try {
      const propertyAddress = await this.propertyAddressService.getPropertyAddress({
        propertySerialId: propertySerialId,
      });
      if (!propertyAddress) {
        throw new UnprocessableEntityException('Property Must have Address to Clone');
      }
      const newProperty = await this.PropertyCopyService.copyExitingProperty(
        user,
        propertySerialId,
        title,
      );

      const createPropertySettingDto = {
        propertySerialId: newProperty.propertySerialId,
        propertyId: newProperty._id,
        copyPropertyId: propertySerialId,
      };
      await this.propertySettingsService.createPropertySettings(createPropertySettingDto, user);

      const PropertyAddressDto = {
        propertySerialId: newProperty.propertySerialId,
        address: propertyAddress?.address,
        latitude: propertyAddress?.latitude.toString(),
        longitude: propertyAddress?.longitude.toString(),
        landmark: propertyAddress?.landmark,
        country: propertyAddress?.country,
        state: propertyAddress?.state,
        city: propertyAddress?.city,
        googleCity: propertyAddress?.googleCity,
        pincode: propertyAddress?.pincode,
        IsShowLocation: propertyAddress?.IsShowLocation,
        geoLocation: [propertyAddress?.longitude, propertyAddress?.latitude],
        propertyCurrentStep: newProperty.propertyCurrentStep as PropertyCurrentSteps,
      };
      await this.propertyAddressService.createAndUpdateAddress({
        propertySerialId: newProperty.propertySerialId,
        ...PropertyAddressDto,
      });
      // Copy the property files
      const propertyFiles = await this.propertyFilesService.getPropertyFiles({
        propertySerialId: propertySerialId,
      });

      if (propertyFiles.length > 0) {
        const fileList = propertyFiles.map((file) => ({
          name: file.name,
          type: file.type as PropertyFileType,
          fileUrl: file.fileUrl,
          extension: file.extension,
          captions: file.captions,
          fileOrder: file.fileOrder,
        }));

        await this.propertyFilesService.copyFiles(fileList, newProperty?._id);
      }
      const getPropertyFilesDto = {
        propertySerialId: propertySerialId,
      };
      const propertyVideo = await this.propertyFilesService.getPropertyVideo(getPropertyFilesDto);
      if (propertyVideo) {
        await this.propertyFilesService.AddedVideoLink(newProperty?._id, propertyVideo?.fileUrl);
      }
      const existingPropertySettings = await this.propertySettingsService.getPropertySettings({
        propertyId: newProperty?.oldPropertyId,
      });

      if (existingPropertySettings.length > 0) {
        const newPropertySettings = existingPropertySettings.map((setting) => ({
          propertyMasterSettingsId: setting.propertyMasterSettingsId, // Master setting ID remains the same
          value: setting.value,
          propertyId: newProperty._id,
          status: setting.status,
        }));

        // Batch create the new property settings
        await this.propertySettingsService.createMultipleSettings(newPropertySettings as any);
      }

      return newProperty;
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  async chatBotPropertyQueryMail(user: UserDocument, chatBotUserQueryDto: ChatBotUserQueryDto) {
    const getProperty = await this.propertyRepository.findOne({
      propertySerialId: chatBotUserQueryDto?.propertySerialId,
    });

    const hostUserId = getProperty?.users.filter((user) => user.role === UserSubTypeCode.HHHOST);

    await this.chatBotUserQueriesService.createUserQuery({
      user: new ObjectId(user?._id),
      propertyId: getProperty?._id,
      query: chatBotUserQueryDto.content,
      assignedTo: new ObjectId(hostUserId[0].userId),
    });

    await lastValueFrom(
      this.notificationService.send('triggerActivity', {
        activity: 'CHAT_BOT_PROPERTY_QUERY',
        context: {
          mailContent: chatBotUserQueryDto?.content,
          propertySerialId: getProperty?.propertySerialId,
          title: getProperty?.title,
        },
      }),
    );

    return sendResponse('Query updated successfully');
  }

  async getFeesAndTax() {
    return await this.adminFeesAndTaxService.getAdminFeesAndTax();
  }

  async addCategory(propertyId: Types.ObjectId, propertyCategoryId: Types.ObjectId): Promise<any> {
    return await this.propertyRepository.findOneAndUpdate(
      { _id: propertyId },
      { $set: { propertyCategoryTypeId: propertyCategoryId } },
    );
  }

  async removeCategory(propertyId: Types.ObjectId): Promise<any> {
    return await this.propertyRepository.findOneAndUpdate(
      { _id: propertyId },
      { $unset: { propertyCategoryTypeId: '' } },
    );
  }

  async getIcalLink(propertySerialId: number) {
    const getPropertyBlockDateDto = {
      propertySerialId: propertySerialId,
    };
    const calender = ical({
      prodId: '//homeyhuts.com//NONSGML v1.0//EN',
    });
    const getBlockdata =
      await this.propertyBlockDateService.getPropertyBlockDates(getPropertyBlockDateDto);
    getBlockdata.forEach((blockDate) => {
      calender.createEvent({
        start: blockDate?.startDate,
        end: blockDate?.endDate,
        summary: 'Homeyhuts calender ',
      });
    });
    return calender.toString();
  }

  async importExternalCalendars(importExternalCalendarsDto: ImportExternalCalendarsDto) {
    try {
      // Fetch property details based on propertySerialId
      const propertyDetails = await this.propertyRepository.findOne(
        { propertySerialId: importExternalCalendarsDto.propertySerialId },
        { _id: 1 },
      );
      if (!propertyDetails) {
        throw new NotFoundException('Property not found');
      }

      // Loop through each external URL provided in the DTO
      for (const calendar of importExternalCalendarsDto.externalUrls) {
        try {
          // Fetch calendar data from external URL
          const response = await axios({
            method: 'GET',
            url: calendar.url,
            headers: {
              'User-Agent': 'HomeyHuts-Calendar-Sync/1.0',
              Accept: 'text/calendar',
            },
            timeout: 10000,
          });

          // Parse the iCal data to extract relevant event details
          const events = parseExternalCalendarData(response.data);
          // Process each event and create block dates
          for (const event of events) {
            const blockDateDto = {
              propertyId: propertyDetails._id,
              //propertySerialId: propertyDetails.propertySerialId,
              startDate: event.start,
              endDate: event.end,
              reason: `${calendar.platform}`,
              blockType: 'ical' as BlockType,
              blockId: generateRandomString(5),
            };

            // Check and create block date for the property
            await this.propertyBlockDateService.updateBookingBlockDate(blockDateDto);
          }
        } catch (error) {
          throw new BadRequestException(
            `Failed to import calendar from ${calendar.platform}: ${error.message}`,
          );
        }
      }

      return {
        message: 'Calendar data successfully imported.',
        timestamp: new Date(),
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Failed to import calendar data: ${error.message}`);
    }
  }

  async getPropertyGlobalSearch(search: string, limit: number) {
    return await this.propertyRepository.getPropertyGlobalSearch(search, limit);
  }

  async getPropertyBasicDetails(propertyIds: Types.ObjectId[]) {
    return await this.propertyRepository.getPropertyBasicDetails(propertyIds);
  }

  async getDetailOfProperties(propertyId: Types.ObjectId[]) {
    return await this.propertyRepository.getPropertiesDetails(propertyId);
  }

  private computeChildPropertyBlockUpdates(properties: any, startDate: Date, endDate: Date) {
    const parseDateTime = (dateValue: any): number => {
      if (dateValue instanceof Date) {
        return dateValue.getTime();
      }
      const parsedDate = new Date(dateValue);
      if (isNaN(parsedDate.getTime())) {
        throw new Error(`Invalid date value: ${dateValue}`);
      }
      return parsedDate.getTime();
    };
    const blockedDates = properties?.map((property) => {
      return property?.blockedDates?.filter((blockDate) => {
        const blockStart = parseDateTime(blockDate.startDate);
        const blockEnd = parseDateTime(blockDate.endDate);
        return (blockStart <= endDate.getTime() && blockEnd >= startDate.getTime()) ||
          (blockStart >= startDate.getTime() && blockEnd <= endDate.getTime()) ||
          (blockStart >= startDate.getTime() && blockEnd <= endDate.getTime())
          ? {
            _id: blockDate._id,
            startDate: blockDate.startDate,
            endDate: blockDate.endDate,
            blockType: blockDate.blockType,
          }
          : null;
      });
    });
    return blockedDates;
  }
  // check if any properties have block dates, if yes return true else false
  async propertyHaveBlockDates(propertyIds: Types.ObjectId[], dates: Date[]) {
    if (!dates || dates.length < 1) {
      throw new BadRequestException('At least one date is required');
    }
    dates.sort((a, b) => a.getTime() - b.getTime());
    const startDate = new Date(dates[0]);
    startDate.setUTCHours(0, 0, 0, 0);

    const endDate = new Date(dates[1]);
    endDate.setDate(endDate.getDate() + 1);
    endDate.setUTCHours(0, 0, 0, 0);

    const properties = await this.propertyRepository.blockDatesInPropertySingleDate(
      propertyIds,
      startDate,
      endDate,
    );
    return properties.length === 0 ? false : true;
  }

  async propertyHaveBlockDates2(
    propertyIds: Types.ObjectId[],
    dates: Date[],
  ): Promise<{ hasOverlap: boolean; allBlockedDates: any[] }> {
    if (!dates || dates.length < 2) {
      throw new BadRequestException('At least two dates are required');
    }
    // Validate that all dates are valid Date objects
    for (const date of dates) {
      if (!(date instanceof Date) || isNaN(date.getTime())) {
        throw new BadRequestException('Invalid date provided in dates array');
      }
    }
    dates.sort((a, b) => a.getTime() - b.getTime());
    const startDate = new Date(dates[0]);
    startDate.setUTCHours(0, 0, 0, 0);
    const endDate = new Date(dates[1]);
    // endDate.setDate(endDate.getDate() + 1);
    endDate.setUTCHours(0, 0, 0, 0);
    const properties = await this.propertyRepository.blockDatesInProperty(
      propertyIds,
      startDate,
      endDate,
    );

    const allBlockedDates = this.computeChildPropertyBlockUpdates(properties, startDate, endDate);
    return { hasOverlap: properties?.length > 0, allBlockedDates };
  }

  async updateParentPropertyBlockDates(
    blockDates: PartialBlockDocument[],
    propertyId: Types.ObjectId,
    pullBlockIds: Types.ObjectId[],
    session?: ClientSession,
  ) {
    await this.propertyRepository.pullParentPropertyBlockDates(
      propertyId,
      pullBlockIds,
      ...(session ? [session] : []),
    );
    return await this.propertyRepository.addParentPropertyBlockDates(
      propertyId,
      blockDates,
      session,
    );
  }

  async getPropertyRegStatusList(getRegStatusList: GetRegStatusList) {
    const data = await this.propertyRepository.getPropertyRegStatusList(getRegStatusList);

    const context = this.authClient.send('userBasicDetails', {
      userIds: [...new Set(data?.data?.map((el) => el.propertyOwnerId))]?.filter((f) => !!f),
      lookupBankDetails: true,
    });
    const usersData = await lastValueFrom(context);
    const userDataObj = usersData?.reduce((a, c) => ({ ...a, [c._id]: c || null }), {});

    const modData = await Promise.all(
      data?.data?.map(async (el) => {
        const context = this.authClient.send('getCountryState', el?.propertyAddress?.state);
        const stateCountryData = (await lastValueFrom(context)) || {};

        return {
          ...el,
          propertyAddress: {
            ...el.propertyAddress,
            ...stateCountryData,
            country: undefined,
            state: undefined,
          },
          ownerDetails: userDataObj[el.propertyOwnerId],
          propertyOwnerId: undefined,
        };
      }),
    );

    return {
      ...data,
      data: modData,
    };
  }

  async findOneProperty(propertyId: Types.ObjectId): Promise<any> {
    return await this.propertyRepository.findOneProperty(propertyId);
  }

  async getPropertyListForCluster(
    getPropertyListForClusterDto: GetPropertyListForClusterDto,
    user: UserDocument,
  ) {
    const clusterMappings: any =
      await this.propertyClusterService.getPropertiesListForCluster(user);

    const propertyList = await this.propertyRepository.getPropertyListForCluster(
      getPropertyListForClusterDto,
      clusterMappings,
      user,
    );

    return propertyList;
  }


  async deleteProperty(propertySerialId: number) {
    const property = await this.propertyRepository.findOne({ propertySerialId: propertySerialId });
    const bookingData = await lastValueFrom(
      this.bookingClient.send('getBookingByPropertyId', property?._id),
    );
    if (bookingData?.length > 0) {
      throw new BadRequestException(
        'Property is booked, cannot delete connect with customer support ',
      );
    }
    if (property?.propertyStatus === PropertyStatusType.ACTIVATED) {
      throw new BadRequestException('Property is activated, cannot delete');
    }
    return await this.propertyRepository.deleteProperty(propertySerialId);
  }

  async getAccommodationMapping(propertyAccommodationTypeId: Types.ObjectId) {
    const propertyAccomadationType =
      await this.propertyAccommodationTypeService.getAccommodationTypeById(
        propertyAccommodationTypeId,
      );

    // Define mapping based on the `code` field
    const accommodationTypeMapping = {
      hotelRoom: 'Private Room',
      privateGuestSuite: 'Private Room',
      PrivateSharedAccommodation: 'Private Room',
      sharedHouse: 'Private Room',
      sharedRoom: 'Shared Room',
      entireHouse: 'Entire',
    };

    // Get mapped accommodation type based on code
    const mappedAccommodationType = accommodationTypeMapping[propertyAccomadationType?.code] || ' ';

    return mappedAccommodationType;
  }

  async getPropertyOccupancyList(
    getPropertyOccupancyDto: GetPropertyOccupancyDto,
    user: UserDocument,
  ) {
    return await this.propertyRepository.getPropertyOccupancyList(getPropertyOccupancyDto, user);
  }

  async exportPropertyOccupancyExcel(
    dto: GetPropertyOccupancyExportDto,
    user: UserDocument,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const data = await this.propertyRepository.getPropertyOccupancyExport(dto, user);

    const wb = new Workbook();
    const ws = wb.addWorksheet('Occupancy');

    ws.columns = [
      { header: 'Property Serial', key: 'propertySerialId', width: 16 },
      { header: 'Title', key: 'title', width: 40 },
      { header: 'Service Type', key: 'serviceType', width: 16 },
      { header: 'Occupied Days', key: 'occupiedDays', width: 14 },
      { header: 'Total Days', key: 'totalDays', width: 12 },
      { header: 'Occupancy Rate (%)', key: 'occupancyRate', width: 18 },
    ];

    data.forEach((row: any) => {
      const occupiedDays =
        typeof row.occupiedDays === 'number' && Number.isFinite(row.occupiedDays)
          ? row.occupiedDays
          : 0;
      const totalDays =
        typeof row.totalDays === 'number' && Number.isFinite(row.totalDays) ? row.totalDays : 0;
      const rateRaw =
        typeof row.occupancyRate === 'number' && Number.isFinite(row.occupancyRate)
          ? row.occupancyRate
          : 0;
      const occupancyRate = Number.isFinite(rateRaw) ? Number(rateRaw.toFixed(2)) : 0;

      ws.addRow({
        propertySerialId: row.propertySerialId,
        title: row.title,
        serviceType: row.serviceType,
        occupiedDays,
        totalDays,
        occupancyRate,
      });
    });

    // Freeze header row
    ws.views = [{ state: 'frozen', ySplit: 1 }];

    // Auto filter across the header
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: ws.columns.length },
    } as any;

    const filename = `occupancy_${dto.from}_${dto.to}.xlsx`;
    const buffer = await wb.xlsx.writeBuffer();
    return { filename, buffer: Buffer.from(buffer) };
  }

  async exportPropertyBookingDataExcel(
    dto: any,
  ): Promise<{ filename: string; buffer: Buffer }> {
    // Default date range: Dec 1, 2025 to today
    const from = dto.from || '2025-12-01';
    const to = dto.to || new Date().toISOString().split('T')[0];

    const startDate = new Date(from);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(to);
    endDate.setHours(23, 59, 59, 999);

    // Calculate total days in range
    const totalDaysInRange = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

    // Fetch property data from property service
    const properties = await this.propertyRepository.getPropertyBookingExport(from, to);

    // Extract property IDs for booking lookups
    const propertyIds = properties.map(p => p._id);

    // Fetch booking data from booking service via TCP
    const bookingContext = this.bookingClient.send('getBookingCountsForProperties', {
      propertyIds,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
    });
    const bookingData = await lastValueFrom(bookingContext);

    // Create a map of booking counts by property ID
    const bookingMap = new Map();
    if (bookingData && Array.isArray(bookingData)) {
      bookingData.forEach((item: any) => {
        bookingMap.set(item.propertyId.toString(), {
          totalBookings: item.totalBookings || 0,
          totalOccupiedNights: item.totalOccupiedNights || 0,
        });
      });
    }

    // Extract unique user IDs (both owners and hosts)
    const ownerIds = [...new Set(properties.map(p => p.propertyOwnerId).filter(Boolean))];
    const hostIds = [...new Set(properties.map(p => p.propertyHostId).filter(Boolean))];
    const allUserIds = [...new Set([...ownerIds, ...hostIds])];

    // Fetch user details from auth service via TCP
    let userMap = new Map();
    if (allUserIds.length > 0) {
      const context = this.authClient.send('getHostAndOwner', allUserIds);
      const userList = await lastValueFrom(context);
      userList.forEach((user: any) => {
        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'N/A';
        userMap.set(user._id.toString(), fullName);
      });
    }

    // Create Excel workbook
    const wb = new Workbook();
    const ws = wb.addWorksheet('Property Bookings');

    // Define columns
    ws.columns = [
      { header: 'Property ID', key: 'propertySerialId', width: 14 },
      { header: 'Property Name', key: 'title', width: 40 },
      { header: 'City', key: 'city', width: 20 },
      { header: 'State', key: 'state', width: 20 },
      { header: 'Property Owner', key: 'propertyOwner', width: 30 },
      { header: 'HH Host Name', key: 'hostName', width: 30 },
      { header: 'Total Bookings', key: 'totalBookings', width: 16 },
      { header: 'Occupancy %', key: 'occupancyPercentage', width: 14 },
    ];

    // Add data rows
    properties.forEach((row: any) => {
      const ownerName = row.propertyOwnerId ? userMap.get(row.propertyOwnerId.toString()) || 'N/A' : 'N/A';
      const hostName = row.propertyHostId ? userMap.get(row.propertyHostId.toString()) || 'N/A' : 'N/A';
      
      const bookingStats = bookingMap.get(row._id.toString()) || { totalBookings: 0, totalOccupiedNights: 0 };
      const occupancyPercentage = totalDaysInRange > 0 
        ? Number(((bookingStats.totalOccupiedNights / totalDaysInRange) * 100).toFixed(2))
        : 0;

      ws.addRow({
        propertySerialId: row.propertySerialId || 'N/A',
        title: row.title || 'N/A',
        city: row.city || 'N/A',
        state: row.state || 'N/A',
        propertyOwner: ownerName,
        hostName: hostName,
        totalBookings: bookingStats.totalBookings,
        occupancyPercentage: occupancyPercentage,
      });
    });

    // Style header row
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' },
    };

    // Freeze header row
    ws.views = [{ state: 'frozen', ySplit: 1 }];

    // Auto filter
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: ws.columns.length },
    } as any;

    const filename = `property_bookings_${from}_to_${to}.xlsx`;
    const buffer = await wb.xlsx.writeBuffer();
    return { filename, buffer: Buffer.from(buffer) };
  }

  async getDeletedProperty(getDeletedPropertyAdminListDto: GetDeletedPropertyAdminListDto) {
    const deletedProperties = await this.propertyRepository.getDeletedProperty(
      getDeletedPropertyAdminListDto,
    );

    if (!deletedProperties || deletedProperties.data?.length === 0)
      return {
        data: [],
        total: 0,
        pageSize: getDeletedPropertyAdminListDto.pageSize,
        totalPages: 0,
      };

    // Extract all userIds from the properties
    const userIds = deletedProperties.data.reduce((acc: any[], property) => {
      property.users.forEach((user: any) => {
        if (user?.userId) acc.push(user.userId);
      });
      return acc;
    }, []);

    // Fetch user details if there are any userIds
    if (userIds?.length > 0) {
      const context = this.authClient.send('getHostAndOwner', userIds);
      const userList = await lastValueFrom(context);

      // Create a map for fast user lookup
      const userMap = new Map(
        userList.map((user: any) => [
          user._id.toString(),
          `${user.firstName || ''} ${user.lastName || ''}`.trim(),
        ]),
      );

      // Map user details back to each property
      deletedProperties.data.forEach((property) => {
        property.users = property.users.map((userObj: any) => {
          const idStr = userObj.userId?.toString?.();
          return {
            userId: userObj.userId,
            name: userMap.get(idStr) || 'Unknown User',
          };
        });
      });
    }

    return {
      data: deletedProperties.data,
      totalCount: deletedProperties.total,
      pageSize: deletedProperties.pageSize,
      totalPage: deletedProperties.totalPages,
    };
  }

  async getAllPropertyPrice(getAllPropertyPriceDto: GetAllPropertyPriceDto, user: UserDocument) {
    const propertyList = await this.propertyRepository.getAllPropertyList(
      user,
      getAllPropertyPriceDto?.propertyIds,
    );

    // Generate dates once - optimized
    const dates = [];
    const from = new Date(getAllPropertyPriceDto?.from);
    const to = new Date(getAllPropertyPriceDto?.to);
    from.setUTCHours(0, 0, 0, 0);
    to.setUTCHours(0, 0, 0, 0);

    for (let date = new Date(from); date <= to; date.setUTCDate(date.getUTCDate() + 1)) {
      dates.push(date.toISOString().slice(0, 10));
    }

    const normalizePrice = (value: any): number | null => {
      if (value === null || value === undefined) return null;
      if (typeof value === 'number') return value;
      if (typeof value === 'string') {
        const parsed = Number(value);
        return Number.isNaN(parsed) ? null : parsed;
      }
      if (typeof value === 'object') {
        if ('$numberDecimal' in value) {
          const parsed = Number(value.$numberDecimal);
          return Number.isNaN(parsed) ? null : parsed;
        }
        if (typeof value.toString === 'function') {
          const parsed = Number(value.toString());
          return Number.isNaN(parsed) ? null : parsed;
        }
      }
      return null;
    };

    const propertyPrices = (
      await Promise.all(
        propertyList?.map(async (property) => {
          const data = await this.propertyManagePriceService.getPropertyManagePrice({
            propertySerialId: property.propertySerialId,
            from: getAllPropertyPriceDto?.from,
            to: getAllPropertyPriceDto?.to,
          });
          return {
            propertySerialId: property.propertySerialId,
            data,
          };
        }),
      )
    ).reduce((acc, curr) => {
      // Convert expanded prices to a Map for O(1) lookups instead of O(n) find operations
      const priceMap = new Map();

      curr?.data?.data?.forEach((el) => {
        const startDate = new Date(el.startDate);
        const endDate = new Date(el.endDate);
        startDate.setUTCHours(0, 0, 0, 0);
        endDate.setUTCHours(0, 0, 0, 0);
        // Use originalPrice so we can apply discount per-date below
        const priceValue = normalizePrice(el.originalPrice ?? el.price);

        for (
          let d = new Date(startDate);
          d <= endDate;
          d.setUTCDate(d.getUTCDate() + 1)
        ) {
          const dateStr = d.toISOString().slice(0, 10);
          if (priceValue !== null) {
            priceMap.set(dateStr, priceValue);
          }
        }
      });

      // Discount window from the instant discount setting
      // Compare as YYYY-MM-DD strings to avoid timezone bleed (e.g. UTC midnight ≠ IST date)
      const discountSetting = curr.data?.instantDiscount?.setting;
      const discountPercent = curr.data?.instantDiscount?.discountPercent ?? 0;
      const discountStart = discountSetting?.startDate
        ? new Date(discountSetting.startDate).toISOString().slice(0, 10)
        : null;
      const discountEnd = discountSetting?.endDate
        ? new Date(discountSetting.endDate).toISOString().slice(0, 10)
        : null;


      const applyDiscountToPrice = (price: number, dateStr: string): number => {
        if (discountPercent <= 0) return price;
        const inWindow =
          (!discountStart || dateStr >= discountStart) &&
          (!discountEnd || dateStr <= discountEnd);
        return inWindow ? Math.round(price - (price * discountPercent) / 100) : price;
      };

      const defaultPrice = normalizePrice(curr.data?.defaultPrice);
      acc[curr.propertySerialId] = dates.reduce((priceAcc, dateStr) => {
        const rPrice = priceMap.get(dateStr);
        const resolvedPrice = rPrice ?? defaultPrice;
        priceAcc[dateStr] =
          resolvedPrice !== null && resolvedPrice !== undefined
            ? applyDiscountToPrice(Number(resolvedPrice), dateStr)
            : null;
        return priceAcc;
      }, {});

      return acc;
    }, {});

    return propertyPrices;
  }

  async getAllPropertyBlocks(getAllPropertyPriceDto: GetAllPropertyPriceDto, user: UserDocument) {
    const propertyList = await this.propertyRepository.getAllPropertyList(
      user,
      getAllPropertyPriceDto?.propertyIds,
    );

    const data = (
      await Promise.all(
        propertyList.map(async (property) => {
          const blocks = await this.propertyBlockDateService.getBlockDateList(
            property._id,
            getAllPropertyPriceDto?.from,
            getAllPropertyPriceDto?.to,
          );


          // Pre-filter blocks by status once to avoid repeated filtering
          const activeBlocks = blocks.filter((f) => f.status === true);

          // Categorize blocks in a single pass
          const blocksByType = {
            blockType: [],
            bookingType: [],
            manualDirectType: [],
            otherOtaType: [],
          };

          activeBlocks.forEach((block) => {
            if (block.blockType === BlockType.BLOCK && block.blockId !== null) {
              blocksByType.blockType.push(block);
            } else if (
              block.blockType === BlockType.BOOKING ||
              block.blockType === BlockType.BOOKING_REQUEST
            ) {
              blocksByType.bookingType.push(block);
            } else if (block.blockType === BlockType.MANUAL_DIRECT_BOOKING) {
              blocksByType.manualDirectType.push(block);
            } else if (block.blockType === BlockType.OTHEROTA) {
              blocksByType.otherOtaType.push(block);
            }
          });

          const data = {
            blocks: {},
            bookings: {},
            manualDirectBookings: {},
            bookingRequests: {},
            bookingDates: [],
            manualBookingDates: [],
          };

          // Process blocks with optimized date expansion
          const fromDate = new Date(getAllPropertyPriceDto?.from);
          const toDate = new Date(getAllPropertyPriceDto?.to);
          fromDate.setHours(0, 0, 0, 0);
          toDate.setHours(0, 0, 0, 0);

          const displayResolvedBlocks = this.propertyBlockDateService.resolveBlockDisplayConflicts(
            blocksByType.blockType,
          );

          data.blocks = displayResolvedBlocks
            .flatMap((el) => {
              const startDate = new Date(el.startDate);
              startDate.setHours(0, 0, 0, 0);
              const endDate = new Date(el.endDate);
              endDate.setHours(0, 0, 0, 0);

              const expanded = [];
              for (
                let d = new Date(Math.max(startDate.getTime(), fromDate.getTime()));
                d < endDate && d <= toDate;
                d.setDate(d.getDate() + 1)
              ) {
                const dateStr = dayjs(d).format('YYYY-MM-DD');
                expanded.push({
                  ...el,
                  startDate: dateStr,
                  endDate: dayjs(d).add(1, 'day').format('YYYY-MM-DD'),
                });
              }
              return expanded;
            })
            .reduce((acc, curr) => {
              acc[curr.startDate] = { blockId: curr.blockId, reason: curr.reason };
              return acc;
            }, {});

          // Process booking dates
          data.bookingDates = [...blocksByType.bookingType, ...blocksByType.otherOtaType].map(
            (el) => dayjs(el.startDate).format('YYYY-MM-DD'),
          );

          data.manualBookingDates = blocksByType.manualDirectType.map((el) =>
            dayjs(el.startDate).format('YYYY-MM-DD'),
          );

          // Extract unique booking IDs
          const regularBookingIds = [
            ...new Set(
              blocksByType.bookingType.map((el) => el.bookingId?.toString()).filter(Boolean),
            ),
          ];

          const otherOtaBookingIds = [
            ...new Set(
              blocksByType.otherOtaType.map((el) => el.bookingId?.toString()).filter(Boolean),
            ),
          ];

          const manualBookingIds = [
            ...new Set(
              blocksByType.manualDirectType.map((el) => el.bookingId?.toString()).filter(Boolean),
            ),
          ];

          // Parallelize all booking fetches
          const [bookings, otherOtaBookings, manualDirectBookings] = await Promise.all([
            regularBookingIds.length > 0
              ? Promise.all(
                regularBookingIds.map((el) =>
                  lastValueFrom(this.bookingClient.send('getBookingInfo', el)),
                ),
              )
              : Promise.resolve([]),
            otherOtaBookingIds.length > 0
              ? lastValueFrom(
                this.bookingClient.send('getOtherOtaBookingDetail', otherOtaBookingIds),
              )
              : Promise.resolve([]),
            manualBookingIds.length > 0
              ? Promise.all(
                manualBookingIds.map((el) =>
                  lastValueFrom(
                    this.bookingClient.send('getDirectOfflineBookingById', { bookingId: el }),
                  ),
                ),
              )
              : Promise.resolve([]),
          ]);

          // Process bookings - filter out null results from failed fetches
          const validBookings = bookings.filter((f) => f != null);
          const validOtherOtaBookings = Array.isArray(otherOtaBookings) ? otherOtaBookings.filter((f) => f != null) : [];
          const validManualDirectBookings = manualDirectBookings.filter((f) => f != null);

          const hhBookings = validBookings.filter(
            (f) =>
              f?.bookingType === 'HH_BOOKING' ||
              (f?.bookingType === 'REQUESTED_BOOKING' && f.bookingStatus !== 'created'),
          );

          data.bookings = [...hhBookings, ...validOtherOtaBookings].reduce((acc, curr) => {
            if (curr?.checkInDate) {
              acc[dayjs(curr.checkInDate).format('YYYY-MM-DD')] = curr;
            }
            return acc;
          }, {});

          data.manualDirectBookings = validManualDirectBookings.reduce((acc, curr) => {
            if (curr?.checkInDate) {
              acc[dayjs(curr.checkInDate).format('YYYY-MM-DD')] = curr;
            }
            return acc;
          }, {});

          data.bookingRequests = validBookings
            .filter((f) => f?.bookingType === 'REQUESTED_BOOKING' && f.bookingStatus === 'created')
            .reduce((acc, curr) => {
              if (curr?.checkInDate) {
                acc[dayjs(curr.checkInDate).format('YYYY-MM-DD')] = curr;
              }
              return acc;
            }, {});

          return {
            propertySerialId: property.propertySerialId,
            data,
          };
        }),
      )
    ).reduce((acc, curr) => {
      acc[curr.propertySerialId] = curr.data;
      return acc;
    }, {});

    return data;
  }

  async activateChannelManager(propertyId: Types.ObjectId) {
    const property = await this.propertyRepository.findOne({ _id: propertyId });
    if (!property) {
      throw new NotFoundException('Property not found');
    }
    try {
      const hostData = await lastValueFrom(
        this.authClient.send('get-host-by-user', property?.hostUserId),
      );

      const hostPlanSetting = await lastValueFrom(
        this.hostItYourselfClient.send('check-channel-manager-purchased', hostData._id),
      );
      if (!hostPlanSetting) {
        throw new BadRequestException('Host has not purchased channel manager');
      }

      await lastValueFrom(
        this.hostItYourselfClient.send('add-property-to-plan', {
          userId: new Types.ObjectId(hostData?._id),
          propertyId: new Types.ObjectId(propertyId),
        }),
      );
    } catch (error) {
      console.log('error in adding property plan', error);
    }
    await this.propertyRepository.findOneAndUpdate(
      { _id: propertyId },
      { $set: { IsChannelManager: true } },
    );
    return {
      message: 'Channel manager activated successfully',
    };
  }

  async deactivateChannelManager(propertyId: Types.ObjectId) {
    try {
      const property = await this.propertyRepository.findOne({ _id: propertyId });
      if (!property) {
        throw new NotFoundException('Property not found');
      }
      const hostData = await lastValueFrom(
        this.authClient.send('get-host-by-user', property?.hostUserId),
      );
      await lastValueFrom(this.channelManagerXClient.send('deactivate-property', property?._id));
      await lastValueFrom(
        this.hostItYourselfClient.send('remove-property-from-plan', {
          userId: new Types.ObjectId(hostData?._id),
          propertyId: new Types.ObjectId(propertyId),
        }),
      );
    } catch (error) {
      console.log('error in removing property plan', error);
    }
    await this.propertyRepository.findOneAndUpdate(
      { _id: propertyId },
      { $set: { IsChannelManager: false } },
    );
    return {
      message: 'Channel manager deactivated successfully',
    };
  }

  async getConnrectedPropertyByUserId(userId: Types.ObjectId) {
    try {
      const propertyList = await this.propertyRepository.getUserProperty(userId);

      if (!propertyList || propertyList.length === 0) {
        return {
          totalConnectedProperties: 0,
        };
      }

      const propertyIds = propertyList.map((property) => property._id.toString());
      const result: any = await lastValueFrom(
        this.channelManagerXClient.send('getConnectedPropertiesByHHPropertyIds', propertyIds),
      );

      const connectedProperties = result?.data || (Array.isArray(result) ? result : []);
      const connectedPropertyCount = result?.totalCount || connectedProperties.length;

      const connrectedPropertyIds =
        connectedProperties?.map((property) => property.channexPropertyId) || [];
      return {
        totalConnectedProperties: connectedPropertyCount,
        connrectedPropertyIds: connrectedPropertyIds,
      };
    } catch (error) {
      console.log('Error checking Channex connected properties:', error);
      return {
        totalConnectedProperties: 0,
      };
    }
  }

  async checkUserHaveChannelManaherAcivateProperty(userId: Types.ObjectId) {
    const propertyList = await this.propertyRepository.getUserProperty(userId);

    const propertyIds = propertyList.map((property) => property.propertySerialId.toString());
    try {
      // Validation against channel manager has been removed as channelManagerNew service is deleted.
    } catch (error) {
      console.log('error in checking user have channel manager activate property', error);
    }

    try {
      const hostData = await lastValueFrom(this.authClient.send('get-host-by-user', userId));
      await lastValueFrom(
        this.hostItYourselfClient.send('deactivate-channel-manager-subscription', hostData._id),
      );
    } catch (error) {
      console.log('error in deactivating channel manager subscription', error);
    }
    return {
      message: 'Channel manager subscription deactivated successfully',
    };
  }

  async createPropertyBookingLead(createPropertyBookingLeadDto: CreatePropertyBookingLeadDto) {
    // Check if a booking lead already exists for the same user, property, and same day
    const today = new Date();
    const existingBookingLead =
      await this.propertyShareCountService.getBookingLeadByUserPropertyAndDate(
        createPropertyBookingLeadDto.propertyId,
        createPropertyBookingLeadDto.userId,
        today,
      );

    let bookingLead;
    let isNewBookingLead = false;

    if (existingBookingLead) {
      // Use existing booking lead
      bookingLead = existingBookingLead;
    } else {
      // Create new booking lead
      isNewBookingLead = true;
      bookingLead = await this.propertyShareCountService.createBookingLead(
        createPropertyBookingLeadDto.propertyId,
        createPropertyBookingLeadDto.userId,
        createPropertyBookingLeadDto.checkInDate,
        createPropertyBookingLeadDto.checkOutDate,
      );
    }

    const propertyDetail = await this.propertyRepository.findOne({
      _id: createPropertyBookingLeadDto?.propertyId,
    });
    const user = await lastValueFrom(
      this.authClient.send('getUserById', createPropertyBookingLeadDto.userId),
    );
    const context = this.authClient.send('getUserList', propertyDetail?.hostUserId);
    const hostUserList = await lastValueFrom(context);
    let whatappUrl = '';
    if (hostUserList?.length > 0) {
      const hostPhone = hostUserList[0].phone;
      whatappUrl = `https://api.whatsapp.com/send/?phone=91${hostPhone}&text&type=phone_number&app_absent=0`;
    }

    // Only send notifications if a new booking lead was created
    if (isNewBookingLead && (user?.phone || user?.email)) {
      try {
        const notifications = this.notificationService.send('triggerActivity', {
          activity: 'DIRECT_SUBSCRIPTION_BOOKING_GUEST',
          context: {
            toMail: user?.email,
            guestName: user?.firstName,
            toGuestWANumber: user?.phone,
            checkInDate: createPropertyBookingLeadDto.checkInDate,
            checkOutDate: createPropertyBookingLeadDto.checkOutDate,
            propertyName: propertyDetail?.title,
            template: {
              name: whatsappTemplates.directSubscriptionBookingGuest.templateName,
              language: {
                code: whatsappTemplates.language,
              },
              components: [
                {
                  type: 'body',
                  parameters: [
                    {
                      type: 'text',
                      text: user?.firstName,
                    },
                  ],
                },
              ],
            },
          },
        });
        await lastValueFrom(notifications);
      } catch (error) {
        console.log('error', error);
      }
    }

    return {
      whatappUrl: whatappUrl,
    };
  }

  async getPropertyBookingLeads(getPropertyListDto: GetPropertyListDto, user: UserDocument) {
    console.log("User", user);
    // if user is admin then get all booking leads
    if ((user?.userType as any)?.code !== 'admin') {
      console.log("User nor");
      const propertyList = await this.propertyRepository.find({ 'users.userId': user._id });
      const propertyIds = propertyList.map((property) => property._id.toString());
      if (propertyIds.length === 0) {
        return [];
      }
      return await this.propertyShareCountService.getBookingLeads(
        getPropertyListDto.page,
        getPropertyListDto.pageSize,
        getPropertyListDto.search,
        getPropertyListDto.sortId || 'asc',
        getPropertyListDto.sortBy,
        propertyIds,
      );
    }

    return await this.propertyShareCountService.getBookingLeads(
      getPropertyListDto.page,
      getPropertyListDto.pageSize,
      getPropertyListDto.search,
      getPropertyListDto.sortId || 'asc',
      getPropertyListDto.sortBy,
    );
  }

  async getPropertyBookingLeadsCount(getPropertyListDto: GetPropertyListDto, user: UserDocument) {
    // if user is admin then get all booking leads count
    if ((user?.userType as any)?.code !== 'admin') {
      const propertyList = await this.propertyRepository.find({ 'users.userId': user._id });
      const propertyIds = propertyList.map((property) => property._id.toString());
      if (propertyIds.length === 0) {
        return 0;
      }
      return await this.propertyShareCountService.getBookingLeadsCount(
        getPropertyListDto.search,
        propertyIds,
      );
    }

    return await this.propertyShareCountService.getBookingLeadsCount(getPropertyListDto.search);
  }

  async updatePropertyBookingStatus(
    updatePropertyBookingStatusDto: UpdatePropertyBookingStatusDto,
  ) {
    return await this.propertyShareCountService.updateBookingStatus(
      updatePropertyBookingStatusDto.id,
      updatePropertyBookingStatusDto.bookingStatus,
    );
  }

  async addBlockDatesToProperty(propertyId: Types.ObjectId, blockDateObj: PropertyBlockDate) {
    const { blockType, reason, bookingId, blockId, dates } = blockDateObj;
    dates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

    const startDate = new Date(dates[0]);
    startDate.setUTCHours(0, 0, 0, 0);

    const endDate = new Date(dates[dates?.length - 1]);
    endDate.setUTCDate(endDate.getUTCDate() + 1); // Add 1 day in UTC
    endDate.setUTCHours(0, 0, 0, 0);

    const newBlockDate = [
      {
        _id: new Types.ObjectId(),
        startDate,
        endDate,
        blockType,
        reason,
        bookingId,
        blockId,
      },
    ];
    await this.propertyRepository.addPropertyBlockDates(propertyId, newBlockDate);
  }

  async withTransactionRetry<T>(
    session: ClientSession,
    fn: () => Promise<T>,
    retries = 3,
  ): Promise<T> {
    for (let i = 0; i < retries; i++) {
      try {
        return await fn();
      } catch (err: any) {
        if (err.message.includes('Write conflict') && i < retries - 1) {
          console.warn(`Retrying transaction attempt ${i + 1}`);
          await session.abortTransaction();
          await session.startTransaction();
          continue;
        }
        throw err;
      }
    }
    throw new Error('Exceeded retry attempts due to write conflict');
  }

  // unblock property block dates
  /**
   * Unblocks specified dates from property block dates by removing or splitting existing blocks
   *
   * Date Range Semantics:
   * - A block [startDate, endDate] represents:
   *   - startDate: Check-in date (first blocked night)
   *   - endDate: Check-out date (NOT blocked - guest departs this morning)
   *   - Blocked nights: All nights from startDate up to (but not including) endDate
   *
   * Example: Block [6, 20] blocks nights: 6, 7, 8, ..., 18, 19 (night 20 is NOT blocked)
   */
  async unblockPropertyBlockDates(
    propertyId: Types.ObjectId,
    blockDateIds: Date[],
    session: ClientSession,
  ): Promise<any> {
    // console.log("unblockPropertyBlockDates called with:", { propertyId, blockDateIds });
    // === Input Validation ===
    if (!blockDateIds?.length) {
      console.log('No dates provided for unblocking');
      return;
    }

    if (!propertyId) {
      throw new Error('Property ID is required');
    }

    // === Fetch Property Data ===
    const property = await this.propertyRepository.findOne({ _id: propertyId }, ['blockDates']);

    if (!property?.blockDates?.length) {
      console.log('No block dates exist for this property');
      return;
    }

    // === Constants ===
    const ONE_DAY_MS = 86400000; // 24 * 60 * 60 * 1000

    // === Helper Functions ===

    const parseDateTime = (dateValue: any): number => {
      let date: Date;
      if (dateValue instanceof Date) {
        date = new Date(dateValue.getTime());
      } else {
        date = new Date(dateValue);
      }

      if (isNaN(date.getTime())) {
        throw new Error(`Invalid date value: ${dateValue}`);
      }
      // Normalize to UTC midnight and return the unix timestamp (ms)
      date.setUTCHours(0, 0, 0, 0);
      return date.getTime();
    };

    const normalizeToUTCMidnight = (date: Date): Date => {
      const normalized = new Date(date.getTime());
      normalized.setUTCHours(0, 0, 0, 0);
      return normalized;
    };

    /**
     * Creates a block remnant if the range contains at least one night
     * Returns null for empty ranges (when start >= end)
     */
    const createRemnant = (
      startTime: number,
      endTime: number,
      blockType: string,
      reason?: string,
      bookingId?: Types.ObjectId,
      blockId?: string,
    ): {
      _id: Types.ObjectId;
      startDate: Date;
      endDate: Date;
      blockType: string;
      reason?: string;
      bookingId?: Types.ObjectId;
      blockId?: string;
      status?: boolean;
      deleted?: boolean;
      deletedAt?: Date | null;
    } | null => {
      // FIXED: Changed from > to >= to prevent empty ranges
      if (startTime >= endTime) {
        return null;
      }

      const startDate = normalizeToUTCMidnight(new Date(startTime));
      const endDate = normalizeToUTCMidnight(new Date(endTime));
      const nightsCount = Math.floor((endTime - startTime) / ONE_DAY_MS);

      // console.log("startDate:", startDate);
      // console.log("endDate:", endDate);
      // console.log("nightsCount:", nightsCount);

      const remnant: any = {
        _id: new Types.ObjectId(),
        status: true,
        deleted: false,
        deletedAt: null,
        startDate,
        endDate,
        blockType,
        blockId: blockId || Math.random().toString(36).substring(2, 15),
      };

      if (reason) remnant.reason = reason;
      if (bookingId) remnant.bookingId = bookingId;
      if (blockId) remnant.blockId = blockId;

      console.log(
        `  Created remnant: ${startDate.toISOString().split('T')[0]} to ${endDate.toISOString().split('T')[0]} (${nightsCount} nights)`,
      );

      return remnant;
    };

    const getBlockedNights = (startTime: number, endTime: number): number[] => {
      const nights: number[] = [];
      for (let time = startTime; time < endTime; time += ONE_DAY_MS) {
        nights.push(new Date(time).getUTCDate());
      }
      return nights;
    };

    // === Calculate Unblock Range ===

    const sortedDates = [...blockDateIds]
      .map((d) => normalizeToUTCMidnight(d))
      .sort((a, b) => a.getTime() - b.getTime());

    const unblockStartDate = sortedDates[0];
    const unblockEndDate = normalizeToUTCMidnight(
      new Date(sortedDates[sortedDates.length - 1].getTime()),
    );
    unblockEndDate.setUTCDate(unblockEndDate.getUTCDate() + 1);

    const unblockStartTime = unblockStartDate.getTime();
    const unblockEndTime = unblockEndDate.getTime();

    if (unblockStartTime >= unblockEndTime) {
      console.log('Invalid unblock range: start >= end');
      return;
    }

    const unblockNights = getBlockedNights(unblockStartTime, unblockEndTime);
    console.log(`Nights to unblock: ${unblockNights.join(', ')}`);

    // === Find Overlapping Blocks ===

    const overlappingBlocks = property.blockDates.filter((block) => {
      const blockStart = parseDateTime(block.startDate);
      const blockEnd = parseDateTime(block.endDate);

      const hasOverlap = blockStart < unblockEndTime && blockEnd > unblockStartTime;

      if (hasOverlap) {
        const blockedNights = getBlockedNights(blockStart, blockEnd);
        console.log(
          `\nFound overlapping block: ${new Date(blockStart).toISOString().split('T')[0]} to ${new Date(blockEnd).toISOString().split('T')[0]}`,
        );
      }

      return hasOverlap;
    });

    if (!overlappingBlocks.length) {
      console.log('\nNo overlapping blocks found - nothing to unblock');
      return;
    }

    console.log(`\nProcessing ${overlappingBlocks.length} overlapping block(s)...`);

    // === Process Each Overlapping Block ===

    const blocksToRemove: Types.ObjectId[] = [];
    const blocksToAdd: Array<{
      startDate: Date;
      endDate: Date;
      blockType: string;
      reason?: string;
      bookingId?: Types.ObjectId;
      blockId?: string;
    }> = [];

    for (const block of overlappingBlocks) {
      const blockStart = parseDateTime(block.startDate);
      const blockEnd = parseDateTime(block.endDate);
      const { blockType = BlockType.BLOCK, reason, bookingId, blockId } = block;

      console.log(`\n--- Processing Block ---`);
      console.log(
        `Block: ${new Date(blockStart).toISOString().split('T')[0]} to ${new Date(blockEnd).toISOString().split('T')[0]}`,
      );

      // Pre-remnant: portion of block BEFORE unblock range
      const preRemnant =
        blockStart < unblockStartTime
          ? createRemnant(blockStart, unblockStartTime, blockType, reason, bookingId, blockId)
          : null;

      // Post-remnant: portion of block AFTER unblock range
      const postRemnant =
        unblockEndTime < blockEnd
          ? createRemnant(unblockEndTime, blockEnd, blockType, reason, bookingId, blockId)
          : null;

      if (preRemnant) {
        const preNights = getBlockedNights(
          preRemnant.startDate.getTime(),
          preRemnant.endDate.getTime(),
        );
        console.log(`  Pre-remnant nights: ${preNights.join(', ')}`);
      } else {
        console.log('  No pre-remnant (block starts within or after unblock range)');
      }

      if (postRemnant) {
        const postNights = getBlockedNights(
          postRemnant.startDate.getTime(),
          postRemnant.endDate.getTime(),
        );
        console.log(`  Post-remnant nights: ${postNights.join(', ')}`);
      } else {
        console.log('  No post-remnant (block ends within or before unblock range)');
      }

      blocksToRemove.push(block._id);

      if (preRemnant) blocksToAdd.push(preRemnant);
      if (postRemnant) blocksToAdd.push(postRemnant);

      console.log(
        !preRemnant && !postRemnant
          ? '  ✓ Entire block will be removed'
          : '  ✓ Block will be split into remnants',
      );
    }

    // === Apply Database Changes ===

    if (!blocksToRemove.length && !blocksToAdd.length) {
      console.log('\nNo changes needed');
      return;
    }

    console.log(`\n=== Summary ===`);
    console.log(`Blocks to remove: ${blocksToRemove.length}`);
    console.log(`Blocks to add: ${blocksToAdd.length}`);
    console.log(`Net change: ${blocksToAdd.length - blocksToRemove.length} blocks`);

    try {
      const result = await this.propertyRepository.updatePropertyBlockDates(
        propertyId,
        blocksToRemove,
        blocksToAdd,
        session,
      );

      return result;
    } catch (error) {
      throw new Error(`Failed to unblock dates: ${error.message}`);
    }
  }

  async updatePropertyBlockDates(
    propertyId: Types.ObjectId,
    pullBlockIds: Types.ObjectId[],
    pushBlocks: any[],
    session: ClientSession,
  ) {
    return await this.propertyRepository.updatePropertyBlockDates(
      propertyId,
      pullBlockIds,
      pushBlocks,
      session,
    );
  }

  async addSettingsToProperty(
    propertyId: Types.ObjectId,
    settings: {
      _id: Types.ObjectId;
      propertyMasterSettingsId: Types.ObjectId;
      value: any;
      propertyMasterSettingsCode: string;
      propertyId: Types.ObjectId;
    },
  ) {
    // Implementation for adding settings to a property
    return await this.propertyRepository.addSettings(propertyId, settings);
  }

  async updateSettingInProperty(
    propertyId: Types.ObjectId,
    propertyMasterSettingsCode: string,
    value: any,
  ) {
    return await this.propertyRepository.updateSettingInProperty(
      propertyId,
      propertyMasterSettingsCode,
      value,
    );
  }

  // managePricing
  async addPriceInProperty(propertyId: Types.ObjectId, price: PropertyPrice[]) {
    return await this.propertyRepository.addPriceToProperty(propertyId, price);
  }

  async UpdatePropertyPrice(propertyId: Types.ObjectId, price: PropertyPrice[]) {
    return await this.propertyRepository.upsertPricesByDate(propertyId, price);
  }

  // update propertyAddress
  async updatePropertyAddress(propertyId: Types.ObjectId, propertyAddressDto: PropertyAddressDto) {
    const updateAddress = { _id: new Types.ObjectId(), ...propertyAddressDto };

    delete updateAddress.propertySerialId;
    delete updateAddress?.propertyCurrentStep;
    return await this.propertyRepository.updatePropertyAddress(propertyId, updateAddress);
  }

  async updatePropertyFiles(propertyId: Types.ObjectId, propertyFilesDto: any) {
    return await this.propertyRepository.updatePropertyFiles(propertyId, propertyFilesDto);
  }

  async updateSortFeaturedProperty(
    propertyId: Types.ObjectId,
    sortFeaturedPropertyDto: number,
    featuredMasterId: Types.ObjectId,
  ) {
    return await this.propertyRepository.updateSortFeaturedProperty(
      propertyId,
      sortFeaturedPropertyDto,
      featuredMasterId,
    );
  }

  async updatePropertyViewCount(propertyId: Types.ObjectId, isInc: boolean) {
    return await this.propertyRepository.updatePropertyInfoViewCount(isInc, propertyId);
  }

  async IsChannelManagerActivated(propertyId: Types.ObjectId) {
    const property = await this.propertyRepository.findOne({ _id: propertyId });
    await lastValueFrom(
      this.hostItYourselfClient.send('update-host-request-form', {
        userId: property?.hostUserId,
        data: { IsChannelManagerActivated: true, ActivationDate: new Date() },
      }),
    );
  }

  async updateIsChannelManagerIfConnectedToChannex(propertyId: Types.ObjectId) {
    const property = await this.propertyRepository.findOne({ _id: propertyId });
    if (!property) {
      throw new NotFoundException('Property not found');
    }

    const channexStatus = await lastValueFrom(
      this.channelManagerXClient.send('isPropertyConnectedToChannex', propertyId),
    );

    if (channexStatus?.isConnected) {
      await this.propertyRepository.findOneAndUpdate(
        { _id: propertyId },
        { $set: { IsChannelManager: true } },
      );
      return {
        message: 'IsChannelManager updated to true',
        isConnected: true,
        channexPropertyId: channexStatus.channexPropertyId,
      };
    }

    return {
      message: 'Property is not connected to Channex',
      isConnected: false,
    };
  }

  async bulkUpdateIsChannelManagerForConnectedProperties() {
    const connectedPropertyIds = await lastValueFrom(
      this.channelManagerXClient.send('getAllConnectedHHPropertyIds', {}),
    );

    if (!connectedPropertyIds || connectedPropertyIds.length === 0) {
      return {
        message: 'No connected properties found',
        updatedCount: 0,
      };
    }

    const updateResult =
      await this.propertyRepository.bulkUpdateIsChannelManager(connectedPropertyIds);

    return {
      message: 'IsChannelManager updated to true for all connected properties',
      updatedCount: updateResult.modifiedCount,
      totalConnectedProperties: connectedPropertyIds.length,
    };
  }

  async getUserPropertyActivated(userId: Types.ObjectId, search?: string) {
    return await this.propertyRepository.getUserPropertyActivated(userId, search);
  }

  async getPropertyLogs(propertyId: string, filter?: GetPropertyLogsDto) {
    const query: any = { propertyId: new Types.ObjectId(propertyId) };

    if (filter?.fromDate || filter?.toDate) {
      query.createdAt = {};
      if (filter.fromDate) {
        query.createdAt.$gte = new Date(filter.fromDate);
      }
      if (filter.toDate) {
        // Set to end of the day for toDate to be inclusive
        const toDate = new Date(filter.toDate);
        toDate.setHours(23, 59, 59, 999);
        query.createdAt.$lte = toDate;
      }
    }

    if (filter?.eventType) {
      query.eventType = filter.eventType;
    }

    const logs = await this.propertyActivityLogModel
      .find(query)
      .sort({ createdAt: -1 })
      .exec();
    return logs;
  }

  async getHostUserIdsWithActiveCM(): Promise<Types.ObjectId[]> {
    return await this.propertyRepository.getDistinctHostUserIdsWithActiveCM();
  }

  // Real-time CM check: asks channelManagerX for all connected property IDs,
  // then maps those property IDs to host user IDs via property collection.
  async getHostUserIdsWithCMConnection(): Promise<string[]> {
    try {
      // Step 1: Get all property IDs connected to channelManagerX (real-time)
      const connectedPropertyIds: string[] = await lastValueFrom(
        this.channelManagerXClient.send('getAllConnectedHHPropertyIds', {}),
      );

      if (!connectedPropertyIds || connectedPropertyIds.length === 0) {
        return [];
      }

      // Step 2: Get distinct user IDs for those properties
      const userIds = await this.propertyRepository.getDistinctUserIdsForPropertyIds(
        connectedPropertyIds,
      );

      return userIds.map((id) => id.toString());
    } catch (error) {
      console.error('Error in getHostUserIdsWithCMConnection:', error);
      return [];
    }
  }

  async cleanupPastManagingPrices(propertySerialId: number) {
  return await this.propertyRepository.cleanupPastManagingPrices(propertySerialId);
}

  /**
   * Unified search: returns matching properties (by title/city) and Google Places results
   */
  async unifiedSearch(dto: UnifiedSearchDto) {
    const { query, limit = 6 } = dto;

    const [properties, places] = await Promise.all([
      this.propertyRepository.searchPropertiesByTitle(query, limit),
      this.searchGooglePlaces(query, limit),
    ]);

    return { places, properties };
  }

  /**
   * Search Google Places Autocomplete API for location suggestions
   * Returns results matching the frontend destination object format:
   * { address, latitude, longitude, neLat, neLng, swLat, swLng, placeType }
   */
  private async searchGooglePlaces(query: string, limit: number = 6): Promise<any[]> {
    try {
      const apiKey = this.configService.get<string>('GOOGLE_PLACES_API_KEY');

      if (!apiKey) {
        console.warn('GOOGLE_PLACES_API_KEY not configured, skipping Google Places search');
        return [];
      }

      const response = await axios.get(
        'https://maps.googleapis.com/maps/api/place/autocomplete/json',
        {
          params: {
            input: query,
            key: apiKey,
            components: 'country:in',
            types: '(regions)',
            language: 'en',
          },
        },
      );

      if (response.data?.status !== 'OK' && response.data?.status !== 'ZERO_RESULTS') {
        console.error('Google Places API error:', response.data?.status, response.data?.error_message);
        return [];
      }

      const predictions = (response.data?.predictions || []).slice(0, limit);

      // Fetch place details for each prediction in parallel
      const enrichedPlaces = await Promise.all(
        predictions.map(async (prediction: any) => {
          const details = await this.getPlaceDetails(prediction.place_id, apiKey);
          return {
            type: 'place',
            placeId: prediction.place_id,
            address: prediction.structured_formatting?.main_text || prediction.description,
            description: prediction.description,
            latitude: details?.latitude || null,
            longitude: details?.longitude || null,
            neLat: details?.neLat || null,
            neLng: details?.neLng || null,
            swLat: details?.swLat || null,
            swLng: details?.swLng || null,
            placeType: details?.placeType || this.detectPlaceTypeFromTypes(prediction.types),
          };
        }),
      );

      return enrichedPlaces;
    } catch (error) {
      console.error('Google Places search failed:', error?.message);
      return [];
    }
  }

  /**
   * Fetch place details (coordinates, viewport bounds, address components) from Google Place Details API
   * Returns data in the same format the frontend expects for property search
   */
  private async getPlaceDetails(
    placeId: string,
    apiKey: string,
  ): Promise<{
    latitude: number;
    longitude: number;
    neLat: number;
    neLng: number;
    swLat: number;
    swLng: number;
    placeType: string;
  } | null> {
    try {
      const response = await axios.get(
        'https://maps.googleapis.com/maps/api/place/details/json',
        {
          params: {
            place_id: placeId,
            key: apiKey,
            fields: 'geometry,address_components,types,name',
            language: 'en',
          },
        },
      );

      if (response.data?.status !== 'OK') {
        return null;
      }

      const result = response.data?.result;

      // Coordinates
      const latitude = result?.geometry?.location?.lat || null;
      const longitude = result?.geometry?.location?.lng || null;

      // Viewport bounds (neLat, neLng, swLat, swLng)
      const neLat = result?.geometry?.viewport?.northeast?.lat || null;
      const neLng = result?.geometry?.viewport?.northeast?.lng || null;
      const swLat = result?.geometry?.viewport?.southwest?.lat || null;
      const swLng = result?.geometry?.viewport?.southwest?.lng || null;

      // Detect placeType from address_components & types
      const placeType = this.detectPlaceType(result);

      return { latitude, longitude, neLat, neLng, swLat, swLng, placeType };
    } catch (error) {
      console.error(`Failed to fetch place details for ${placeId}:`, error?.message);
      return null;
    }
  }

  /**
   * Detect place type from Google Place Details result (matches frontend detectPlaceType logic)
   */
  private detectPlaceType(details: any): string {
    if (!details) return 'locality';

    const types: string[] = details.types || [];
    const addressComponents = details.address_components || [];

    // Check if it's a country
    if (types.includes('country')) return 'country';

    // Check if it's a state
    if (types.includes('administrative_area_level_1')) return 'state';

    // Check if it's a district
    if (types.includes('administrative_area_level_2')) return 'district';

    // Check if it's a city/locality
    if (types.includes('locality')) return 'city';

    // Check if it's a sublocality
    if (types.includes('sublocality') || types.includes('sublocality_level_1')) return 'locality';

    // Check address_components for further classification
    const hasLocality = addressComponents.some((c: any) => c.types?.includes('locality'));
    const hasAdmin1 = addressComponents.some((c: any) => c.types?.includes('administrative_area_level_1'));

    if (hasLocality) return 'city';
    if (hasAdmin1) return 'state';

    return 'locality';
  }

  /**
   * Fallback: detect place type from prediction types array (when details are unavailable)
   */
  private detectPlaceTypeFromTypes(types: string[] = []): string {
    if (types.includes('country')) return 'country';
    if (types.includes('administrative_area_level_1')) return 'state';
    if (types.includes('administrative_area_level_2')) return 'district';
    if (types.includes('locality')) return 'city';
    if (types.includes('sublocality') || types.includes('sublocality_level_1')) return 'locality';
    return 'locality';
  }

  async updatePropertyGst(updatePropertyGstDto: UpdatePropertyGstDto, user: UserDocument) {
    const property = await this.propertyRepository.findOne({
      propertySerialId: updatePropertyGstDto.propertySerialId,
    });

    if (!property) {
      throw new BadRequestException('Property Not Found');
    }

    const isOwner = property.users?.some(
      (u) => u.userId?.toString() === user._id?.toString(),
    );
    if (!user.isAdmin && !isOwner) {
      throw new BadRequestException('You are not authorized to update GST settings for this property');
    }

    const updatePayload: any = {
      gstEnabled: updatePropertyGstDto.gstEnabled,
    };

    if (updatePropertyGstDto.gstEnabled) {
      updatePayload.gstDisplayMode = updatePropertyGstDto.gstDisplayMode ?? GstDisplayMode.EXCLUSIVE;
    }

    return await this.propertyRepository.findOneAndUpdate(
      { propertySerialId: updatePropertyGstDto.propertySerialId },
      { $set: updatePayload },
    );
  }
}
