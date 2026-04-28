import { Inject, Injectable } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import dayjs from 'dayjs';
import * as Sentry from '@sentry/nestjs';

import {
  CreateOtherOTABookingDto,
  MarkAsOtherOTAPaidBodyDto,
  UpdateBookingFromCMDto
} from './dto/createBookingOtherOTA.dto';
import { BookingOtherOTARespository } from './bookingOtherOTA.repository';
import { OtherOTALogRepository } from './otherOTALog.repository';
import { GetOtherOTABookingDetailsDto } from './dto/getOtherOTABookingDetails.dto';
import {
  BlockType,
  CancellationPriceDetails,
  PROPERTY_SERVICE,
  PropertyFileType,
  UserDocument,
  BookingStatus,
  CHANNEL_MANAGER_SERVICE_X,
  PlanTypes
} from '@app/common';
import { lastValueFrom } from 'rxjs';
import { ClientProxy } from '@nestjs/microservices';
import { Types } from 'mongoose';
import { getBookingStatus } from '../utils';
import { UpdatePayoutAmountDto } from './dto/updatePayoutAmount.dto';
import { DeleteBookingComBookingsDto } from './dto/deleteBookingComBookings.dto';
import { emitPropertyActivityLog } from '../utils/logging.utils';

@Injectable()
export class BookingOtherOTAService {
  constructor(
    @Inject(PROPERTY_SERVICE)
    private readonly propertyClient: ClientProxy,
    @Inject(CHANNEL_MANAGER_SERVICE_X)
    private readonly channelManagerXClient: ClientProxy,
    private readonly bookingOtherOTARespository: BookingOtherOTARespository,
    private readonly otherOTALogRepo: OtherOTALogRepository,
  ) { }

  async createBookingOtherOTA(
    createBookingOtherOTADto: CreateOtherOTABookingDto,
    propertyOwnerId: ObjectId,
  ) {
    return await this.bookingOtherOTARespository.createBookingOtherOTA(
      createBookingOtherOTADto,
      propertyOwnerId,
    );
  }

  async cancelBookingOtherOTA(_id: string, cancelOTABookingDto: CancellationPriceDetails) {
    return await this.bookingOtherOTARespository.cancelBookingOtherOTA(_id, cancelOTABookingDto);
  }

  async getOtherOTABooking(getOtherOTABookingDetailsDto: GetOtherOTABookingDetailsDto) {
    return await this.bookingOtherOTARespository.getOtherOTABooking(getOtherOTABookingDetailsDto);
  }

  async markPayoutAsPaid(markAsPaidBodyDto: MarkAsOtherOTAPaidBodyDto) {
    return await this.bookingOtherOTARespository.markPayoutAsPaid(markAsPaidBodyDto);
  }

  async getPayoutSummary(payoutFilter) {
    return await this.bookingOtherOTARespository.getPayoutSummary(payoutFilter);
  }

