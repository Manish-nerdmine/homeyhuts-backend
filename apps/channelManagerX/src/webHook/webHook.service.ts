import { Inject, Injectable } from '@nestjs/common';
import { ChannexEvent } from './contracts';
import {
  BOOKING_SERVICE,
  OtherOTASource,
  PROPERTY_SERVICE,
  sendResponse,
  UserSubTypeCode,
  extractPhoneDetails,
} from '@app/common';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { ChannelManagerService } from '../channelManager.service';
import { ObjectId } from 'mongodb';
import { ChannexSDKService } from '../channelManagerXSDK.service';
import dayjs from 'dayjs';

@Injectable()
export class WebHookService {
  constructor(
    @Inject(BOOKING_SERVICE)
    private readonly otherOtaBookingClient: ClientProxy,
    @Inject(PROPERTY_SERVICE)
    private readonly propertyClient: ClientProxy,
    private readonly channelManagerService: ChannelManagerService,
    private readonly channelManagerXSdk: ChannexSDKService,
  ) { }

  constructBookingData(bookingDetails, propertyInfo) {
    const phoneDetails = extractPhoneDetails(bookingDetails?.data?.data?.mainBooker?.phoneNumber);

    return {
      bookingContactDetail: {
        firstName: bookingDetails?.data?.data?.mainBooker?.firstName,
        lastName: bookingDetails?.data?.data?.mainBooker?.surname,
        countryCode: phoneDetails.countryCode,
        phone: phoneDetails.phone,
        email: bookingDetails?.data?.data?.mainBooker?.email,
      },
      guestDetails: {
        adult: bookingDetails?.data?.data?.occupancy?.adults,
        children: bookingDetails?.data?.data?.occupancy?.children,
        infants: bookingDetails?.data?.data?.occupancy?.babies,
        pets: bookingDetails?.data?.data?.occupancy?.pets,
      },
      priceDetails: {
        totalAmount: bookingDetails?.data?.data?.stayPrice?.amount,
        homeyhutsFees: 500,
        ownerPayout: 500,
      },
      source: OtherOTASource.OTHEROTA,
      userPayouts: [
        {
          userType: 'property_owner',
          amount: 500,
          percentage: null,
          isPaid: false,
          status: true,
          paidOn: null,
        },
      ],
      paidAmount: bookingDetails?.data?.data?.stayPrice?.amount,
      balanceAmount: 500,
      sourceBookingId: bookingDetails?.data?.data?.bookingNumber,
      propertyId: propertyInfo?.PropertyId,
      bookingStatus: 'success',
      checkInDate: bookingDetails?.data?.data?.period?.arrivalDate,
      checkOutDate: bookingDetails?.data?.data?.period?.departureDate,
    };
  }

