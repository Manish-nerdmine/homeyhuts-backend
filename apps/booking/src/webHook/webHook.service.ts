import {
  BookingStatus,
  PROPERTY_SERVICE,
  AUTH_SERVICE,
  PaymentType,
  NOTIFICATIONS_SERVICE,
  convertToIST,
  BlockType,
  countDaysBetweenDates,
  whatsappTemplates,
  SECHEDULE_SERVICE,
  PaymentStatus,
  PaymentLinkStatus,
  PdfType,
  generateRandomString,
  BookingType,
  CHANNEL_MANAGER_SERVICE_X,
  getSpecificDates,
  BookingActivityLogSchema,
} from '@app/common';
import dayjs from 'dayjs';
import { lastValueFrom } from 'rxjs';
import { timeout } from 'rxjs/operators';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';

import { BookingService } from '../booking.service';
import { BookingRefundService } from '../bookingRefund/bookingRefund.service';
import { BookingPaymentTimelineService } from '../bookingPaymentTimeline/paymentTimeline.service';
import { BookingPaymentLinkService } from '../bookingPaymentLink/bookingPaymentLink.service';
import { BookingActivityLogService } from '../bookingActivityLog/bookingActivityLog.service';
import { DbLogService } from '../dbLog/dbLog.service';
import { Types } from 'mongoose';
import { emitPropertyActivityLog } from '../utils/logging.utils';
import { AnalyticsEventService } from '../analytics/analytics-event.service';
import { AnalyticsEventDto } from '../analytics/dto/analytics-event.dto';
import cluster from 'ioredis/built/cluster';

@Injectable()
export class WebHookService {
  private readonly logger = new Logger(WebHookService.name);

  constructor(
    @Inject(PROPERTY_SERVICE)
    private readonly propertyClient: ClientProxy,
    @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
    @Inject(CHANNEL_MANAGER_SERVICE_X)
    private readonly channelManagerXClient: ClientProxy,
    private readonly bookingService: BookingService,
    private readonly bookingPaymentLinkService: BookingPaymentLinkService,
    private readonly bookingPaymentTimelineService: BookingPaymentTimelineService,
    private readonly bookingRefundService: BookingRefundService,
    private readonly razorpayService: RazorpayService,
    private readonly configService: ConfigService,
    private readonly bookingActivityLogService: BookingActivityLogService,
    private readonly dbLogService: DbLogService,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(SECHEDULE_SERVICE) private readonly secheduleService: ClientProxy,
    private readonly analyticsEventService: AnalyticsEventService,
  ) { }