  async createOtherOtaBookingFromCM(createBookingOtherOTADto: CreateOtherOTABookingDto) {
    const bookingDetail = await this.bookingOtherOTARespository.findOne({
      channelManagerBookingId: createBookingOtherOTADto?.channelManagerBookingId,
      status: true,
      deleted: false,
    });
    if (bookingDetail) {
      // For HH_MANAGED properties, allow re-processing with zeroed-out price data
      const propertyDetail = await lastValueFrom(
        this.propertyClient.send('PropertyDetailForCM', new ObjectId(createBookingOtherOTADto?.propertyId)),
      );
      if (propertyDetail?.planType === PlanTypes.HH_MANAGED) {
        createBookingOtherOTADto.priceDetails = {
          totalAmount: 0,
          homeyhutsFees: 0,
          ownerPayout: 0,
        };
      } else {
        return false;
      }
    }
    try{
  const propertyDetail = await lastValueFrom(
        this.propertyClient.send('PropertyDetailForCM', new ObjectId(createBookingOtherOTADto?.propertyId)),
      );
      if (propertyDetail?.planType === PlanTypes.HH_MANAGED) {
        createBookingOtherOTADto.priceDetails = {
          totalAmount: 0,
          homeyhutsFees: 0,
          ownerPayout: 0,
        };
    }
  }catch(error){
      console.log("error", error)
    }

    const createBooking =
      await this.bookingOtherOTARespository.createCMBooking(createBookingOtherOTADto);
      console.log('createBooking', createBooking);

    if (!createBooking) {
      return false;
    }

    let blockBookedDate;
    try {
      blockBookedDate = await lastValueFrom(
        this.propertyClient.send('blockOtherOtaBookingDate', {
          blockType: BlockType.OTHEROTA,
          reason: 'Booked from other OTA',
          startDate: createBookingOtherOTADto?.checkInDate,
          endDate: createBookingOtherOTADto?.checkOutDate,
          propertyId: createBookingOtherOTADto?.propertyId,
          bookingId: createBooking?._id,
        }),
      );
    } catch (error) {
      console.error('Error blocking OTA booking date:', error);

    }


    // Log Activity
    emitPropertyActivityLog(this.propertyClient, {
      propertyId: createBookingOtherOTADto?.propertyId?.toString(),
      user: {
        source: 'System',
      },
      eventType: 'booking',
      source: 'booking_service',
      changes: {
        bookingId: createBooking?.sourceBookingId,
        bookingContactDetail: createBookingOtherOTADto?.bookingContactDetail,
        source: createBookingOtherOTADto?.source,
        sourceBookingId: createBookingOtherOTADto?.sourceBookingId,
        checkInDate: createBookingOtherOTADto?.checkInDate,
        checkOutDate: createBookingOtherOTADto?.checkOutDate,
        reason: 'Booked from other OTA',
      },
      description: `New Other OTA Booking created for dates ${createBookingOtherOTADto?.checkInDate} to ${createBookingOtherOTADto?.checkOutDate}`,
    });

    return blockBookedDate;
  }

  async cancelOtherOtaBookingFromCM(
    dates: any,
    propertyId: Types.ObjectId,
    channelManagerBookingId: string,
    legacyBookingId?: string,
  ) {
    try{

    
    console.log('cancelOtherOtaBookingFromCM called with:', { dates, propertyId, channelManagerBookingId, legacyBookingId }); 
    let getOtherOtaBooking = await this.bookingOtherOTARespository.findOne({
      channelManagerBookingId: channelManagerBookingId,
      status: true,
      deleted: false,
    });
    console.log('getOtherOtaBooking result:', getOtherOtaBooking);  

    // Fallback: try old format for backward compatibility with old bookings
    if (!getOtherOtaBooking && legacyBookingId) {
      console.log('Trying to find booking with legacyBookingId:', legacyBookingId);
      getOtherOtaBooking = await this.bookingOtherOTARespository.findOne({
        channelManagerBookingId: legacyBookingId,
        status: true,
        deleted: false,
      });
      console.log('getOtherOtaBooking with legacyBookingId result:', getOtherOtaBooking);
    }


    const cancelBooking = await this.bookingOtherOTARespository.cancelBookingOtherOTA(
      getOtherOtaBooking?._id.toString(),
      { homeyhutsFees: 1, ownerPayout: 1 },
    );

    if (!cancelBooking) {
      return false;
    }

    emitPropertyActivityLog(this.propertyClient, {
      propertyId: propertyId.toString(),
      user: {
        source: 'System'
      },
      eventType: 'booking', // Ensuring we use a valid event type or generic one
      source: 'booking_service',
      changes: {
        bookingId: channelManagerBookingId,
        reason: 'Cancelled from other OTA'
      },
      description: `Other OTA Booking cancelled for ${channelManagerBookingId}`
    });

    // dates is an array of individual date strings e.g. ["2026-05-06", "2026-05-07", "2026-05-08"]
    // Use it directly — do NOT treat dates[0]/dates[1] as a [start, end] tuple.
    const dateSequence: string[] = Array.isArray(dates)
      ? dates.map((d) => dayjs(d).format('YYYY-MM-DD'))
      : [];

    console.log('unBlockOtherOtaBookingDate sending dateSequence:', dateSequence);

    const blockBookedDate = await lastValueFrom(
      this.propertyClient.send('unBlockOtherOtaBookingDate', {
        dates: dateSequence,
        propertyId,
      }),
    );
    console.log('unBlockOtherOtaBookingDate response:', blockBookedDate, dateSequence);

    // Log Activity
    try {
      this.propertyClient.emit('logPropertyActivity', {
        propertyId: cancelBooking?.propertyId,
        user: {
          source: 'System'
        },
        eventType: 'booking',
        source: 'booking_service',
        changes: {
          bookingId: cancelBooking?.sourceBookingId,
          bookingContactDetail: cancelBooking?.bookingContactDetail,
          source: cancelBooking?.source,
          sourceBookingId: cancelBooking?.sourceBookingId,
          checkInDate: cancelBooking?.checkInDate,
          checkOutDate: cancelBooking?.checkOutDate,
          reason: 'Booked from other OTA'
        },
        description: `New Other OTA Booking created for dates ${cancelBooking?.checkInDate} to ${cancelBooking?.checkOutDate}`
      });
    } catch (error) {
      console.error('Error logging property activity:', error);
    }

    return blockBookedDate;
  }catch(error){
      console.error('Error in cancelOtherOtaBookingFromCM:', error);
  }
  }