  async createWebHook(data: ChannexEvent) {
    try {
      const handleBookingFeed = async (getBookingInfo) => {
        const rooms = getBookingInfo?.attributes?.rooms;

        if (!rooms || rooms.length === 0) return null;

        // Acknowledge the webhook once for the entire booking
        await this.channelManagerXSdk.acknowledgeWebhookBooking(getBookingInfo?.id);

        // Process each room separately
        for (const roomData of rooms) {
          if (!roomData?.room_type_id) continue;

          const getChannexProperty = await this.channelManagerService.getChannexProperty(
            getBookingInfo?.attributes?.property_id,
            roomData?.room_type_id,
          );

          const getHHPorpertyDetail = await lastValueFrom(
            this.propertyClient.send('bookingPropertyId', getChannexProperty?.hhpropertySerialId),
          );

          switch (getBookingInfo?.attributes?.status) {
            case 'new':
              const newBookingPhoneDetails = extractPhoneDetails(getBookingInfo?.attributes?.customer?.phone);

              await lastValueFrom(
                this.otherOtaBookingClient.send('createBookingFromCM', {
                  bookingContactDetail: {
                    firstName: getBookingInfo?.attributes?.customer?.name,
                    lastName: getBookingInfo?.attributes?.customer?.surname,
                    countryCode: newBookingPhoneDetails.countryCode,
                    phone: newBookingPhoneDetails.phone,
                    email: getBookingInfo?.attributes?.customer?.mail,
                  },
                  guestDetails: {
                    adult: getBookingInfo?.attributes?.occupancy?.adults,
                    children: getBookingInfo?.attributes?.occupancy?.children,
                    infants: getBookingInfo?.attributes?.occupancy?.infants,
                    pets: getBookingInfo?.attributes?.occupancy?.pets || 0,
                  },
                  priceDetails: {
                    totalAmount: Number(roomData?.amount),
                    homeyhutsFees: 1,
                    ownerPayout: 1,
                  },
                  source: getBookingInfo?.attributes?.ota_name,
                  userPayouts: [
                    {
                      userType: 'property_owner',
                      amount: 1,
                      percentage: null,
                      isPaid: false,
                      status: true,
                      paidOn: null,
                      userId: getHHPorpertyDetail?.users.find(
                        (user) => user.role === UserSubTypeCode.PROPERTY_OWNER,
                      )?.userId,
                    },
                  ],
                  paidAmount: Number(roomData?.amount),
                  balanceAmount: 0,
                  sourceBookingId: `${getBookingInfo?.attributes?.unique_id}-${roomData?.room_type_id}`,
                  channelManagerBookingId: `${getBookingInfo?.attributes?.booking_id}-${roomData?.room_type_id}`,
                  propertyId: new ObjectId(getChannexProperty?.hhPropertyId),
                  bookingStatus: 'success',
                  checkInDate: roomData?.checkin_date,
                  checkOutDate: roomData?.checkout_date,
                }),
              );
              break;

            case 'cancelled':
              await lastValueFrom(
                this.otherOtaBookingClient.send('cancelBookingFromCM', {
                  dates: [
                    roomData?.checkin_date,
                    dayjs(roomData?.checkout_date).subtract(1, 'day').format('YYYY-MM-DD'),
                  ],
                  propertyId: getChannexProperty?.hhPropertyId,
                  bookingId: `${getBookingInfo?.attributes?.booking_id}-${roomData?.room_type_id}`,
                  legacyBookingId: getBookingInfo?.attributes?.booking_id,
                }),
              );
              break;

            case 'modified':
              const modifiedBookingPhoneDetails = extractPhoneDetails(getBookingInfo?.attributes?.customer?.phone);

              await lastValueFrom(
                this.otherOtaBookingClient.send('updateBookingFromCM', {
                  sourceBookingId: `${getBookingInfo?.attributes?.unique_id}-${roomData?.room_type_id}`,
                  legacySourceBookingId: getBookingInfo?.attributes?.unique_id,
                  bookingContactDetail: {
                    firstName: getBookingInfo?.attributes?.customer?.name,
                    lastName: getBookingInfo?.attributes?.customer?.surname,
                    countryCode: modifiedBookingPhoneDetails.countryCode,
                    phone: modifiedBookingPhoneDetails.phone,
                    email: getBookingInfo?.attributes?.customer?.mail,
                  },
                  guestDetails: {
                    adult: getBookingInfo?.attributes?.occupancy?.adults,
                    children: getBookingInfo?.attributes?.occupancy?.children,
                    infants: getBookingInfo?.attributes?.occupancy?.infants,
                    pets: getBookingInfo?.attributes?.occupancy?.pets || 0,
                  },
                  priceDetails: {
                    totalAmount: Number(roomData?.amount),
                    homeyhutsFees: 1,
                    ownerPayout: 1,
                  },
                  source: getBookingInfo?.attributes?.ota_name,
                  userPayouts: [
                    {
                      userType: 'property_owner',
                      amount: 1,
                      percentage: null,
                      isPaid: false,
                      status: true,
                      paidOn: null,
                      userId: getHHPorpertyDetail?.users.find(
                        (user) => user.role === UserSubTypeCode.PROPERTY_OWNER,
                      )?.userId,
                    },
                  ],
                  paidAmount: Number(roomData?.amount),
                  balanceAmount: 0,
                  channelManagerBookingId: `${getBookingInfo?.attributes?.booking_id}-${roomData?.room_type_id}`,
                  legacyChannelManagerBookingId: getBookingInfo?.attributes?.booking_id,
                  propertyId: new ObjectId(getChannexProperty?.hhPropertyId),
                  bookingStatus: 'success',
                  checkInDate: roomData?.checkin_date,
                  checkOutDate: roomData?.checkout_date,
                }),
              );
              break;

            default:
              // Handle any other status or undefined status
              console.log(`Unhandled booking status: ${getBookingInfo?.attributes?.status}`);
              break;
          }
        }
      };

      const bookingFeeds = await this.channelManagerXSdk.fetchBookingFeed();

      if (data?.payload?.property_id) {
        await this.channelManagerService.createWebhookLog({
          channexPropertyId: data?.payload?.property_id,
          request: data,
          response: bookingFeeds,
        });
      }

      await Promise.all(bookingFeeds?.map(async (el) => await handleBookingFeed(el)));
    } catch (error) {
      console.log(error);
    }

    return sendResponse('Successfully processed webhook', {
      status_code: 200,
      body: {
        success: true,
      },
    });
  }
}