  private async generateFormattedDateRanges(
    dates: string[],
    propertyId: string,
    availability: number,
  ) {
    let channexPropertyDetail;
    const maxAttempts = 3;
    const retryDelayMs = 200;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        channexPropertyDetail = await lastValueFrom(
          this.channelManagerXClient.send('getChannexPropertyDetail', propertyId).pipe(timeout(5000)),
        );
        break;
      } catch (error) {
        const shouldRetry = attempt < maxAttempts;

        if (!shouldRetry) {
          this.dbLogService.save(
            85,
            'Error fetching Channex property details after retries',
            {
              propertyId,
              attempt,
              maxAttempts,
              retryDelayMs,
              error: error?.message,
            },
          );
          break;
        }

        this.dbLogService.save(
          99,
          'Retrying Channex property detail fetch',
          {
            propertyId,
            attempt,
            maxAttempts,
            retryDelayMs,
            error: error?.message,
          },
        );

        await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
      }
    }

    if (channexPropertyDetail) {
      return {
        values: dates.map((dateStr) => {
          const date = new Date(dateStr);

          if (isNaN(date.getTime())) {
            throw new BadRequestException(`Invalid date format: ${dateStr}`);
          }

          return {
            availability: availability,
            date: dateStr,
            property_id: channexPropertyDetail?.channexPropertyId,
            room_type_id: channexPropertyDetail?.roomTypeId,
          };
        }),
      };
    }
    return { values: [] };
  }

  /**
   * Process incoming Razorpay webhooks with distributed locking.
   * Uses Redlock to prevent race conditions when same webhook is received multiple times.
   */
  async createWebHook(data: any) {
    const bookingId =
      data?.payload?.payment?.entity?.notes?.bookingId ||
      data?.payload?.payment_link?.entity?.notes?.bookingId;

    this.dbLogService.save(
      106,
      'Webhook received',
      { userId: data?.entity?.notes?.userid },
      { bookingId, eventType: data?.event },
    );

    try {
      const getBookingId = await this.bookingService.getBookingDetailsByBookingId(bookingId);

      this.dbLogService.save(111, 'Retrieved booking details', { bookingId }, { bookingId });

      if (!getBookingId) {
        // Log booking not found
        return {
          status: 'success',
          message: 'Booking not found',
        };
      }

      // Add Data in Payment History
      await this.bookingPaymentTimelineService.createBookingPaymentTimeline({
        paymentId: data?.payload?.payment?.entity?.id,
        paymentStatus: data?.payload?.payment?.entity?.status,
        paymentData: data,
        orderId: getBookingId?._id,
      });
      this.dbLogService.save(
        181,
        'Payment timeline created',
        { event: data.event },
        { bookingId, eventType: data.event },
      );
      switch (data.event) {
        case 'payment.authorized':
          this.dbLogService.save(184, 'Processing payment.authorized event', null, {
            bookingId,
            eventType: 'payment.authorized',
          });

          // Track webhook received timestamp
          await this.bookingService.updateBooking(getBookingId?._id, {
            webhookReceivedAt: new Date(),
          });

          if (
            (getBookingId?.bookingStatus === BookingStatus.SUCCESS &&
              getBookingId?.paymentId === data?.payload?.payment?.entity?.id) ||
            (getBookingId?.bookingStatus === BookingStatus.CANCELLED &&
              getBookingId?.paymentId === data?.payload?.payment?.entity?.id)
          ) {
            break;
          }

          // send mail to guest for Booking confirmation
          const bookingDetail = await this.bookingService.getBookingInfo(
            (getBookingId?._id).toString(),
          );
          this.dbLogService.save(
            201,
            'Booking details fetched',
            { bookingDetail: bookingDetail?._id },
            { bookingId },
          );

          //property Details
          const contextDatas = this.propertyClient.send(
            'getPropertySerialId',
            bookingDetail?.propertyId,
          );
          const propertyDetail = await lastValueFrom(contextDatas);
          this.dbLogService.save(
            212,
            'Property details received from property service',
            { propertyId: propertyDetail?._id },
            { bookingId, propertyId: propertyDetail?._id?.toString() },
          );

          let blockBookedDate;
          this.dbLogService.save(
            217,
            'Checking booking type',
            { bookingType: getBookingId?.bookingType },
            { bookingId },
          );
          if (getBookingId?.bookingType === BookingType.REQUESTED_BOOKING) {
            this.dbLogService.save(
              219,
              'Processing REQUESTED_BOOKING type',
              { bookingType: getBookingId?.bookingType },
              { bookingId },
            );
            this.dbLogService.save(220, 'Starting booking update', null, { bookingId });
            await this.bookingService.updateBooking(getBookingId?._id, {
              bookingStatus: BookingStatus.CREATED,
              ConfirmationPipeline: [
                {
                  requestStatus: 'PENDING',
                  requested: 'HH',
                  createdAt: new Date(),
                  createdBy: null,
                  updatedAt: new Date(),
                  updatedBy: null,
                },
              ],
              paymentStatus: data?.payload?.payment?.entity?.status,
              paymentData: data,
              bookingDate: new Date(),
              paymentId: data?.payload?.payment?.entity?.id,
              paymentMode: data?.payload?.payment?.entity?.method,
              paymentType: PaymentType.RAZORPAY,
            });
            this.dbLogService.save(241, 'Booking updated successfully', null, { bookingId });
            const contextData = this.propertyClient.send('blockBookingDate', {
              blockType: BlockType.BOOKING_REQUEST,
              reason: 'Booked Request',
              startDate: getBookingId?.checkInDate,
              endDate: getBookingId?.checkOutDate,
              propertyId: getBookingId?.propertyId,
              bookingId: getBookingId?._id,
            });
            blockBookedDate = await lastValueFrom(contextData);
            this.dbLogService.save(252, 'Block date result', { blockBookedDate }, { bookingId });

            try {
              await this.sendBookingRequestNotification(bookingDetail, propertyDetail);
              this.dbLogService.save(258, 'Notification sent successfully', null, { bookingId });
            } catch (err) {
              this.dbLogService.save(
                261,
                'Notification send failed',
                { error: err?.message },
                { bookingId },
              );
            }

            try {
              this.dbLogService.save(266, 'Cluster logic start', null, { bookingId });
              const clusterMappings = await lastValueFrom(
                this.propertyClient.send('getClusterAndMappings', propertyDetail?._id),
              );

              const cluster = await lastValueFrom(
                this.propertyClient.send('getPropertyCluster', { propertyId: propertyDetail?._id }),
              );
              const isParent = cluster?.propertyIds?.find(
                (item) => item.hhPropertyId.toString() === propertyDetail?._id.toString(),
              );
              const blockReason = isParent ? 'Parent Property Blocked' : 'Child Property Blocked';

              const processedProperties = new Set();

              if (clusterMappings && clusterMappings?.affectProperty?.length > 0) {
                this.dbLogService.save(
                  280,
                  'Cluster logic found - blocking affected properties',
                  { affectPropertyCount: clusterMappings?.affectProperty?.length },
                  { bookingId },
                );
                const { triggerProperty } = clusterMappings;
                const propertiesToUpdate = new Set();

                if (!processedProperties.has(triggerProperty?.hhPropertyId.toString())) {
                  processedProperties.add(triggerProperty?.hhPropertyId.toString());
                  propertiesToUpdate.add(triggerProperty?.hhPropertyId.toString());
                }

                // Process affected properties
                const blockDatePromises = [];
                for (const affectProperty of clusterMappings?.affectProperty || []) {
                  if (!processedProperties.has(affectProperty?.hhPropertyId.toString())) {
                    processedProperties.add(affectProperty?.hhPropertyId.toString());
                    propertiesToUpdate.add(affectProperty?.hhPropertyId.toString());

                    const generateBlockId = generateRandomString(5);

                    const channelManagerBlockStartDate = dayjs(bookingDetail?.checkInDate)
                      .startOf('day')
                      .toDate();
                    const channelManagerBlockEndDate = dayjs(bookingDetail?.checkOutDate)
                      .startOf('day')
                      .toDate();

                    const contextData = this.propertyClient.send('blockDateForChannelManager', {
                      blockType: BlockType.BLOCK,
                      reason: blockReason,
                      startDate: channelManagerBlockStartDate,
                      endDate: channelManagerBlockEndDate,
                      propertyId: affectProperty?.hhPropertyId,
                      blockId: generateBlockId,
                    });

                    blockDatePromises.push(lastValueFrom(contextData));
                  }
                }

                // Wait for all block date promises to resolve
                await Promise.all(blockDatePromises);

                // Fetch property details and send hhAvailability for all properties in one go
                const formattedDateRangesArray = [];
                const propertyDetailsPromises = Array.from(propertiesToUpdate).map(
                  async (propertyId) => {
                    const propertyDetail = await lastValueFrom(
                      this.propertyClient.send('getPropertySerialId', propertyId),
                    );

                    const dates2 = getSpecificDates(
                      dayjs(bookingDetail?.checkInDate).format('YYYY-MM-DD'),
                      dayjs(bookingDetail?.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD'),
                      [
                        'monday',
                        'tuesday',
                        'wednesday',
                        'thursday',
                        'friday',
                        'saturday',
                        'sunday',
                      ],
                    );

                    if (!dates2 || dates2.length === 0) {
                      this.dbLogService.save(
                        323,
                        'getSpecificDates returned empty — Channex sync skipped for property',
                        {
                          propertyId: propertyDetail?._id,
                          rawCheckIn: bookingDetail?.checkInDate,
                          rawCheckOut: bookingDetail?.checkOutDate,
                          formattedCheckIn: dayjs(bookingDetail?.checkInDate).format('YYYY-MM-DD'),
                          formattedCheckOut: dayjs(bookingDetail?.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD'),
                        },
                        { bookingId },
                      );
                      return;
                    }

                    const formattedDateRanges = await this.generateFormattedDateRanges(
                      dates2,
                      propertyDetail?._id,
                      0,
                    );

                    formattedDateRangesArray.push(...formattedDateRanges.values);
                  },
                );

                // Wait for all property details promises to resolve
                await Promise.all(propertyDetailsPromises);

                if (formattedDateRangesArray?.length > 0) {
                  try {
                    const channexResponse = await lastValueFrom(
                      this.channelManagerXClient.send('hhAvailability', {
                        values: formattedDateRangesArray,
                        bookingId: bookingId,
                      }),
                    );
                  } catch (channexError) {
                    this.dbLogService.save(
                      363,
                      'Channex hhAvailability error (REQUESTED_BOOKING cluster)',
                      { error: channexError?.message },
                      { bookingId },
                    );
                  }
                }
                this.dbLogService.save(
                  310,
                  'Cluster logic complete - end',
                  { propertiesUpdated: formattedDateRangesArray?.length },
                  { bookingId },
                );
              } else {
                this.dbLogService.save(
                  370,
                  'No cluster mappings found - processing single property',
                  null,
                  { bookingId },
                );
                const dates2 = getSpecificDates(
                  dayjs(bookingDetail?.checkInDate).format('YYYY-MM-DD'),
                  dayjs(bookingDetail?.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD'),
                  ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
                );
                if (!dates2 || dates2.length === 0) {
                  this.dbLogService.save(
                    364,
                    'getSpecificDates returned empty (REQUESTED_BOOKING no-cluster)',
                    {
                      rawCheckIn: bookingDetail?.checkInDate,
                      rawCheckOut: bookingDetail?.checkOutDate,
                      formattedCheckIn: dayjs(bookingDetail?.checkInDate).format('YYYY-MM-DD'),
                      formattedCheckOut: dayjs(bookingDetail?.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD'),
                    },
                    { bookingId },
                  );
                }
                const formattedDateRanges = await this.generateFormattedDateRanges(
                  dates2,
                  propertyDetail?._id,
                  0,
                );
                this.dbLogService.save(
                  381,
                  'Formatted date ranges generated',
                  { dateRangesCount: formattedDateRanges?.values?.length },
                  { bookingId },
                );
                try {
                  const BlockcontextData = this.propertyClient.send('blockBookingDate', {
                    blockType: BlockType.BOOKING_REQUEST,
                    reason: 'Booking Request',
                    startDate: bookingDetail?.checkInDate,
                    endDate: bookingDetail?.checkOutDate,
                    propertyId: bookingDetail?.propertyId,
                    bookingId: bookingDetail?._id,
                  });
                  await lastValueFrom(BlockcontextData);
                  this.dbLogService.save(
                    393,
                    'Block date for HomeyHuts created',
                    { blockType: BlockType.BOOKING_REQUEST },
                    { bookingId },
                  );
                } catch (error) { }

                if (formattedDateRanges?.values?.length > 0) {
                  this.dbLogService.save(
                    343,
                    'Formatted date ranges for Channex',
                    { valuesCount: formattedDateRanges?.values?.length },
                    { bookingId },
                  );
                  try {
                    const channexResponse = await lastValueFrom(
                      this.channelManagerXClient.send('hhAvailability', {
                        ...formattedDateRanges,
                        bookingId: bookingId,
                      }),
                    );
                  } catch (channexError) { }
                } else {
                  this.dbLogService.save(
                    344,
                    'Channex sync skipped — empty payload (REQUESTED_BOOKING no-cluster)',
                    { propertyId: propertyDetail?._id, dates2Length: dates2?.length },
                    { bookingId },
                  );
                  this.logger.warn(`[CHANNEX] Sync skipped for booking ${bookingId} — formattedDateRanges empty. Property: ${propertyDetail?._id}`);
                }
              }
            } catch (err) { }

            return {
              status: 'success',
              message: 'Webhook received successfully',
            };
          }

          if (getBookingId?.bookingType !== BookingType.REQUESTED_BOOKING) {
            this.dbLogService.save(
              429,
              'Block date for HomeyHuts created',
              { blockType: BlockType.BOOKING },
              { bookingId },
            );
            const contextData = this.propertyClient.send('blockBookingDate', {
              blockType: BlockType.BOOKING,
              reason: 'Booked',
              startDate: getBookingId?.checkInDate,
              endDate: getBookingId?.checkOutDate,
              propertyId: getBookingId?.propertyId,
              bookingId: getBookingId?._id,
            });
            blockBookedDate = await lastValueFrom(contextData);
            this.dbLogService.save(
              440,
              'Block date for HomeyHuts created',
              { blockType: BlockType.BOOKING, result: blockBookedDate },
              { bookingId },
            );
          }

          // If we found any blockdate then refund the Amount
          if (blockBookedDate === false) {
            // Log date overlap detected

            const createRefund = await this.razorpayService.createRefund(
              data?.payload?.payment?.entity?.id,
              Number(getBookingId?.bookingAmount),
              { bookingId: String(getBookingId?._id) },
            );

            await this.bookingRefundService.createBookingRefund({
              paymentId: data?.payload?.payment?.entity?.id,
              refundData: createRefund,
              refundStatus: createRefund?.status,
              bookingId: getBookingId?._id,
            });

            await this.bookingService.updateBooking(getBookingId?._id, {
              bookingStatus: BookingStatus.CANCELLED,
              refundData: createRefund,
              cancellationDetail: {
                reason: 'BlockDate Overlapping',
                totalPaidAmount: getBookingId?.bookingAmount,
                refundAmount: getBookingId?.bookingAmount,
                cancellationId: 0,
                cancellationReceiptId: '',
                cancellationType: '',
                cancellationPolicy: '',
                cancellationPolicyType: '',
                cancellationPriceDetails: getBookingId?.bookingAmount,
                cancellationDate: new Date(),
                userId: getBookingId?.userId,
                earningPayoutDetails: getBookingId?.earningPayoutDetails,
              },
              paymentData: data,
              paymentId: data?.payload?.payment?.entity?.id,
              paymentMode: data?.payload?.payment?.entity?.method,
              paymentType: PaymentType.RAZORPAY,
            });

            // Log refund initiate
          } else {
            await this.bookingService.updateBooking(getBookingId?._id, {
              bookingStatus: BookingStatus.SUCCESS,
              paymentStatus: data?.payload?.payment?.entity?.status,
              paymentData: data,
              bookingDate: new Date(),
              paymentId: data?.payload?.payment?.entity?.id,
              paymentMode: data?.payload?.payment?.entity?.method,
              paymentType: PaymentType.RAZORPAY,
              datesBlocked: true,
            });

            await this.bookingService.cancelPaymentLinkIfOverlapBlocks({
              checkInDate: String(getBookingId.checkInDate),
              checkOutDate: String(getBookingId.checkOutDate),
              propertyId: String(getBookingId.propertyId),
            });
            await this.bookingService.getConfirmedBookingConfirmedPipleLine(
              getBookingId?.bookingId,
            );
          }

          //  Send Data to Channel Manager
          this.dbLogService.save(445, 'Cluster fetch for HomeyHuts', {
            bookingId,
            propertyId: propertyDetail?._id,
          });
          try {
            const clusterMappings = await lastValueFrom(
              this.propertyClient.send('getClusterAndMappings', propertyDetail?._id),
            );
            this.dbLogService.save(514, 'Cluster fetch for HomeyHuts', {
              bookingId,
              propertyId: propertyDetail?._id,
              result: clusterMappings,
            });

            const processedProperties = new Set();

            if (clusterMappings && clusterMappings?.affectProperty?.length > 0) {
              const { triggerProperty } = clusterMappings;
              const propertiesToUpdate = new Set();

              if (!processedProperties.has(triggerProperty?.hhPropertyId.toString())) {
                processedProperties.add(triggerProperty?.hhPropertyId.toString());
                propertiesToUpdate.add(triggerProperty?.hhPropertyId.toString());
              }

              // Process affected properties
              const blockDatePromises = [];
              for (const affectProperty of clusterMappings?.affectProperty || []) {
                if (!processedProperties.has(affectProperty?.hhPropertyId.toString())) {
                  processedProperties.add(affectProperty?.hhPropertyId.toString());
                  propertiesToUpdate.add(affectProperty?.hhPropertyId.toString());

                  const generateBlockId = generateRandomString(5);

                  // Log Activity
                  emitPropertyActivityLog(this.propertyClient, {
                    propertyId: propertyDetail?._id,
                    user: {
                      source: 'System',
                    },
                    eventType: 'booking', // Or other appropriate event
                    source: 'booking_webhook',
                    changes: {
                      bookingId: getBookingId?.formattedBookingId,
                      checkInDate: getBookingId?.checkInDate,
                      checkOutDate: getBookingId?.checkOutDate,
                      source: 'Homeyhuts',
                      blockType: BlockType.BOOKING,
                      reason: 'Blocked due to booking on a related property',
                    },
                    description: `Booking Webhook processed for ${bookingId}, blocking related properties.`,
                  });

                  const channelManagerBlockStartDate = dayjs(bookingDetail?.checkInDate)
                    .startOf('day')
                    .toDate();
                  const channelManagerBlockEndDate = dayjs(bookingDetail?.checkOutDate)
                    .startOf('day')
                    .toDate();

                     const isParent = clusterMappings?.propertyIds?.find(
                (item) => item.hhPropertyId.toString() === propertyDetail?._id.toString(),
              );
              const blockReason = isParent ? 'Parent Property Blocked' : 'Child Property Blocked';

                  const contextData = this.propertyClient.send('blockDateForChannelManager', {
                    blockType: BlockType.BLOCK,
                    reason: blockReason,
                    startDate: channelManagerBlockStartDate,
                    endDate: channelManagerBlockEndDate,
                    propertyId: affectProperty?.hhPropertyId,
                    blockId: generateBlockId,
                  });
                  this.dbLogService.save(
                    572,
                    'Block date for HomeyHuts',
                    {
                      blockType: BlockType.BLOCK,
                      reason: blockReason,
                      startDate: channelManagerBlockStartDate,
                      endDate: channelManagerBlockEndDate,
                      propertyId: affectProperty?.hhPropertyId,
                      blockId: generateBlockId,
                    },
                    { bookingId },
                  );

                  blockDatePromises.push(lastValueFrom(contextData));
                }
              }

              // Wait for all block date promises to resolve
              await Promise.all(blockDatePromises);

              // Fetch property details and send hhAvailability for all properties in one go
              const formattedDateRangesArray = [];
              const propertyDetailsPromises = Array.from(propertiesToUpdate).map(
                async (propertyId) => {
                  const propertyDetail = await lastValueFrom(
                    this.propertyClient.send('getPropertySerialId', propertyId),
                  );

                  const dates2 = getSpecificDates(
                    dayjs(bookingDetail?.checkInDate).format('YYYY-MM-DD'),
                    dayjs(bookingDetail?.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD'),
                    ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
                  );

                  if (!dates2 || dates2.length === 0) {
                    this.dbLogService.save(
                      645,
                      'getSpecificDates returned empty — skipping property in cluster sync',
                      {
                        propertyId: propertyDetail?._id,
                        rawCheckIn: bookingDetail?.checkInDate,
                        rawCheckOut: bookingDetail?.checkOutDate,
                        formattedCheckIn: dayjs(bookingDetail?.checkInDate).format('YYYY-MM-DD'),
                        formattedCheckOut: dayjs(bookingDetail?.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD'),
                      },
                      { bookingId },
                    );
                    return;
                  }

                  const formattedDateRanges = await this.generateFormattedDateRanges(
                    dates2,
                    propertyDetail?._id,
                    0,
                  );
                  this.dbLogService.save(603, 'Formatted date ranges for HomeyHuts', {
                    bookingId,
                    propertyId: propertyDetail?._id,
                    result: formattedDateRanges,
                  });

                  formattedDateRangesArray.push(...formattedDateRanges.values);
                },
              );

              // Wait for all property details promises to resolve
              await Promise.all(propertyDetailsPromises);

              if (formattedDateRangesArray?.length > 0) {
                this.dbLogService.save(614, 'Channex sync for HomeyHuts', {
                  bookingId,
                  propertyId: propertyDetail?._id,
                  payloadSize: formattedDateRangesArray.length,
                  properties: propertiesToUpdate.size,
                });
                try {
                  const channexResponse = await lastValueFrom(
                    this.channelManagerXClient.send('hhAvailability', {
                      values: formattedDateRangesArray,
                      bookingId: bookingId,
                    }),
                  );
                  this.dbLogService.save(623, 'Channex sync for HomeyHuts', {
                    bookingId,
                    propertyId: propertyDetail?._id,
                    payloadSize: formattedDateRangesArray.length,
                  });
                } catch (channexError) {
                  this.dbLogService.save(625, 'Channex sync for HomeyHuts', {
                    bookingId,
                    propertyId: propertyDetail?._id,
                    error: channexError.message,
                  });
                }
              }
            } else {
              this.dbLogService.save(626, 'Cluster fetch for HomeyHuts', {
                bookingId,
                propertyId: propertyDetail?._id,
              });
              const dates2 = getSpecificDates(
                dayjs(bookingDetail?.checkInDate).format('YYYY-MM-DD'),
                dayjs(bookingDetail?.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD'),
                ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
              );
              if (!dates2 || dates2.length === 0) {
                this.dbLogService.save(
                  700,
                  'getSpecificDates returned empty (normal booking no-cluster)',
                  {
                    rawCheckIn: bookingDetail?.checkInDate,
                    rawCheckOut: bookingDetail?.checkOutDate,
                    formattedCheckIn: dayjs(bookingDetail?.checkInDate).format('YYYY-MM-DD'),
                    formattedCheckOut: dayjs(bookingDetail?.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD'),
                  },
                  { bookingId },
                );
              }
              const formattedDateRanges = await this.generateFormattedDateRanges(
                dates2,
                propertyDetail?._id,
                0,
              );

              try {
                const BlockcontextData = this.propertyClient.send('blockBookingDate', {
                  blockType: BlockType.BOOKING,
                  reason: 'Booked',
                  startDate: bookingDetail?.checkInDate,
                  endDate: bookingDetail?.checkOutDate,
                  propertyId: bookingDetail?.propertyId,
                  bookingId: bookingDetail?._id,
                });
                await lastValueFrom(BlockcontextData);
              } catch (error) { }

              // Log successful date block

              this.dbLogService.save(
                661,
                'Formatted date ranges for normal booking',
                { dateRangesCount: formattedDateRanges?.values?.length },
                { bookingId },
              );

              if (formattedDateRanges?.values?.length > 0) {
                try {
                  this.dbLogService.save(666, 'Starting Channex availability sync call', null, {
                    bookingId,
                  });
                  const channexResponse = await lastValueFrom(
                    this.channelManagerXClient.send('hhAvailability', {
                      ...formattedDateRanges,
                      bookingId: bookingId,
                    }),
                  );
                  this.dbLogService.save(
                    670,
                    'Channex sync completed',
                    { channexResponse },
                    { bookingId },
                  );
                } catch (channexError) {
                  this.dbLogService.save(
                    673,
                    'Channex sync error',
                    { error: channexError?.message },
                    { bookingId },
                  );
                }
              } else {
                this.dbLogService.save(
                  674,
                  'Channex sync skipped — empty payload (normal booking no-cluster)',
                  { propertyId: propertyDetail?._id, dates2Length: dates2?.length },
                  { bookingId },
                );
                this.logger.warn(`[CHANNEX] Sync skipped for booking ${bookingId} — formattedDateRanges empty. Property: ${propertyDetail?._id}`);
              }
            }
          } catch (err) {
            this.dbLogService.save(585, 'Cluster process error, executing ultimate fallback', { error: err?.message }, { bookingId });
            this.logger.error(`Critical error in webhook cluster processing for booking ${bookingId}: ${err?.message}`, err?.stack);

            // ULTIMATE FALLBACK: If everything above crashes, attempt to block dates for the main property natively
            try {
              const dates2 = getSpecificDates(
                dayjs(bookingDetail?.checkInDate).format('YYYY-MM-DD'),
                dayjs(bookingDetail?.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD'),
                ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
              );
              if (!dates2 || dates2.length === 0) {
                this.dbLogService.save(
                  803,
                  'getSpecificDates returned empty in ultimate fallback',
                  {
                    rawCheckIn: bookingDetail?.checkInDate,
                    rawCheckOut: bookingDetail?.checkOutDate,
                    formattedCheckIn: dayjs(bookingDetail?.checkInDate).format('YYYY-MM-DD'),
                    formattedCheckOut: dayjs(bookingDetail?.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD'),
                  },
                  { bookingId },
                );
              }
              const formattedDateRanges = await this.generateFormattedDateRanges(
                dates2,
                propertyDetail?._id,
                0,
              );

              // 1. Block Homehuts Date
              try {
                await lastValueFrom(this.propertyClient.send('blockBookingDate', {
                  blockType: BlockType.BOOKING,
                  reason: 'Booked (Fallback)',
                  startDate: bookingDetail?.checkInDate,
                  endDate: bookingDetail?.checkOutDate,
                  propertyId: bookingDetail?.propertyId,
                  bookingId: bookingDetail?._id,
                }));
              } catch (e) { }

              // 2. Channex Sync
              if (formattedDateRanges?.values?.length > 0) {
                try {
                  await lastValueFrom(
                    this.channelManagerXClient.send('hhAvailability', { ...formattedDateRanges, bookingId: bookingId }),
                  );
                } catch (channexError) {
                  this.logger.error(`Fatal Fallback Channex sync error: ${channexError?.message}`);
                  // Alert the team
                  try {
                    this.notificationService.send('triggerActivity', {
                      activity: 'OWNER_BOOKING_WHATAPP_NOTIFICATION',
                      context: {
                        toAdminWANumber: this.configService.get('ADMIN_NUMBER'),
                        toGuestWANumber: this.configService.get('SALES_PERSON_4'),
                        template: {
                          name: 'booking_alert',
                          language: { code: 'en' },
                          components: [{ type: 'body', parameters: [{ type: 'text', text: `CRITICAL Channex Sync Failed on Fallback for Booking ${bookingId}. Property ID: ${propertyDetail?.title}` }] }]
                        }
                      }
                    }).subscribe();
                  } catch (e) { }
                }
              }
            } catch (fallbackErr) {
              this.logger.error(`FATAL: Ultimate fallback also failed for booking ${bookingId}: ${fallbackErr?.message}`);
            }
          }

          this.dbLogService.save(
            685,
            'Normal HH booking cluster process and channex sync completed, Starting notifications',
            null,
            { bookingId },
          );

          // Track that channel manager sync completed
          try {
            await this.bookingService.updateBooking(getBookingId?._id, {
              channelManagerSynced: true,
            });
          } catch (syncTrackErr) {
            this.logger.warn(`[BOOKING_ALERT] Failed to track channelManagerSynced for booking ${bookingId}`);
          }

          // Send email notifications
          try {
            this.dbLogService.save(688, 'Notifications started for normal HH booking', null, {
              bookingId,
            });
            await this.sendBookingConfirmationEmails(bookingDetail, propertyDetail);
            this.dbLogService.save(690, 'Notifications sent for normal HH booking', null, {
              bookingId,
            });

            // Track that notifications were sent successfully
            await this.bookingService.updateBooking(getBookingId?._id, {
              notificationsSent: true,
            });
          } catch (error) {
            this.dbLogService.save(
              597,
              'Notifications failed for normal HH booking',
              { error: error?.message },
              { bookingId },
            );
          }
          this.dbLogService.save(699, 'Normal HH booking ALL  Notifications completed', null, {
            bookingId,
          });

          // ── Analytics: Fire Purchase event (fire-and-forget) ──
          try {
            const paymentEntity = data?.payload?.payment?.entity;
            const bookingAmount = getBookingId?.bookingAmount ?? (paymentEntity?.amount ?? 0) / 100;
            const analyticsDto: AnalyticsEventDto = {
              event_name: 'Purchase',
              event_id: `evt_purchase_${paymentEntity?.id}_${Date.now()}`,
              event_time: Math.floor(Date.now() / 1000),
              event_source_url: `${this.configService.get('BOOKING_PAGE')}booking-confirmation`,
              action_source: 'website',
              params: {
                value: bookingAmount,
                currency: paymentEntity?.currency || 'INR',
                transaction_id: paymentEntity?.id,
                order_id: paymentEntity?.order_id,
                content_name: propertyDetail?.title || 'Property Booking',
                content_category: 'booking',
                content_group: 'direct_booking',
                payment_method: paymentEntity?.method,
                num_nights:
                  bookingDetail?.checkInDate && bookingDetail?.checkOutDate
                    ? countDaysBetweenDates(bookingDetail.checkInDate, bookingDetail.checkOutDate)
                    : undefined,
                items: [
                  {
                    item_id: String(propertyDetail?.propertySerialId || propertyDetail?._id),
                    item_name: propertyDetail?.title || 'Property',
                    item_category: 'accommodation',
                    item_brand: 'HomeyHuts',
                    price: bookingAmount,
                    quantity: 1,
                  },
                ],
              },
              user_data: {
                email: bookingDetail?.bookingContactDetail?.email,
                phone: bookingDetail?.bookingContactDetail?.phone || paymentEntity?.contact,
                first_name: bookingDetail?.bookingContactDetail?.firstName,
                last_name: bookingDetail?.bookingContactDetail?.lastName,
                external_id: String(getBookingId?.userId || ''),
                country: 'in',
              },
              ga4_client_id: getBookingId?.userId ? `server.${getBookingId.userId}` : undefined,
            };
            this.analyticsEventService.fireAndForget(analyticsDto);
            this.dbLogService.save(
              700,
              'Analytics: Purchase event fired',
              { eventId: analyticsDto.event_id },
              { bookingId },
            );
          } catch (analyticsError) {
            this.logger.warn(
              `Analytics event failed for booking ${bookingId}: ${analyticsError?.message}`,
            );
          }

          break;
        case 'payment.captured':
          this.dbLogService.save(636, 'Processing payment.captured event - Start', null, {
            bookingId,
            eventType: 'payment.captured',
          });
          await this.bookingService.updateBooking(getBookingId?._id, {
            paymentStatus: data?.payload?.payment?.entity?.status,
            paymentData: data,
            paymentMode: data?.payload?.payment?.entity?.method,
            paymentType: PaymentType.RAZORPAY,
            refundStatus: null,
            refundData: null,
          });

          await this.bookingService.cancelPaymentLinkIfOverlapBlocks({
            checkInDate: String(getBookingId.checkInDate),
            checkOutDate: String(getBookingId.checkOutDate),
            propertyId: String(getBookingId.propertyId),
          });
          this.dbLogService.save(655, 'Processing payment.captured event - End', null, {
            bookingId,
            eventType: 'payment.captured',
          });
          break;
        case 'payment.failed':
          this.dbLogService.save(658, 'Processing payment.failed event - Start', null, {
            bookingId,
            eventType: 'payment.failed',
          });
          // Skip if booking already has a successful payment
          if (getBookingId?.bookingStatus === BookingStatus.SUCCESS) {
            break;
          }

          // Skip if booking already has a payment ID different from this failed payment
          // This prevents old failed payment webhooks from overwriting newer successful ones
          if (
            getBookingId?.paymentId &&
            getBookingId?.paymentId !== data?.payload?.payment?.entity?.id
          ) {
            break;
          }

          await this.bookingService.updateBooking(getBookingId?._id, {
            bookingStatus: BookingStatus.FAILED,
            paymentStatus: data?.payload?.payment?.entity?.status,
            paymentData: data,
            paymentId: data?.payload?.payment?.entity?.id,
          });

          // ── Analytics: Fire PaymentFailed event (fire-and-forget) ──
          try {
            const failedPaymentEntity = data?.payload?.payment?.entity;
            const failedAnalyticsDto: AnalyticsEventDto = {
              event_name: 'PaymentFailed',
              event_id: `evt_failed_${failedPaymentEntity?.id}_${Date.now()}`,
              event_time: Math.floor(Date.now() / 1000),
              action_source: 'website',
              params: {
                value: getBookingId?.bookingAmount ?? (failedPaymentEntity?.amount ?? 0) / 100,
                currency: failedPaymentEntity?.currency || 'INR',
                content_category: 'booking',
                order_id: getBookingId?.bookingId,
                error_reason:
                  failedPaymentEntity?.error_reason || failedPaymentEntity?.error_description,
              },
              user_data: {
                email: getBookingId?.bookingContactDetail?.email,
                phone: getBookingId?.bookingContactDetail?.phone || failedPaymentEntity?.contact,
                external_id: String(getBookingId?.userId || ''),
                country: 'in',
              },
            };
            this.analyticsEventService.fireAndForget(failedAnalyticsDto);
            this.dbLogService.save(
              707,
              'Analytics: PaymentFailed event fired',
              { eventId: failedAnalyticsDto.event_id },
              { bookingId },
            );
          } catch (analyticsError) {
            this.logger.warn(
              `Analytics PaymentFailed event failed for booking ${bookingId}: ${analyticsError?.message}`,
            );
          }

          this.dbLogService.save(694, 'Processing payment.failed event - End', null, {
            bookingId,
            eventType: 'payment.failed',
          });
          break;
        case 'refund.created':
        case 'refund.processed':
        case 'refund.failed':
          this.dbLogService.save(
            699,
            'Processing refund event - Start',
            { event: data.event },
            { bookingId, eventType: data.event },
          );
          await this.bookingService.updateBooking(getBookingId?._id, {
            bookingStatus: BookingStatus.CANCELLED,
            paymentStatus: PaymentStatus.REFUND,
            refundStatus: data?.payload?.refund?.entity?.status,
            refundData: data,
            paymentData: data,
            paymentId: data?.payload?.payment?.entity?.id,
            paymentMode: data?.payload?.payment?.entity?.method,
            paymentType: PaymentType.RAZORPAY,
          });
          await this.bookingRefundService.createBookingRefund({
            paymentId: data?.payload?.payment?.entity?.id,
            refundData: data,
            refundStatus: data?.payload?.refund?.entity?.status,
            bookingId: getBookingId?._id,
          });

          // ── Analytics: Fire Refund event (fire-and-forget, refund.processed only) ──
          if (data.event === 'refund.processed') {
            try {
              const refundEntity = data?.payload?.refund?.entity;
              const refundAnalyticsDto: AnalyticsEventDto = {
                event_name: 'BookingCancelled',
                event_id: `evt_refund_${refundEntity?.id}_${Date.now()}`,
                event_time: Math.floor(Date.now() / 1000),
                action_source: 'website',
                params: {
                  value: (refundEntity?.amount || 0) / 100, // Razorpay sends paise
                  currency: refundEntity?.currency || 'INR',
                  content_category: 'booking',
                  order_id: getBookingId?.bookingId,
                  transaction_id: refundEntity?.payment_id,
                },
                user_data: {
                  email: getBookingId?.bookingContactDetail?.email,
                  phone: getBookingId?.bookingContactDetail?.phone,
                  external_id: String(getBookingId?.userId || ''),
                  country: 'in',
                },
              };
              this.analyticsEventService.fireAndForget(refundAnalyticsDto);
              this.dbLogService.save(
                729,
                'Analytics: Refund event fired',
                { eventId: refundAnalyticsDto.event_id },
                { bookingId },
              );
            } catch (analyticsError) {
              this.logger.warn(
                `Analytics Refund event failed for booking ${bookingId}: ${analyticsError?.message}`,
              );
            }
          }

          this.dbLogService.save(716, 'Processing refund event - End', null, {
            bookingId,
            eventType: data.event,
          });
          break;
        case 'payment_link.paid':
          //   Update Payment Data in Booking
          this.dbLogService.save(720, 'Processing payment_link.paid event - Start', null, {
            bookingId,
            eventType: 'payment_link.paid',
          });
          await this.bookingService.updateBooking(getBookingId?._id, {
            paymentData: data,
            paymentId: data?.payload?.payment?.entity?.id,
            paymentMode: data?.payload?.payment?.entity?.method,
            paymentType: PaymentType.RAZORPAY,
          });

          await this.bookingPaymentLinkService.updatePaymentLinkStatus(
            bookingId,
            PaymentLinkStatus.PAID,
          );
          this.dbLogService.save(732, 'Processing payment_link.paid event - End', null, {
            bookingId,
            eventType: 'payment_link.paid',
          });

          // ── Analytics: Fire Purchase event for payment link (fire-and-forget) ──
          try {
            const plPaymentEntity = data?.payload?.payment?.entity;
            const plAmount = getBookingId?.bookingAmount ?? (plPaymentEntity?.amount ?? 0) / 100;
            const plAnalyticsDto: AnalyticsEventDto = {
              event_name: 'Purchase',
              event_id: `evt_pl_purchase_${plPaymentEntity?.id}_${Date.now()}`,
              event_time: Math.floor(Date.now() / 1000),
              event_source_url: `${this.configService.get('BOOKING_PAGE')}booking-confirmation`,
              action_source: 'website',
              params: {
                value: plAmount,
                currency: plPaymentEntity?.currency || 'INR',
                transaction_id: plPaymentEntity?.id,
                content_name: 'Payment Link — Booking',
                content_category: 'booking',
                content_group: 'payment_link',
                payment_method: plPaymentEntity?.method,
              },
              user_data: {
                email: plPaymentEntity?.email,
                phone: plPaymentEntity?.contact,
                external_id: String(getBookingId?.userId || ''),
                country: 'in',
              },
              ga4_client_id: getBookingId?.userId ? `server.${getBookingId.userId}` : undefined,
            };
            this.analyticsEventService.fireAndForget(plAnalyticsDto);
            this.dbLogService.save(
              733,
              'Analytics: Payment link Purchase event fired',
              { eventId: plAnalyticsDto.event_id },
              { bookingId },
            );
          } catch (analyticsError) {
            this.logger.warn(
              `Analytics event failed for payment_link ${bookingId}: ${analyticsError?.message}`,
            );
          }

          break;
        case 'payment_link.expired':
          //   Update Payment Data in Booking
          await this.bookingService.updateBooking(getBookingId?._id, {
            paymentData: data,
            paymentId: data?.payload?.payment?.entity?.id,
            paymentMode: data?.payload?.payment?.entity?.method,
            paymentType: PaymentType.RAZORPAY,
          });
          await this.bookingPaymentLinkService.updatePaymentLinkStatus(
            bookingId,
            PaymentLinkStatus.EXPIRED,
          );
          break;
        case 'payment_link.cancelled':
          //   Update Payment Data in Booking
          await this.bookingService.updateBooking(getBookingId?._id, {
            paymentData: data,
            paymentId: data?.payload?.payment?.entity?.id,
            paymentMode: data?.payload?.payment?.entity?.method,
            paymentType: PaymentType.RAZORPAY,
          });
          await this.bookingPaymentLinkService.updatePaymentLinkStatus(
            bookingId,
            PaymentLinkStatus.CANCELLED,
          );
          break;
      }

      // Log successful webhook processing
      this.dbLogService.save(864, 'Webhook processing completed', null, { eventType: data?.event });

      return {
        status: 'success',
        message: 'Webhook received successfully',
      };
    } catch (error) {
      this.dbLogService.save(
        770,
        'Webhook processing error',
        { error: error?.message },
        { eventType: data?.event },
      );
      this.logger.error('Webhook processing error', error);

      // Log the error in BookingActivityLog

      return {
        status: 'success',
        message: `Webhook data was not capturable ${error}`,
      };
    }
  }

  // Send Booking Confirmation Emails
  async sendBookingConfirmationEmails(bookingDetail: any, propertyDetail: any) {
    this.dbLogService.save(880, 'Starting sendBookingConfirmationEmails', null, {
      bookingId: bookingDetail?._id,
    });

    // Validate required data before proceeding
    if (!bookingDetail?.bookingContactDetail?.email) {
      this.dbLogService.save(881, 'Cannot send notifications - missing guest email', null, {
        bookingId: bookingDetail?._id,
      });
      this.logger.warn(
        `Skipping notifications for booking ${bookingDetail?._id} - missing guest email`,
      );
      return;
    }

    // User Details
    const numbeoffDays = await countDaysBetweenDates(
      bookingDetail?.checkInDate,
      bookingDetail?.checkOutDate,
    );

    // Host Details - with timeout to prevent hanging
    let hostDetails;
    try {
      const hostContext = this.authClient
        .send('getUserById', propertyDetail?.hostUserId)
        .pipe(timeout(5000));
      hostDetails = await lastValueFrom(hostContext); // 5 second timeout
      this.dbLogService.save(883, 'Host details fetched successfully', null, {
        bookingId: bookingDetail?._id,
      });
    } catch (err) {
      this.dbLogService.save(
        884,
        'Failed to fetch host details',
        { error: err?.message },
        { bookingId: bookingDetail?._id },
      );
      this.logger.error(
        `Failed to fetch host details for booking ${bookingDetail?._id}: ${err?.message}`,
      );
      // Continue without host details - notifications will be limited
    }

    // PDF Generation - make it non-blocking, continue without PDF if it fails
    let bookingReceiptPdf;
    try {
      const ReceiptDto = {
        bookingId: bookingDetail?._id,
      };
      bookingReceiptPdf = await this.bookingService.generatePdfMail(
        ReceiptDto,
        PdfType.BOOKINGRECEIPT,
      );
      this.dbLogService.save(885, 'PDF generated successfully', null, {
        bookingId: bookingDetail?._id,
      });
    } catch (err) {
      this.dbLogService.save(
        886,
        'PDF generation failed, continuing without attachment',
        { error: err?.message },
        { bookingId: bookingDetail?._id },
      );
      this.logger.warn(
        `PDF generation failed for booking ${bookingDetail?._id}, sending emails without PDF`,
      );
      bookingReceiptPdf = null; // Continue without PDF
    }
    let contextDataEmail = {
      toMail: bookingDetail?.bookingContactDetail?.email,
      fullName: bookingDetail?.bookingContactDetail?.firstName,
      bookingNumber: bookingDetail?.bookingId,
      bookingPage: `${this.configService.get('BOOKING_PAGE')}${bookingDetail?.bookingId}`,

      propertyPage: `${this.configService.get('PROPERTY_PAGE')}${propertyDetail?.propertySerialId}`,
      propertyName: propertyDetail?.title,
      checkInDate: dayjs(bookingDetail?.checkInDate).format('DD MMMM YYYY'),
      checkOutDate: dayjs(bookingDetail?.checkOutDate).format('DD MMMM YYYY'),
      checkInTime: convertToIST(propertyDetail?.checkIn),
      checkOutTime: convertToIST(propertyDetail?.checkOut),
      propertyType: propertyDetail?.propertyTypeId?.name,
      propertyLocation: propertyDetail?.propertyAddress?.city,
      totalGuest:
        parseInt(bookingDetail?.guestDetails?.adult) +
        parseInt(bookingDetail?.guestDetails?.children),
      pets: bookingDetail?.guestDetails?.pets || 0,
      numbeoffDays: numbeoffDays,
      totalAmount: bookingDetail?.priceDetails?.totalPrice.toFixed(2),
      AmountPaid: parseInt(bookingDetail?.paidAmount),
      balenceDue: parseInt(bookingDetail.balanceAmount),
      guestNotes: bookingDetail?.guestNotes || '-',
      internalNotes: bookingDetail?.internalNotes || '-',
      hostNumber: hostDetails?.phone,
      checkInDirection:
        propertyDetail?.checkInMethod && propertyDetail?.checkInInstruction
          ? `${propertyDetail.checkInMethod} and ${propertyDetail.checkInInstruction}`
          : 'Details will be provided on the day of your Check-In.',
      guestName: `${bookingDetail?.bookingContactDetail?.firstName} ${bookingDetail?.bookingContactDetail?.lastName}`,
      guestPhone: bookingDetail?.bookingContactDetail?.phone,
      toGuestWANumber: bookingDetail?.bookingContactDetail?.phone,
      toHostMail: hostDetails?.email,
      hostFullName: hostDetails?.firstName,
      toPropertyOwnerMail: '',
      propertyOwnerName: '',
      propertyOwnerPhone: '',
      toGuestPDF: bookingReceiptPdf,
      toOwnerPdf: '',
      template: {
        name: whatsappTemplates.bookingCommission.templateName,
        language: {
          code: whatsappTemplates.language,
        },
        components: [
          {
            type: 'body',
            parameters: [
              {
                type: 'text',
                text: `${bookingDetail?.bookingContactDetail?.firstName}`,
              },
              {
                type: 'text',
                text: propertyDetail?.title,
              },
              {
                type: 'text',
                text: bookingDetail?.formattedBookingId,
              },
              {
                type: 'text',
                text: dayjs(bookingDetail?.checkInDate).format('DD MMMM YYYY') || ' ',
              },
              {
                type: 'text',
                text: convertToIST(propertyDetail?.checkIn) || ' ',
              },
              {
                type: 'text',
                text: dayjs(bookingDetail?.checkOutDate).format('DD MMMM YYYY') || ' ',
              },
              {
                type: 'text',
                text: convertToIST(propertyDetail?.checkOut) || '',
              },
              {
                type: 'text',
                text:
                  parseInt(bookingDetail?.guestDetails.adult.toString()) +
                  parseInt(bookingDetail?.guestDetails.children.toString()),
              },
              {
                type: 'text',
                text: `${this.configService.get('BOOKING_PAGE') + bookingDetail?.bookingId}`,
              },
              {
                type: 'text',
                text: `${this.configService.get('PROPERTY_PAGE') + propertyDetail?.propertySerialId
                  }`,
              },
              {
                type: 'text',
                text: parseFloat(bookingDetail?.priceDetails?.totalPrice).toFixed(2),
              },
              {
                type: 'text',
                text: parseFloat(bookingDetail?.paidAmount).toFixed(2),
              },
              {
                type: 'text',
                text: parseFloat(bookingDetail?.balanceAmount).toFixed(2),
              },
              {
                type: 'text',
                text: bookingDetail?.guestNotes || '-',
              },
            ],
          },
        ],
      },
    };
    this.dbLogService.save(1011, 'Email data prepared for sendBookingConfirmationEmails', null, {
      bookingId: bookingDetail?._id,
    });

    if (
      propertyDetail?.users.length > 1 &&
      propertyDetail?.users[0].userId !== propertyDetail?.users[1].userId
    ) {
      try {
        const propertyOwnerDetails = await lastValueFrom(
          this.authClient.send('getUserById', propertyDetail?.users[1].userId),
        );
        let hostVoucherPdf = '';
        contextDataEmail = {
          ...contextDataEmail,
          toPropertyOwnerMail: propertyOwnerDetails?.email,
          propertyOwnerName: propertyOwnerDetails.firstName,
          propertyOwnerPhone: propertyOwnerDetails.phone,
          // toOwnerPdf: hostVoucherPdf,
        };
      } catch (err) {
        this.dbLogService.save(
          1039,
          'Failed to fetch property owner details',
          {
            error: err?.message,
            userId: propertyDetail?.users[1]?.userId,
          },
          { bookingId: bookingDetail?._id },
        );
      }
    }

    try {
      const notification = this.notificationService.send('triggerActivity', {
        activity: 'PROPERTY_BOOKING_MAIL',
        context: contextDataEmail,
      });
      await lastValueFrom(notification.pipe(timeout(10000))); // 10 second timeout
      this.dbLogService.save(1040, 'Notifications sent for sendBookingConfirmationEmails', null, {
        bookingId: bookingDetail?._id,
      });
    } catch (err) {
      this.dbLogService.save(
        1042,
        'Error in notifications',
        {
          error: err?.message,
          errorName: err?.name,
          hasEmail: !!contextDataEmail?.toMail,
          hasPhone: !!contextDataEmail?.toGuestWANumber,
        },
        { bookingId: bookingDetail?._id },
      );
      this.logger.error(`Notification failed for booking ${bookingDetail?._id}: ${err?.message}`);
    }

    try {
      const hostStay = this.notificationService.send('triggerActivity', {
        activity: 'OWNER_BOOKING_WHATAPP_NOTIFICATION',
        context: {
          toAdminWANumber: this.configService.get('ADMIN_NUMBER'),
          toGuestWANumber: this.configService.get('SALES_PERSON_4'),
          toPropertyOwnerWANumber: contextDataEmail?.propertyOwnerPhone
            ? contextDataEmail?.propertyOwnerPhone
            : hostDetails?.phone,
          toHostWANumber: hostDetails?.phone,

          template: {
            name: whatsappTemplates.hostStayDetails.templateName,
            language: {
              code: whatsappTemplates.language,
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: contextDataEmail?.propertyOwnerName
                      ? contextDataEmail.propertyOwnerName
                      : contextDataEmail?.hostFullName,
                  },
                  {
                    type: 'text',
                    text: propertyDetail?.title,
                  },
                  {
                    type: 'text',
                    text: bookingDetail?.formattedBookingId,
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetail?.checkInDate).format('DD MMMM YYYY') || ' ',
                  },
                  {
                    type: 'text',
                    text: convertToIST(propertyDetail?.checkIn) || ' ',
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetail?.checkOutDate).format('DD MMMM YYYY') || ' ',
                  },
                  {
                    type: 'text',
                    text: convertToIST(propertyDetail?.checkOut) || ' ',
                  },
                  {
                    type: 'text',
                    text:
                      parseInt(bookingDetail?.guestDetails.adult.toString()) +
                      parseInt(bookingDetail?.guestDetails.children.toString()),
                  },
                  {
                    type: 'text',
                    text: `${this.configService.get('BOOKING_PAGE') + bookingDetail?.bookingId}`,
                  },
                  {
                    type: 'text',
                    text: `${this.configService.get('PROPERTY_PAGE') + propertyDetail?.propertySerialId
                      }`,
                  },
                  {
                    type: 'text',
                    text: contextDataEmail?.guestName,
                  },
                  {
                    type: 'text',
                    text: contextDataEmail?.guestPhone,
                  },
                  {
                    type: 'text',
                    text: bookingDetail?.bookingContactDetail?.email,
                  },
                  {
                    type: 'text',
                    text: parseFloat(bookingDetail?.priceDetails?.totalPrice).toFixed(2),
                  },
                  {
                    type: 'text',
                    text: parseFloat(bookingDetail?.paidAmount).toFixed(2),
                  },
                  {
                    type: 'text',
                    text: parseFloat(bookingDetail?.balanceAmount).toFixed(2),
                  },
                ],
              },
            ],
          },
        },
      });
      await lastValueFrom(hostStay.pipe(timeout(10000))); // 10 second timeout
      this.dbLogService.save(1050, 'Host stay notification sent successfully', null, {
        bookingId: bookingDetail?._id,
      });
    } catch (error) {
      this.dbLogService.save(
        1051,
        'Error in host stay notification',
        { error: error?.message },
        { bookingId: bookingDetail?._id },
      );
      this.logger.error(
        `Host stay notification failed for booking ${bookingDetail?._id}: ${error?.message}`,
      );
    }

    try {
      const salesNotification1 = this.notificationService.send('triggerActivity', {
        activity: 'SALES_BOOKING_WHATAPP_NOTIFICATION',
        context: {
          toNumber: this.configService.get('SALES_PERSON_3'),
          toHostWANumber: this.configService.get('SALES_PERSON_2'),
          toAdminWANumber: this.configService.get('SALES_PERSON_1'),
          template: {
            name: whatsappTemplates.admin_property_booking.templateName,
            language: {
              code: whatsappTemplates.language,
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: propertyDetail?.title,
                  },
                  {
                    type: 'text',
                    text: bookingDetail?.formattedBookingId,
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetail?.checkInDate).format('DD MMMM YYYY') || ' ',
                  },
                  {
                    type: 'text',
                    text: convertToIST(propertyDetail?.checkIn) || ' ',
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetail?.checkOutDate).format('DD MMMM YYYY') || ' ',
                  },
                  {
                    type: 'text',
                    text: convertToIST(propertyDetail?.checkOut) || ' ',
                  },
                  {
                    type: 'text',
                    text:
                      parseInt(bookingDetail?.guestDetails.adult.toString()) +
                      parseInt(bookingDetail?.guestDetails.children.toString()),
                  },
                  {
                    type: 'text',
                    text: `${this.configService.get('BOOKING_PAGE') + bookingDetail?.bookingId}`,
                  },
                  {
                    type: 'text',
                    text: `${this.configService.get('PROPERTY_PAGE') + propertyDetail?.propertySerialId
                      }`,
                  },
                  {
                    type: 'text',
                    text: contextDataEmail?.guestName,
                  },
                  {
                    type: 'text',
                    text: contextDataEmail?.guestPhone,
                  },
                  {
                    type: 'text',
                    text: bookingDetail?.bookingContactDetail?.email,
                  },
                  {
                    type: 'text',
                    text: parseFloat(bookingDetail?.priceDetails?.totalPrice).toFixed(2),
                  },
                  {
                    type: 'text',
                    text: parseFloat(bookingDetail?.paidAmount).toFixed(2),
                  },
                  {
                    type: 'text',
                    text: parseFloat(bookingDetail?.balanceAmount).toFixed(2),
                  },
                ],
              },
            ],
          },
        },
      });

      await lastValueFrom(salesNotification1.pipe(timeout(10000))); // 10 second timeout
      this.dbLogService.save(1140, 'Sales notification sent successfully', null, {
        bookingId: bookingDetail?._id,
      });
    } catch (error) {
      this.dbLogService.save(
        1141,
        'Error in sales notification',
        { error: error?.message },
        { bookingId: bookingDetail?._id },
      );
      this.logger.error(
        `Sales notification failed for booking ${bookingDetail?._id}: ${error?.message}`,
      );
    }

    try {
      // USER STAY DETAILS WHATSAPP
      const userStay = this.notificationService.send('triggerActivity', {
        activity: 'USER_STAY_DETAILS',
        context: {
          toGuestWANumber: bookingDetail?.bookingContactDetail?.phone,
          template: {
            name: whatsappTemplates.userStayDetails.templateName,
            language: {
              code: whatsappTemplates.language,
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: `${bookingDetail?.bookingContactDetail?.firstName}`,
                  },
                  {
                    type: 'text',
                    text: propertyDetail?.title,
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetail?.checkInDate).format('DD MMMM YYYY') || ' ',
                  },
                  {
                    type: 'text',
                    text: convertToIST(propertyDetail?.checkIn) || ' ',
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetail?.checkOutDate).format('DD MMMM YYYY') || ' ',
                  },
                  {
                    type: 'text',
                    text: convertToIST(propertyDetail?.checkOut) || '',
                  },
                  {
                    type: 'text',
                    text: hostDetails?.phone || '',
                  },
                  {
                    type: 'text',
                    text: hostDetails?.phone || '',
                  },
                ],
              },
            ],
          },
        },
      });
      await lastValueFrom(userStay.pipe(timeout(10000))); // 10 second timeout
      this.dbLogService.save(1198, 'User stay notification sent successfully', null, {
        bookingId: bookingDetail?._id,
      });
    } catch (error) {
      this.dbLogService.save(
        1199,
        'Error in user stay notification',
        { error: error?.message },
        { bookingId: bookingDetail?._id },
      );
      this.logger.error(
        `User stay notification failed for booking ${bookingDetail?._id}: ${error?.message}`,
      );
    }

    // if (bookingDetail?.isTANotication) {
    //   const taGuestNotifications = this.notificationService.send('triggerActivity', {
    //     activity: 'TRAVEL_AGENT_GUEST_NOTIFICATION',
    //     context: {
    //       toMail: bookingDetail?.taGuestDetails.email,
    //       guestName: bookingDetail?.taGuestDetails.firstName,
    //       propertyName: propertyDetail?.title,
    //       checkInDate: dayjs(bookingDetail?.checkInDate).format('DD MMMM YYYY'),
    //       checkOutDate: dayjs(bookingDetail?.checkOutDate).format('DD MMMM YYYY'),
    //       checkInTime: convertToIST(propertyDetail?.checkIn),
    //       checkOutTime: convertToIST(propertyDetail?.checkOut),
    //       bookingNumber: bookingDetail?.bookingId,
    //       travelAgentName: bookingDetail?.bookingContactDetail?.firstName,
    //       email: bookingDetail?.bookingContactDetail?.email,
    //       phone: bookingDetail?.bookingContactDetail?.phone,
    //     },
    //   });
    //   await lastValueFrom(taGuestNotifications);
    // }
    //  Send check-In-Reminder
    try {
      await lastValueFrom(
        this.secheduleService.send('create-schedule', {
          data: {
            activity: 'GUEST_REMINDER_MAIL_TO_GUEST',
            context: contextDataEmail,
            scheduledDateTime: dayjs(bookingDetail?.checkInDate).subtract(48, 'hour'),
          },
        }),
      );
    } catch (error) {
      this.dbLogService.save(
        1241,
        'Error in check-in reminder schedule',
        { error: error?.message },
        { bookingId: bookingDetail?._id },
      );
      this.logger.error(
        `Check-in reminder schedule failed for booking ${bookingDetail?._id}: ${error?.message}`,
      );
    }
    // Check-out-Reminder to Guest and HH-host
    // Schedule rating reminder after checkout time
    try {
      await lastValueFrom(
        this.secheduleService.send('create-schedule', {
          data: {
            activity: 'RATING_REMINDER_MAIL_TO_GUEST',
            context: {
              toGuestWANumber: bookingDetail?.bookingContactDetail?.phone,
              toMail: contextDataEmail.toMail,
              propertyName: propertyDetail?.title,
              bookingLink: `${this.configService.get('BOOKING_PAGE') + bookingDetail?.bookingId}`,
              template: {
                name: whatsappTemplates.review_Rimender.templateName,
                language: {
                  code: whatsappTemplates.language,
                },
                components: [
                  {
                    type: 'body',
                    parameters: [
                      {
                        type: 'text',
                        text: `${bookingDetail?.bookingContactDetail?.firstName}`,
                      },
                      {
                        type: 'text',
                        text: propertyDetail?.title,
                      },
                      {
                        type: 'text',
                        text: bookingDetail?.formattedBookingId,
                      },
                    ],
                  },
                ],
              },
            },
            scheduledDateTime: dayjs(bookingDetail?.checkOutTime).add(1, 'hour'), // Schedule 1 hour after checkout time
          },
        }),
      );
    } catch (error) {
      this.dbLogService.save(
        1285,
        'Error in check-out reminder schedule',
        { error: error?.message },
        { bookingId: bookingDetail?._id },
      );
      this.logger.error(
        `Check-out reminder schedule failed for booking ${bookingDetail?._id}: ${error?.message}`,
      );
    }
  }

  // Send Booking Request Notification
  async sendBookingRequestNotification(bookingDetail: any, propertyDetail: any) {
    // Host Details
    const hostContext = this.authClient.send('getUserById', propertyDetail?.hostUserId);
    const hostDetails = await lastValueFrom(hostContext);

    const contextDataEmail = {
      toMail: bookingDetail?.bookingContactDetail?.email,
      fullName: bookingDetail?.bookingContactDetail?.firstName,
      bookingNumber: bookingDetail?.formattedBookingId,
      propertyName: propertyDetail?.title,
      propertyLocation: propertyDetail?.propertyAddress?.city,
      checkInDate: dayjs(bookingDetail?.checkInDate).format('DD MMMM YYYY'),
      checkOutDate: dayjs(bookingDetail?.checkOutDate).format('DD MMMM YYYY'),
      totalAmount: Number(bookingDetail?.paidAmount),
      subject: `Booking Request & Payment Received – ${propertyDetail?.title}`,
      guestName: `${bookingDetail?.bookingContactDetail?.firstName}`,
      guestPhone: bookingDetail?.bookingContactDetail?.phone,
      hostName: hostDetails?.firstName,
      location: propertyDetail?.propertyAddress?.city,
      hostPayOut: bookingDetail?.earningPayoutDetails?.payout.owner.actualAmount,
      toHostMail: hostDetails?.email,
      planType: propertyDetail?.planType,
      template: {
        name: whatsappTemplates.booking_request.templateName,
        language: {
          code: whatsappTemplates.language,
        },
        components: [
          {
            type: 'body',
            parameters: [
              {
                type: 'text',
                text: `${bookingDetail?.bookingContactDetail?.firstName}` || ' ',
              },
              {
                type: 'text',
                text: propertyDetail?.title || ' ',
              },
              {
                type: 'text',
                text: parseFloat(bookingDetail?.paidAmount).toFixed(2).toString() || ' ',
              },
              {
                type: 'text',
                text: propertyDetail?.title || ' ',
              },
              {
                type: 'text',
                text: parseFloat(bookingDetail?.paidAmount).toFixed(2).toString() || ' ',
              },
            ],
          },
        ],
      },
    };

    await lastValueFrom(
      this.notificationService.send('triggerActivity', {
        activity: 'BOOKING_REQUEST_NOTIFICATION',
        context: contextDataEmail,
      }),
    );
  }
}