  async getOtherOtaBookingInfo(_id: Types.ObjectId) {
    const bookingDetail = await this.bookingOtherOTARespository.getOtherOtaBookingInfo(_id);

    const tripStatus = getBookingStatus({
      checkInDate: bookingDetail.checkInDate,
      checkOutDate: bookingDetail.checkOutDate,
      bookingStatus: bookingDetail.bookingStatus,
    });

    const propertyDetail = await lastValueFrom(
      this.propertyClient.send('PropertyDetailForCM', new ObjectId(bookingDetail?.propertyId)),
    );

    let formattedBookingId = bookingDetail?.sourceBookingId;
    if (typeof formattedBookingId === 'string') {
      const splitArr = formattedBookingId.split('-');
      if (splitArr.length >= 3) {
        formattedBookingId = `${splitArr[0]}-${splitArr[1]}`;
      }
    }

    return {
      ...bookingDetail,
      sourceBookingId: formattedBookingId,
      tripStatus,
      propertyDetail: {
        _id: propertyDetail?._id,
        title: propertyDetail?.title,
        propertySerialId: propertyDetail?.propertySerialId,
        propertyImage: propertyDetail?.propertyImage.find(
          (el) => el?.type === PropertyFileType?.PROPERTYCOVER,
        ),
        propertyAddress: propertyDetail?.propertyAddress,
      },
    };
  }

  async getBookingDetail(_id: Types.ObjectId[]) {
    return await this.bookingOtherOTARespository.getBookingDetail(_id);
  }

  async updateUserPayoutDetails(updatePayoutAmountDto: UpdatePayoutAmountDto) {
    return await this.bookingOtherOTARespository.updateUserPayoutDetails(updatePayoutAmountDto);
  }

  async getOtaBookingHost(user: UserDocument) {

    const propertyIds = await lastValueFrom(this.propertyClient.send('getUserProperty', user._id));
    const propertyIdsArray = propertyIds.map((property) => property?._id ? new ObjectId(property._id) : null).filter((id) => id !== null);
    const result = await this.bookingOtherOTARespository.getOtaBookingHost(propertyIdsArray, user);
    return result;
  }

  async updateBookingFromCM(updateBookingFromCMDto: UpdateBookingFromCMDto) {
    const sid = updateBookingFromCMDto?.sourceBookingId;
    const pid = updateBookingFromCMDto?.propertyId?.toString();

    this.otherOTALogRepo.log({
      method: 'updateBookingFromCM',
      step: 'PAYLOAD_RECEIVED',
      message: 'Received update booking payload from CM',
      sourceBookingId: sid,
      propertyId: pid,
      data: updateBookingFromCMDto as any,
    });

    // Capture the OLD booking details BEFORE any update/create,
    // so we have the original dates to unblock if they changed.
    let existingBooking = await this.bookingOtherOTARespository.findOne({
      sourceBookingId: sid,
    });

    // Fallback: try old format for backward compatibility with old bookings
    if (!existingBooking && updateBookingFromCMDto?.legacySourceBookingId) {
      existingBooking = await this.bookingOtherOTARespository.findOne({
        sourceBookingId: updateBookingFromCMDto.legacySourceBookingId,
      });
      // If found via legacy, update the DTO so the repository filter can match the old record
      if (existingBooking) {
        updateBookingFromCMDto.sourceBookingId = existingBooking.sourceBookingId;
      }
    }

    this.otherOTALogRepo.log({
      method: 'updateBookingFromCM',
      step: 'EXISTING_BOOKING_LOOKUP',
      message: existingBooking
        ? `Existing booking found — will update`
        : 'No existing booking found — will create new',
      sourceBookingId: sid,
      propertyId: pid,
      data: existingBooking
        ? { _id: existingBooking._id, checkInDate: existingBooking.checkInDate, checkOutDate: existingBooking.checkOutDate }
        : {},
    });

    let updateBooking;
    if (existingBooking) {
      try{
        const propertyDetail = await lastValueFrom(
        this.propertyClient.send('PropertyDetailForCM', new ObjectId(updateBookingFromCMDto?.propertyId)),
      );
      if (propertyDetail?.planType === PlanTypes.HH_MANAGED) {
        updateBookingFromCMDto.priceDetails = {
          totalAmount: 0,
          homeyhutsFees: 0,
          ownerPayout: 0,
        };
      }
    }catch(error){
      console.log("error", error)
    }
      // Booking exists — update it
      updateBooking = await this.bookingOtherOTARespository.updateBookingFromCM(updateBookingFromCMDto);

      this.otherOTALogRepo.log({
        method: 'updateBookingFromCM',
        step: 'DB_UPDATE_DONE',
        message: 'Booking updated in DB',
        sourceBookingId: sid,
        propertyId: pid,
        data: { updatedId: updateBooking?._id },
      });

      // Only unblock old dates if the dates have actually changed
      const oldCheckIn = dayjs(existingBooking.checkInDate).format('YYYY-MM-DD');
      const oldCheckOut = dayjs(existingBooking.checkOutDate).format('YYYY-MM-DD');
      const newCheckIn = dayjs(updateBookingFromCMDto?.checkInDate).format('YYYY-MM-DD');
      const newCheckOut = dayjs(updateBookingFromCMDto?.checkOutDate).format('YYYY-MM-DD');

      this.otherOTALogRepo.log({
        method: 'updateBookingFromCM',
        step: 'DATE_COMPARISON',
        message: `old: ${oldCheckIn} → ${oldCheckOut} | new: ${newCheckIn} → ${newCheckOut}`,
        sourceBookingId: sid,
        propertyId: pid,
        data: { oldCheckIn, oldCheckOut, newCheckIn, newCheckOut },
      });

      if (oldCheckIn !== newCheckIn || oldCheckOut !== newCheckOut) {
        // Expand to every night in the old booking range so getContinuousDateRanges
        // can group them into a single contiguous range. Sending only [checkIn, checkOut-1]
        // would create two separate single-day ranges and leave middle dates blocked.
        // Expand to every night in the old booking range so getContinuousDateRanges
        // can group them into a single contiguous range. Sending only [checkIn, checkOut-1]
        // would create two separate single-day ranges and leave middle dates blocked.
        const oldDates: string[] = [];
        const lastNight = dayjs(existingBooking.checkOutDate).subtract(1, 'day').format('YYYY-MM-DD');
        let oldDateCursor = dayjs(oldCheckIn);
        while (oldDateCursor.format('YYYY-MM-DD') <= lastNight) {
          oldDates.push(oldDateCursor.format('YYYY-MM-DD'));
          oldDateCursor = oldDateCursor.add(1, 'day');
        }
        this.otherOTALogRepo.log({
          method: 'updateBookingFromCM',
          step: 'UNBLOCK_OLD_DATES',
          message: 'Dates changed — unblocking old dates',
          sourceBookingId: sid,
          propertyId: pid,
          data: { oldDates, propertyId: existingBooking?.propertyId },
        });
        await lastValueFrom(
          this.propertyClient.send('unBlockOtherOtaBookingDate', {
            dates: oldDates,
            propertyId: existingBooking?.propertyId,
          }),
        );
        this.otherOTALogRepo.log({
          method: 'updateBookingFromCM',
          step: 'UNBLOCK_OLD_DATES_DONE',
          message: 'Old dates unblocked successfully',
          sourceBookingId: sid,
          propertyId: pid,
        });
        this.otherOTALogRepo.log({
          method: 'updateBookingFromCM',
          step: 'BLOCK_NEW_DATES',
          message: 'Blocking new dates',
          sourceBookingId: sid,
          propertyId: pid,
          data: {
            startDate: updateBookingFromCMDto?.checkInDate,
            endDate: updateBookingFromCMDto?.checkOutDate,
          },
        });
        try {
          await lastValueFrom(
            this.propertyClient.send('blockOtherOtaBookingDate', {
              blockType: BlockType.OTHEROTA,
              reason: 'Booked from other OTA',
              startDate: updateBookingFromCMDto?.checkInDate,
              endDate: updateBookingFromCMDto?.checkOutDate,
              propertyId: updateBookingFromCMDto?.propertyId,
              bookingId: updateBookingFromCMDto?.sourceBookingId,
            }),
          );
        } catch (error) {
          this.otherOTALogRepo.log({
            method: 'updateBookingFromCM',
            step: 'BLOCK_NEW_DATES_FAILED',
            message: 'Failed to block new dates',
            sourceBookingId: sid,
            propertyId: pid,
            data: error,
          });
        }

      } else {
        this.otherOTALogRepo.log({
          method: 'updateBookingFromCM',
          step: 'UNBLOCK_SKIPPED',
          message: 'Dates unchanged — skipping unblock',
          sourceBookingId: sid,
          propertyId: pid,
        });
      }
    } else {
      // New booking — create it (no old dates to unblock)
      
      updateBooking = await this.bookingOtherOTARespository.createCMBooking(updateBookingFromCMDto);
      this.otherOTALogRepo.log({
        method: 'updateBookingFromCM',
        step: 'NEW_BOOKING_CREATED',
        message: 'New CM booking created in DB',
        sourceBookingId: sid,
        propertyId: pid,
        data: { _id: updateBooking?._id },
      });
    }

    // Block the new dates
    this.otherOTALogRepo.log({
      method: 'updateBookingFromCM',
      step: 'BLOCK_NEW_DATES',
      message: 'Blocking new dates',
      sourceBookingId: sid,
      propertyId: pid,
      data: {
        startDate: updateBookingFromCMDto?.checkInDate,
        endDate: updateBookingFromCMDto?.checkOutDate,
      },
    });
    await lastValueFrom(
      this.propertyClient.send('blockOtherOtaBookingDate', {
        blockType: BlockType.OTHEROTA,
        reason: 'Booked from other OTA',
        startDate: updateBookingFromCMDto?.checkInDate,
        endDate: updateBookingFromCMDto?.checkOutDate,
        propertyId: updateBookingFromCMDto?.propertyId,
        bookingId: updateBooking?._id,
      }),
    );
    this.otherOTALogRepo.log({
      method: 'updateBookingFromCM',
      step: 'BLOCK_NEW_DATES_DONE',
      message: 'New dates blocked successfully',
      sourceBookingId: sid,
      propertyId: pid,
    });

    // Log Activity
    emitPropertyActivityLog(this.propertyClient, {
      propertyId: pid,
      user: {
        source: 'System',
      },
      eventType: 'booking',
      source: 'booking_service',
      changes: {
        sourceBookingId: sid,
        source: updateBookingFromCMDto?.source,
        bookingId: sid,
        checkInDate: updateBookingFromCMDto?.checkInDate,
        checkOutDate: updateBookingFromCMDto?.checkOutDate,
        reason: 'Updated from other OTA',
      },
      description: `Other OTA Booking updated for ${sid}`,
    });

    this.otherOTALogRepo.log({
      method: 'updateBookingFromCM',
      step: 'COMPLETED',
      message: 'updateBookingFromCM completed successfully',
      sourceBookingId: sid,
      propertyId: pid,
    });

    return updateBooking;
  }

  // Helper: Check if source is Booking.com (handles all variants)
  private isBookingComSource(source: string | null): boolean {
    const bookingComVariants = [
      'booking.com',
      'Booking.com',
      'bookingcom',
      'Bookingcom',
      'BOOKING.COM',
    ];

    // Treat null/undefined as Booking.com (current default behavior)
    if (!source) return true;

    return bookingComVariants.some(variant =>
      source.toLowerCase().includes(variant.toLowerCase())
    );
  }

  // Helper: Generate date range array
  private generateDateRange(startDate: string, endDate: string): string[] {
    const dates = [];
    let currentDate = new Date(startDate);
    const end = new Date(endDate);

    while (currentDate < end) {
      dates.push(currentDate.toISOString().split('T')[0]);
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return dates;
  }

  // Delete Booking.com booking by sourceBookingId
  async deleteBookingComBookings(dto: DeleteBookingComBookingsDto) {
    console.log('[DELETE_BOOKING_COM] Starting deletion process', dto);

    // 1. Find the booking by sourceBookingId or _id
    const booking = await this.bookingOtherOTARespository.findOne({
      $or: [
        { sourceBookingId: dto.sourceBookingId },
        ...(dto._id ? [{ _id: new ObjectId(dto._id) }] : []),
      ],
      status: true,
      deleted: false,
    });

    if (!booking) {
      throw new Error(`Booking with sourceBookingId ${dto.sourceBookingId} not found`);
    }

    // 2. Verify it's a Booking.com booking
    if (!this.isBookingComSource(booking.source)) {
      throw new Error('Only Booking.com bookings can be deleted via this endpoint');
    }

    // 3. Check if BDC rate plan exists for this property
    console.log(`[DELETE_BOOKING_COM] Checking if BDC rate plan exists for property: ${booking.propertyId}`);
    try {
      const bdcRatePlanCheck = await lastValueFrom(
        this.channelManagerXClient.send('checkBDCRatePlan', {
          propertyId: booking.propertyId.toString(),
        })
      );

      if (!bdcRatePlanCheck?.hasBDCRatePlan) {
        console.log(`[DELETE_BOOKING_COM] No BDC rate plan found for property: ${booking.propertyId}`);
        throw new Error(`No BDC rate plan found for property ${booking.propertyId}. Cannot proceed with deletion.`);
      }
      console.log(`[DELETE_BOOKING_COM] BDC rate plan found: ${bdcRatePlanCheck.ratePlanId}`);
    } catch (error) {
      if (error.message?.includes('No BDC rate plan found')) {


      }
      console.error(`[DELETE_BOOKING_COM] Error checking BDC rate plan:`, error);
      throw new Error(`Failed to verify BDC rate plan for property ${booking.propertyId}`);
    }

    console.log(`[DELETE_BOOKING_COM] Found Booking.com booking: ${booking._id}`);

    await this.bookingOtherOTARespository.findOneAndUpdate(
      { _id: booking._id },
      {
        $set: {
          bookingStatus: BookingStatus.BDC_REMOVED
        }
      }
    );

    // 4. Unblock dates in property DB
    try {
      await lastValueFrom(
        this.propertyClient.send('removeOtaBookingBlock', {
          propertyId: booking.propertyId.toString(),
          bookingId: booking._id.toString(),
        })
      );
      console.log(`[DELETE_BOOKING_COM] Removed block for booking ${booking._id}`);
    } catch (error) {
      console.error(`[DELETE_BOOKING_COM] Error removing block:`, error);
    }

    // 5. Generate date range from booking's check-in to check-out
    const startDate = dayjs(booking.checkInDate).format('YYYY-MM-DD');
    const endDate = dayjs(booking.checkOutDate).format('YYYY-MM-DD');
    const dates = this.generateDateRange(startDate, endDate);

    // 6. Update inventory and apply stop sell
    // Step 1: Set inventory = 1 (open for ALL channels)
    console.log('[DELETE_BOOKING_COM] Setting inventory to 1 for all channels...');

    try {
      await lastValueFrom(
        this.propertyClient.send('updateInventory', {
          propertyId: booking.propertyId.toString(),
          dates: dates,
          availability: 1, // Open inventory globally
        })
      );
      console.log('[DELETE_BOOKING_COM] Inventory set to 1');
    } catch (error) {
      console.error('[DELETE_BOOKING_COM] Error setting inventory:', error);
    }

    // Step 2: Apply STOP SELL to Booking.com rate_plan_id only
    console.log('[DELETE_BOOKING_COM] Applying stop sell to Booking.com rate plan...');

    try {
      await lastValueFrom(
        this.propertyClient.send('applyStopSell', {
          propertyId: booking.propertyId.toString(),
          dates: dates,
          channel: 'BOOKING_COM', // Will resolve to Booking.com rate_plan_id
        })
      );
      console.log('[DELETE_BOOKING_COM] Stop sell applied to Booking.com');
    } catch (error) {
      console.error('[DELETE_BOOKING_COM] Error applying stop sell:', error);
    }

    // Log Activity
    emitPropertyActivityLog(this.propertyClient, {
      propertyId: booking.propertyId.toString(),
      user: {
        source: 'System',
      },
      eventType: 'booking',
      source: 'booking_service',
      changes: {
        bookingId: dto.sourceBookingId,
        reason: 'Deleted Booking.com booking',
      },
      description: `Other OTA Booking deleted for ${dto.sourceBookingId}`,
    });

    return {
      success: true,
      deleted: 1,
      bookingId: booking._id.toString(),
      sourceBookingId: dto.sourceBookingId,
      propertyId: booking.propertyId.toString(),
      dates: { startDate, endDate },
      message: `Deleted Booking.com booking ${dto.sourceBookingId}. Inventory opened, stop sell applied to Booking.com`,
    };
  }

  // Remove stop sell from Booking.com (reopen Booking.com)
  async removeStopSell(dto: { sourceBookingId: string, _id?: string }) {
    console.log('[REMOVE_STOP_SELL] Starting', dto);

    // 1. Find the booking by sourceBookingId
   const booking = await this.bookingOtherOTARespository.findOne({
      $or: [
        { sourceBookingId: dto.sourceBookingId },
        ...(dto._id ? [{ _id: new ObjectId(dto._id) }] : []),
      ],
      status: true,
      deleted: false,
    });

    if (!booking) {
      throw new Error(`Booking with sourceBookingId ${dto.sourceBookingId} not found`);
    }

    console.log(`[REMOVE_STOP_SELL] Found booking: ${booking._id}`);

    // 2. Generate date range from booking's check-in to check-out
    const startDate = dayjs(booking.checkInDate).format('YYYY-MM-DD');
    const endDate = dayjs(booking.checkOutDate).format('YYYY-MM-DD');
    const dates = this.generateDateRange(startDate, endDate);

    console.log(`[REMOVE_STOP_SELL] Removing stop sell for ${dates.length} dates`);

    // 3. Remove stop sell from Booking.com (set stop_sell = false)
    try {
      await lastValueFrom(
        this.propertyClient.send('removeChannelStopSell', {
          propertyId: booking.propertyId.toString(),
          dates: dates,
          channel: 'BOOKING_COM',
        })
      );
      console.log('[REMOVE_STOP_SELL] Successfully removed stop sell from Booking.com');
    } catch (error) {
      console.error('[REMOVE_STOP_SELL] Error removing stop sell:', error);
      throw error;
    }

    return {
      success: true,
      bookingId: booking._id.toString(),
      sourceBookingId: dto.sourceBookingId,
      propertyId: booking.propertyId.toString(),
      dates: { startDate, endDate },
      message: `Removed stop sell from Booking.com for booking ${dto.sourceBookingId}. Booking.com is now open.`,
    };
  }

  async addNotes(id: Types.ObjectId, notes: string) {
    return await this.bookingOtherOTARespository.addNotes(id, notes);
  }
}
