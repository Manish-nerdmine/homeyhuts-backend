import {
  BlockDetailsStatus,
  BlockHistoryType,
  BlockType,
  BOOKING_SERVICE,
  CHANNEL_MANAGER_SERVICE_X,
  ClusterBlockDetailsStatus,
  getSpecificDates,
  PropertyBlockDateDocument,
  UserDocument
} from '@app/common';
import { BadRequestException, forwardRef, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { convertTo24Hour } from 'apps/booking/src/utils';
import { Model, Types } from 'mongoose';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PropertyActivityEventType, PropertyActivitySource } from '@app/common';

import { PropertyRepository } from '../property/property.repository';
import { PropertyService } from '../property/property.service';

import { PropertyBlockDate } from '@app/common/interfaces/property.interface';
import { ClientProxy } from '@nestjs/microservices';
import { InjectModel } from '@nestjs/mongoose';
import { ObjectId } from 'mongodb';
import { lastValueFrom } from 'rxjs';
import { PropertyBlockHistoryService } from '../propertyBlockHistory/propertyBlockHistory.service';
import { PropertyClusterService } from '../propertyCluster/propertyCluster.service';
import { PropertyClusterMappingService } from '../propertyClusterMapping/propertyClusterMapping.service';
import { shouldUnblock6BR } from '../utils';
import { BulkMultiPropertyBlockDateDto, BulkMultiPropertyUnblockDateDto } from './dto/bulkMultiPropertyBlockDate.dto';
import { CheckBookingDateDto } from './dto/checkBookingDate.dto';
import { DeleteBookedBlockDateDto } from './dto/deleteBookedBlockDate.dto';
import { GetPropertyBlockDateDto } from './dto/getPropertyBlockDate.dto';
import {
  BlockDateReasonUpdateDto,
  CreatePropertyBlockDateDto,
  CreatePropertyBlockDateRangeDto,
  CreatePropertyBulkAvailabilityDto,
  DeletePropertyBlockDateDto,
  DeletePropertyBlockDateRangeDto,
  UpdateBlockDateReasonsByIdDto,
  UpdateBlockDateReasonsDto,
} from './dto/propertyBlockDate.dto';
import { UpdateBookingDateDto } from './dto/updateBookingDate.dto';
import { PropertyBlockDateRepository } from './propertyBlockDate.repository';

interface BlockDocument {
  _id: Types.ObjectId;
  status?: boolean;
  deleted?: boolean | null;
  deletedAt?: null | Date;
  blockType: string;
  reason?: string;
  startDate: Date;
  endDate: Date;
  propertyId?: Types.ObjectId;
  bookingId?: Types.ObjectId;
  blockId: string;
  createdAt?: Date;
  updatedAt?: Date;
}

type PartialBlockDocument = Partial<BlockDocument>;

interface ParsedBlock extends Omit<BlockDocument, 'startDate' | 'endDate'> {
  startDate: Date;
  endDate: Date;
  startTime: number;
  endTime: number;
}

interface BlockDateOperationResult {
  blocksToCreate: Partial<BlockDocument>[];
  blockIdsToRemove: Types.ObjectId[];
  datesRemovedFromParent: Date[];
}

interface ComputeBlockUpdatesResult {
  pullBlockIds: Types.ObjectId[];
  pushBlocks: PartialBlockDocument[];
  updatedBlockDates: PartialBlockDocument[];
}

interface Segment {
  start: number;
  end: number;
}



@Injectable()
export class PropertyBlockDateService {
  constructor(
    @InjectModel(PropertyBlockDateDocument.name)
    private readonly propertyBlockDateModel: Model<PropertyBlockDateDocument>,
    private readonly propertyBlockDateRepository: PropertyBlockDateRepository,
    @Inject(forwardRef(() => PropertyService))
    private readonly propertyService: PropertyService,
    private readonly propertyRepository: PropertyRepository,
    @Inject(BOOKING_SERVICE)
    private readonly bookingClient: ClientProxy,
    @Inject(CHANNEL_MANAGER_SERVICE_X)
    private readonly channelManagerXClient: ClientProxy,
    private readonly propertyBlockHistoryService: PropertyBlockHistoryService,
    private readonly propertyClusterMappingService: PropertyClusterMappingService,
    private readonly propertyClusterService: PropertyClusterService,
    private readonly eventEmitter: EventEmitter2,
  ) { }

  private toUtcMidnight(date: Date): Date {
    const d = new Date(date);
    d.setUTCHours(0, 0, 0, 0);
    return d;
  }

  private isClusterPropagationReason(reason?: string): boolean {
    return (
      reason === 'Parent Listing Blocked' ||
      reason === 'Child Listing Blocked' ||
      reason === 'Parent Property Blocked' ||
      reason === 'Child Property Blocked'
    );
  }

  private isDerivedClusterBlock(
    block?:
      | {
        blockType?: string;
        bookingId?: Types.ObjectId | string | null;
        reason?: string;
      }
      | null,
  ): boolean {
    return (
      !!block &&
      block.blockType === BlockType.BLOCK &&
      !block.bookingId &&
      this.isClusterPropagationReason(block.reason)
    );
  }

  private isDirectManualBlock(
    block?:
      | {
        blockType?: string;
        bookingId?: Types.ObjectId | string | null;
        reason?: string;
      }
      | null,
  ): boolean {
    return (
      !!block &&
      block.blockType === BlockType.BLOCK &&
      !block.bookingId &&
      !this.isClusterPropagationReason(block.reason)
    );
  }

  private shouldDirectManualOverrideBlock(
    newBlock?:
      | {
        blockType?: string;
        bookingId?: Types.ObjectId | string | null;
        reason?: string;
      }
      | null,
    existingBlock?:
      | {
        blockType?: string;
        bookingId?: Types.ObjectId | string | null;
        reason?: string;
      }
      | null,
  ): boolean {
    return this.isDirectManualBlock(newBlock) && this.isDerivedClusterBlock(existingBlock);
  }

  private getBlockPropertyKey(block: { propertyId?: Types.ObjectId | string | null }): string {
    if (!block?.propertyId) {
      return 'unknown-property';
    }

    return block.propertyId.toString();
  }

  private mergeSegments(segments: Segment[]): Segment[] {
    if (segments.length === 0) {
      return [];
    }

    const sorted = [...segments]
      .filter((segment) => segment.end > segment.start)
      .sort((a, b) => a.start - b.start);

    if (sorted.length === 0) {
      return [];
    }

    const merged: Segment[] = [{ ...sorted[0] }];

    for (const segment of sorted.slice(1)) {
      const last = merged[merged.length - 1];

      if (segment.start <= last.end) {
        last.end = Math.max(last.end, segment.end);
        continue;
      }

      merged.push({ ...segment });
    }

    return merged;
  }

  private subtractIntervalsFromRange(start: number, end: number, intervals: Segment[]): Segment[] {
    if (end <= start) {
      return [];
    }

    const clippedIntervals = intervals
      .map((interval) => ({
        start: Math.max(start, interval.start),
        end: Math.min(end, interval.end),
      }))
      .filter((interval) => interval.end > interval.start);

    if (clippedIntervals.length === 0) {
      return [{ start, end }];
    }

    const mergedIntervals = this.mergeSegments(clippedIntervals);
    const remaining: Segment[] = [];
    let cursor = start;

    for (const interval of mergedIntervals) {
      if (interval.end <= cursor) {
        continue;
      }

      if (interval.start > cursor) {
        remaining.push({ start: cursor, end: interval.start });
      }

      cursor = Math.max(cursor, interval.end);
      if (cursor >= end) {
        break;
      }
    }

    if (cursor < end) {
      remaining.push({ start: cursor, end });
    }

    return remaining;
  }

  public resolveBlockDisplayConflicts<
    T extends {
      startDate: Date | string;
      endDate: Date | string;
      blockType?: string;
      reason?: string;
      bookingId?: Types.ObjectId | string | null;
      propertyId?: Types.ObjectId | string | null;
    },
  >(blocks: T[]): T[] {
    if (!Array.isArray(blocks) || blocks.length === 0) {
      return [];
    }

    const directManualIntervalsByProperty = new Map<string, Segment[]>();

    for (const block of blocks) {
      if (!this.isDirectManualBlock(block)) {
        continue;
      }

      const propertyKey = this.getBlockPropertyKey(block);
      const intervals = directManualIntervalsByProperty.get(propertyKey) ?? [];
      intervals.push({
        start: new Date(block.startDate).getTime(),
        end: new Date(block.endDate).getTime(),
      });
      directManualIntervalsByProperty.set(propertyKey, intervals);
    }

    for (const [propertyKey, intervals] of directManualIntervalsByProperty.entries()) {
      directManualIntervalsByProperty.set(propertyKey, this.mergeSegments(intervals));
    }

    const resolvedBlocks: T[] = [];

    for (const block of blocks) {
      if (!this.isDerivedClusterBlock(block)) {
        resolvedBlocks.push(block);
        continue;
      }

      const propertyKey = this.getBlockPropertyKey(block);
      const manualIntervals = directManualIntervalsByProperty.get(propertyKey) ?? [];

      if (manualIntervals.length === 0) {
        resolvedBlocks.push(block);
        continue;
      }

      const remainingSegments = this.subtractIntervalsFromRange(
        new Date(block.startDate).getTime(),
        new Date(block.endDate).getTime(),
        manualIntervals,
      );

      for (const segment of remainingSegments) {
        resolvedBlocks.push({
          ...block,
          startDate: new Date(segment.start),
          endDate: new Date(segment.end),
        });
      }
    }

    return resolvedBlocks;
  }

  private isRangeCoveredByBlocks(
    blocks: Array<{ startDate: Date; endDate: Date }>,
    rangeStart: Date,
    rangeEnd: Date,
  ): boolean {
    const normalizedStart = this.toUtcMidnight(rangeStart).getTime();
    const normalizedEnd = this.toUtcMidnight(rangeEnd).getTime();

    if (normalizedStart >= normalizedEnd) {
      return true;
    }

    const intervals = (blocks || [])
      .map((block) => ({
        start: this.toUtcMidnight(new Date(block.startDate)).getTime(),
        end: this.toUtcMidnight(new Date(block.endDate)).getTime(),
      }))
      .filter((interval) => interval.end > normalizedStart && interval.start < normalizedEnd)
      .sort((a, b) => a.start - b.start);

    if (intervals.length === 0) {
      return false;
    }

    let coverageCursor = normalizedStart;

    for (const interval of intervals) {
      if (interval.end <= coverageCursor) {
        continue;
      }

      if (interval.start > coverageCursor) {
        return false;
      }

      coverageCursor = Math.max(coverageCursor, interval.end);

      if (coverageCursor >= normalizedEnd) {
        return true;
      }
    }

    return coverageCursor >= normalizedEnd;
  }

  // //New Code
  async getPropertyBlockDates(getPropertyBlockDateDto: GetPropertyBlockDateDto, year?: string) {
    const propertyId = await this.propertyService.getPropertyId({
      propertySerialId: getPropertyBlockDateDto?.propertySerialId,
    });

    if (!propertyId) {
      throw new BadRequestException('Property Not Found');
    }

    const rawData = await this.propertyBlockDateRepository.getPropertyBlockDateList(
      propertyId?._id,
      year,
    );

    const data = this.resolveBlockDisplayConflicts(
      rawData.map((item: any) =>
        typeof item?.toObject === 'function' ? item.toObject() : { ...item },
      ),
    );

    // Merge/snap ranges when blockId or bookingId is the same
    const getKey = (item: any) => {
      if (this.isClusterPropagationReason(item?.reason) && !item?.bookingId) {
        return `propagation:${item?.propertyId?.toString?.() ?? item?.propertyId}:${item?.blockType}:${item?.reason}`;
      }
      if (item?.bookingId) return `booking:${item.bookingId.toString()}`;
      if (item?.blockId) return `block:${item.blockId}`;
      return `row:${item._id?.toString?.() ?? Math.random()}`;
    };
    const groups = new Map<string, any[]>();
    for (const item of data) {
      const key = getKey(item);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(item);
    }
    const mergedRanges: any[] = [];
    for (const [, items] of groups) {
      items.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
      let current: any | null = null;
      for (const next of items) {
        if (!current) {
          current = next;
          continue;
        }
        const currentEnd = new Date(current.endDate).getTime();
        const nextStart = new Date(next.startDate).getTime();
        // Merge only when there is overlap or no gap between current and next
        if (nextStart <= currentEnd) {
          const nextEnd = new Date(next.endDate).getTime();
          if (nextEnd > currentEnd) {
            current.endDate = new Date(nextEnd);
          }
        } else {
          mergedRanges.push(current);
          current = next;
        }
      }
      if (current) mergedRanges.push(current);
    }

    const bookingIds = mergedRanges
      .filter((item) => item.bookingId && item.blockType !== BlockType.MANUAL_DIRECT_BOOKING)
      .map((item) => item.bookingId.toString());

    const manualBookingIds = mergedRanges
      .filter((item) => item.blockType === BlockType.MANUAL_DIRECT_BOOKING && item.bookingId)
      .map((item) => item.bookingId.toString());

    const otherOtaBookingIds = mergedRanges
      .filter((item) => item.blockType === BlockType.OTHEROTA && item.bookingId)
      .map((item) => item.bookingId.toString());

    let bookingDetailMap = new Map();
    let manualBookingDetailMap = new Map();

    if (bookingIds?.length > 0) {
      const bookingDetail: any = await lastValueFrom(
        this.bookingClient.send('getBookingsDetail', bookingIds),
      );

      bookingDetailMap = new Map(bookingDetail.map((detail) => [detail._id.toString(), detail]));
    }

    if (manualBookingIds?.length > 0) {
      const manualBookingDetail: any = await lastValueFrom(
        this.bookingClient.send('getManualBookingDetails', manualBookingIds),
      );

      manualBookingDetailMap = new Map(manualBookingDetail.map((detail) => [detail._id.toString(), detail]));
    }

    let otherOtaDetailMap = new Map();
    if (otherOtaBookingIds?.length > 0) {
      const otherOtaDetails = this.bookingClient.send(
        'getOtherOtaBookingDetail',
        otherOtaBookingIds,
      );
      const otherOtaDetail: any = await lastValueFrom(otherOtaDetails);

      otherOtaDetailMap = new Map(otherOtaDetail.map((detail) => [detail._id.toString(), detail]));
    }

    const mergedData = mergedRanges.map((item) => {
      const bookingIdStr = item.bookingId ? item.bookingId.toString() : null;

      const otherOtaDetail = bookingIdStr ? otherOtaDetailMap.get(bookingIdStr) || null : null;
      const manualBookingDetail = bookingIdStr ? manualBookingDetailMap.get(bookingIdStr) || null : null;

      const finalBookingDetail =
        item.blockType === BlockType.OTHEROTA
          ? otherOtaDetail
          : item.blockType === BlockType.MANUAL_DIRECT_BOOKING
            ? manualBookingDetail
            : bookingDetailMap.get(bookingIdStr) || null;

      const limitedBookingDetail = finalBookingDetail
        ? {
          _id: finalBookingDetail?._id,
          bookingId: finalBookingDetail?.bookingId,
          formattedBookingId: finalBookingDetail?.formattedBookingId,
          checkInDate: finalBookingDetail?.checkInDate,
          checkOutDate: finalBookingDetail?.checkOutDate,
          guestDetails: finalBookingDetail?.guestDetails,
          priceDetails: {
            totalAmount: item.blockType === BlockType.MANUAL_DIRECT_BOOKING
              ? finalBookingDetail?.totalAmount
              : finalBookingDetail?.priceDetails?.totalPrice,
            // ownerPayout: finalBookingDetail?.priceDetails.ownerPayout,
          },
          source: finalBookingDetail?.source,
          sourceBookingId: finalBookingDetail?.sourceBookingId,
          bookingContactDetail: finalBookingDetail?.bookingContactDetail,
        }
        : null;

      return {
        ...item,
        bookingDetail: limitedBookingDetail,
      };
    });

    return mergedData;
  }



  async checkPropertyBlockDates(propertyId: Types.ObjectId) {
    return await this.propertyBlockDateRepository.checkPropertyBlockDate(propertyId);
  }

  async getBlockedProperties(check_in_date: Date, check_in_out: Date) {
    return await this.propertyBlockDateRepository.getBlockedProperties(
      new Date(check_in_date),
      new Date(check_in_out),
    );
  }

  // async updateBookingBlockDate(updateBookingDateDto: UpdateBookingDateDto) {
  //   const existingRecord = await this.propertyBlockDateRepository.findOverlappingRecord(
  //     updateBookingDateDto?.startDate,
  //     updateBookingDateDto?.endDate,
  //     updateBookingDateDto?.propertyId,
  //   );

  //   if (existingRecord?.length > 0) {
  //     return false;
  //   }

  //   const propertyDetail: any = await this.propertyService.getPropertyDetail(
  //     updateBookingDateDto?.propertyId,
  //   );

  //   const startDate = new Date(updateBookingDateDto.startDate);
  //   const endDate = new Date(updateBookingDateDto.endDate);
  //   const checkInTime = convertTo24Hour(propertyDetail.checkIn);
  //   const checkOutTime = convertTo24Hour(propertyDetail.checkOut);
  //   const startDateTime = new Date(startDate);
  //   startDateTime.setUTCHours(0, 0, 0, 0);
  //   const endDateTime = new Date(endDate);
  //   endDateTime.setUTCHours(0, 0, 0, 0);

  //   const blockData = {
  //     blockType: updateBookingDateDto.blockType,
  //     reason: updateBookingDateDto.reason,
  //     startDate: startDateTime,
  //     endDate: endDateTime,
  //     propertyId: updateBookingDateDto?.propertyId,
  //     bookingId: updateBookingDateDto?.bookingId,
  //     blockId: updateBookingDateDto?.blockId ? updateBookingDateDto?.blockId : null,
  //   };

  //   const insertedRecords = await this.propertyBlockDateRepository.createBlockdates([blockData]);

  //   // Now also update the property document's blockDates array with smart split logic
  //   // Get existing block dates from property document to handle splitting
  //   const propertyDoc = await this.propertyRepository.findOne({ _id: updateBookingDateDto.propertyId });
  //   const existingPropertyBlocks = (propertyDoc?.blockDates || []).filter(
  //     (bd: any) =>
  //       bd.status === true &&
  //       bd.deleted === false &&
  //       new Date(bd.startDate) < endDateTime &&
  //       new Date(bd.endDate) > startDateTime
  //   );

  //   const propertyBlocksToAdd = [];

  //   // Smart split: Handle overlapping blocks by splitting them
  //   for (const existingBlock of existingPropertyBlocks) {
  //     const existingStart = new Date((existingBlock.startDate as any).getTime());
  //     const existingEnd = new Date((existingBlock.endDate as any).getTime());

  //     // Check if there's a part BEFORE the new block
  //     if (existingStart < startDateTime) {
  //       propertyBlocksToAdd.push({
  //         _id: new ObjectId(),
  //         status: true,
  //         deleted: false,
  //         blockType: existingBlock.blockType,
  //         reason: existingBlock.reason,
  //         startDate: existingStart,
  //         endDate: new Date(Math.min(startDateTime.getTime(), existingEnd.getTime())),
  //         propertyId: updateBookingDateDto.propertyId,
  //         bookingId: existingBlock.bookingId,
  //         blockId: existingBlock.blockId,
  //         createdAt: new Date(),
  //         updatedAt: new Date(),
  //       });
  //     }

  //     // Check if there's a part AFTER the new block
  //     if (existingEnd > endDateTime) {
  //       propertyBlocksToAdd.push({
  //         _id: new ObjectId(),
  //         status: true,
  //         deleted: false,
  //         blockType: existingBlock.blockType,
  //         reason: existingBlock.reason,
  //         startDate: new Date(Math.max(endDateTime.getTime(), existingStart.getTime())),
  //         endDate: existingEnd,
  //         propertyId: updateBookingDateDto.propertyId,
  //         bookingId: existingBlock.bookingId,
  //         blockId: existingBlock.blockId,
  //         createdAt: new Date(),
  //         updatedAt: new Date(),
  //       });
  //     }
  //   }

  //   // Remove overlapping blocks from property document's blockDates array
  //   await this.propertyRepository.findOneAndUpdate(
  //     { _id: updateBookingDateDto.propertyId },
  //     {
  //       $pull: {
  //         blockDates: {
  //           status: true,
  //           deleted: false,
  //           $or: [
  //             { startDate: { $lt: endDateTime }, endDate: { $gt: startDateTime } },
  //           ],
  //         },
  //       },
  //     },
  //   );

  //   // Prepare all blocks to add to property document (new block + split blocks)
  //   const allPropertyBlocks = [
  //     {
  //       _id: new ObjectId(),
  //       status: true,
  //       deleted: false,
  //       blockType: updateBookingDateDto.blockType,
  //       reason: updateBookingDateDto.reason,
  //       startDate: startDateTime,
  //       endDate: endDateTime,
  //       propertyId: updateBookingDateDto.propertyId,
  //       bookingId: updateBookingDateDto.bookingId,
  //       blockId: updateBookingDateDto.blockId || '',
  //       createdAt: new Date(),
  //       updatedAt: new Date(),
  //     },
  //     ...propertyBlocksToAdd,
  //   ];

  //   // Add all blocks to property document's blockDates array in one operation
  //   if (allPropertyBlocks?.length > 0) {
  //     await this.propertyRepository.findOneAndUpdate(
  //       { _id: updateBookingDateDto.propertyId },
  //       {
  //         $push: {
  //           blockDates: { $each: allPropertyBlocks },
  //         },
  //       },
  //     );
  //   }

  //   // Expand range back to individual dates for response (backward compatibility)
  //   const expandedResponse = [];
  //   let currentDate = new Date(startDate);

  //   while (currentDate < endDate) {
  //     const dailyStartDateTime = new Date(
  //       currentDate.toISOString().split('T')[0] + 'T' + checkInTime + 'Z',
  //     );

  //     const nextDate = new Date(currentDate);
  //     nextDate.setDate(nextDate.getDate() + 1);
  //     let dailyEndDateTime = new Date(nextDate.toISOString().split('T')[0] + 'T' + checkOutTime + 'Z');

  //     if (nextDate > endDate) {
  //       dailyEndDateTime = endDate;
  //     }

  //     if (currentDate.toISOString().split('T')[0] !== endDate.toISOString().split('T')[0]) {
  //       expandedResponse.push({
  //         ...insertedRecords[0],
  //         startDate: dailyStartDateTime,
  //         endDate: dailyEndDateTime,
  //       });
  //     }

  //     currentDate.setDate(currentDate.getDate() + 1);
  //   }

  //   return expandedResponse;
  // }
  // dates:[[2025-10-01,2025-10-10],[2025-10-11,2025-10-20]]


  // async updateBookingBlockDate(updateBookingDateDto: UpdateBookingDateDto) {
  //   // Check for overlapping records
  //   const existingRecord = await this.propertyBlockDateRepository.findOverlappingRecord(
  //     updateBookingDateDto?.startDate,
  //     updateBookingDateDto?.endDate,
  //     updateBookingDateDto?.propertyId,
  //   );

  //   if (existingRecord?.length > 0) {
  //     return false;
  //   }

  //   // Get property details
  //   const propertyDetail: any = await this.propertyService.getPropertyDetail(
  //     updateBookingDateDto?.propertyId,
  //   );

  //   // Prepare dates
  //   const startDate = new Date(updateBookingDateDto.startDate);
  //   const endDate = new Date(updateBookingDateDto.endDate);
  //   const checkInTime = convertTo24Hour(propertyDetail.checkIn);
  //   const checkOutTime = convertTo24Hour(propertyDetail.checkOut);

  //   const startDateTime = new Date(startDate);
  //   startDateTime.setUTCHours(0, 0, 0, 0);

  //   const endDateTime = new Date(endDate);
  //   endDateTime.setUTCHours(0, 0, 0, 0);

  //   // Prepare block data
  //   const blockData = {
  //     blockType: updateBookingDateDto.blockType,
  //     reason: updateBookingDateDto.reason,
  //     startDate: startDateTime,
  //     endDate: endDateTime,
  //     propertyId: updateBookingDateDto?.propertyId,
  //     bookingId: updateBookingDateDto?.bookingId,
  //     blockId: updateBookingDateDto?.blockId ? updateBookingDateDto?.blockId : null,
  //   };

  //   // FIX: Create only ONE record using create() instead of createBlockdates()
  //   // If your repository has a create() or save() method, use that instead
  //   const insertedRecord = await this.propertyBlockDateRepository.create(blockData);

  //   // Alternative fix if you must use createBlockdates:
  //   // Check if it returns array, only take first element
  //   // const insertedRecords = await this.propertyBlockDateRepository.createBlockdates([blockData]);
  //   // const insertedRecord = Array.isArray(insertedRecords) ? insertedRecords[0] : insertedRecords;

  //   // Handle property document's blockDates array with smart split logic
  //   const propertyDoc = await this.propertyRepository.findOne({
  //     _id: updateBookingDateDto.propertyId
  //   });

  //   const existingPropertyBlocks = (propertyDoc?.blockDates || []).filter(
  //     (bd: any) =>
  //       bd.status === true &&
  //       bd.deleted === false &&
  //       new Date(bd.startDate) < endDateTime &&
  //       new Date(bd.endDate) > startDateTime
  //   );

  //   const propertyBlocksToAdd = [];

  //   // Smart split: Handle overlapping blocks by splitting them
  //   for (const existingBlock of existingPropertyBlocks) {
  //     const existingStart = new Date((existingBlock.startDate as any).getTime());
  //     const existingEnd = new Date((existingBlock.endDate as any).getTime());

  //     // Check if there's a part BEFORE the new block
  //     if (existingStart < startDateTime) {
  //       propertyBlocksToAdd.push({
  //         _id: new ObjectId(),
  //         status: true,
  //         deleted: false,
  //         blockType: existingBlock.blockType,
  //         reason: existingBlock.reason,
  //         startDate: existingStart,
  //         endDate: new Date(Math.min(startDateTime.getTime(), existingEnd.getTime())),
  //         propertyId: updateBookingDateDto.propertyId,
  //         bookingId: existingBlock.bookingId,
  //         blockId: existingBlock.blockId,
  //         createdAt: new Date(),
  //         updatedAt: new Date(),
  //       });
  //     }

  //     // Check if there's a part AFTER the new block
  //     if (existingEnd > endDateTime) {
  //       propertyBlocksToAdd.push({
  //         _id: new ObjectId(),
  //         status: true,
  //         deleted: false,
  //         blockType: existingBlock.blockType,
  //         reason: existingBlock.reason,
  //         startDate: new Date(Math.max(endDateTime.getTime(), existingStart.getTime())),
  //         endDate: existingEnd,
  //         propertyId: updateBookingDateDto.propertyId,
  //         bookingId: existingBlock.bookingId,
  //         blockId: existingBlock.blockId,
  //         createdAt: new Date(),
  //         updatedAt: new Date(),
  //       });
  //     }
  //   }

  //   // Remove overlapping blocks from property document's blockDates array
  //   await this.propertyRepository.findOneAndUpdate(
  //     { _id: updateBookingDateDto.propertyId },
  //     {
  //       $pull: {
  //         blockDates: {
  //           status: true,
  //           deleted: false,
  //           $or: [
  //             { startDate: { $lt: endDateTime }, endDate: { $gt: startDateTime } },
  //           ],
  //         },
  //       },
  //     },
  //   );

  //   // Prepare all blocks to add to property document (new block + split blocks)
  //   const allPropertyBlocks = [
  //     {
  //       _id: new ObjectId(),
  //       status: true,
  //       deleted: false,
  //       blockType: updateBookingDateDto.blockType,
  //       reason: updateBookingDateDto.reason,
  //       startDate: startDateTime,
  //       endDate: endDateTime,
  //       propertyId: updateBookingDateDto.propertyId,
  //       bookingId: updateBookingDateDto.bookingId,
  //       blockId: updateBookingDateDto.blockId || '',
  //       createdAt: new Date(),
  //       updatedAt: new Date(),
  //     },
  //     ...propertyBlocksToAdd,
  //   ];

  //   // Add all blocks to property document's blockDates array in one operation
  //   if (allPropertyBlocks?.length > 0) {
  //     await this.propertyRepository.findOneAndUpdate(
  //       { _id: updateBookingDateDto.propertyId },
  //       {
  //         $push: {
  //           blockDates: { $each: allPropertyBlocks },
  //         },
  //       },
  //     );
  //   }

  //   // Expand range back to individual dates for response (backward compatibility)
  //   const expandedResponse = [];
  //   let currentDate = new Date(startDate);

  //   while (currentDate < endDate) {
  //     const dailyStartDateTime = new Date(
  //       currentDate.toISOString().split('T')[0] + 'T' + checkInTime + 'Z',
  //     );

  //     const nextDate = new Date(currentDate);
  //     nextDate.setDate(nextDate.getDate() + 1);
  //     let dailyEndDateTime = new Date(
  //       nextDate.toISOString().split('T')[0] + 'T' + checkOutTime + 'Z'
  //     );

  //     if (nextDate > endDate) {
  //       dailyEndDateTime = endDate;
  //     }

  //     if (currentDate.toISOString().split('T')[0] !== endDate.toISOString().split('T')[0]) {
  //       expandedResponse.push({
  //         ...insertedRecord,
  //         startDate: dailyStartDateTime,
  //         endDate: dailyEndDateTime,
  //       });
  //     }

  //     currentDate.setDate(currentDate.getDate() + 1);
  //   }

  //   return expandedResponse;
  // }
  async updateBookingBlockDate(updateBookingDateDto: UpdateBookingDateDto) {
    try {
      // Get property details
      const propertyDetail: any = await this.propertyService.getPropertyDetail(
        updateBookingDateDto?.propertyId,
      );


      // Prepare dates
      const startDate = new Date(updateBookingDateDto.startDate);
      const endDate = new Date(updateBookingDateDto.endDate);

      // Validate date range

      const checkInTime = convertTo24Hour(propertyDetail.checkIn);
      const checkOutTime = convertTo24Hour(propertyDetail.checkOut);

      const startDateTime = new Date(startDate);
      startDateTime.setUTCHours(0, 0, 0, 0);

      const endDateTime = new Date(endDate);
      endDateTime.setUTCHours(0, 0, 0, 0);

      const existingRecord = await this.propertyBlockDateRepository.findOverlappingRecord(
        startDateTime,
        endDateTime,
        updateBookingDateDto?.propertyId,
      );

      if (existingRecord?.length > 0) {
        return false;
      }


      // Prepare block data for the separate collection
      const blockData = {
        blockType: updateBookingDateDto.blockType,
        reason: updateBookingDateDto.reason,
        startDate: startDateTime,
        endDate: endDateTime,
        propertyId: updateBookingDateDto?.propertyId,
        bookingId: updateBookingDateDto?.bookingId,
        blockId: updateBookingDateDto?.blockId ? updateBookingDateDto?.blockId : null,
      };

      // Create record in separate block dates collection
      const insertedRecord = await this.propertyBlockDateRepository.create(blockData);

      // ===================================================================
      // SMART MERGE LOGIC FOR PARENT PROPERTY'S EMBEDDED BLOCKDATES ARRAY
      // ===================================================================

      // Get current property document
      const propertyDoc = await this.propertyRepository.findOne({
        _id: updateBookingDateDto.propertyId
      });

      // Find all existing blocks that overlap with the new block
      const existingPropertyBlocks = (propertyDoc?.blockDates || []).filter(
        (bd: any) =>
          bd.status === true &&
          bd.deleted === false &&
          new Date(bd.startDate) < endDateTime &&
          new Date(bd.endDate) > startDateTime
      );

      // Collect all blocks to merge (existing overlapping + new block)
      const blocksToMerge = [
        // Map existing overlapping blocks
        ...existingPropertyBlocks.map(eb => ({
          startDate: eb.startDate as unknown as Date,
          endDate: eb.endDate as unknown as Date,
          blockType: eb.blockType,
          reason: eb.reason,
          bookingId: eb.bookingId,
          blockId: eb.blockId,
        })),
        // Add the new block
        {
          startDate: startDateTime,
          endDate: endDateTime,
          blockType: updateBookingDateDto.blockType,
          reason: updateBookingDateDto.reason,
          bookingId: updateBookingDateDto.bookingId,
          blockId: updateBookingDateDto.blockId,
        }
      ];

      // Sort blocks by start date
      blocksToMerge.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

      // Merge overlapping or adjacent blocks
      const mergedBlocks = [];
      if (blocksToMerge.length > 0) {
        let currentMerged = { ...blocksToMerge[0] };

        for (let i = 1; i < blocksToMerge.length; i++) {
          const nextBlock = blocksToMerge[i];

          // If blocks overlap or are adjacent (touching), merge them
          if (nextBlock.startDate.getTime() <= currentMerged.endDate.getTime()) {
            // Extend the current merged block to include the next block
            if (nextBlock.endDate.getTime() > currentMerged.endDate.getTime()) {
              currentMerged.endDate = nextBlock.endDate;
            }
            // Keep the most recent block's metadata (or implement your own logic)
            currentMerged.blockType = nextBlock.blockType;
            currentMerged.reason = nextBlock.reason;
            currentMerged.bookingId = nextBlock.bookingId;
            currentMerged.blockId = nextBlock.blockId;
          } else {
            // No overlap - save current merged block and start a new one
            mergedBlocks.push(currentMerged);
            currentMerged = { ...nextBlock };
          }
        }
        // Don't forget to add the last merged block
        mergedBlocks.push(currentMerged);
      }

      // Remove all overlapping blocks from property document
      await this.propertyRepository.findOneAndUpdate(
        { _id: updateBookingDateDto.propertyId },
        {
          $pull: {
            blockDates: {
              status: true,
              deleted: false,
              $or: [
                { startDate: { $lt: endDateTime }, endDate: { $gt: startDateTime } },
              ],
            },
          },
        },
      );

      // Prepare merged blocks to add to property document
      const allPropertyBlocks = mergedBlocks.map(block => ({
        _id: new ObjectId(),
        status: true,
        deleted: false,
        blockType: block.blockType,
        reason: block.reason,
        startDate: block.startDate,
        endDate: block.endDate,
        propertyId: updateBookingDateDto.propertyId,
        bookingId: block.bookingId,
        blockId: block.blockId || '',
        createdAt: new Date(),
        updatedAt: new Date(),
      }));

      // Add all merged blocks to property document in one operation
      if (allPropertyBlocks?.length > 0) {
        await this.propertyRepository.findOneAndUpdate(
          { _id: updateBookingDateDto.propertyId },
          {
            $push: {
              blockDates: { $each: allPropertyBlocks },
            },
          },
        );
      }

      // ===================================================================
      // EXPAND RANGE TO INDIVIDUAL DATES FOR RESPONSE (BACKWARD COMPATIBILITY)
      // ===================================================================

      const expandedResponse = [];
      let currentDate = new Date(startDate);

      while (currentDate < endDate) {
        const dailyStartDateTime = new Date(
          currentDate.toISOString().split('T')[0] + 'T' + checkInTime + 'Z',
        );

        const nextDate = new Date(currentDate);
        nextDate.setDate(nextDate.getDate() + 1);
        let dailyEndDateTime = new Date(
          nextDate.toISOString().split('T')[0] + 'T' + checkOutTime + 'Z'
        );

        if (nextDate > endDate) {
          dailyEndDateTime = new Date(endDate);
        }

        // Don't add the last day if it matches the end date
        if (currentDate.toISOString().split('T')[0] !== endDate.toISOString().split('T')[0]) {
          expandedResponse.push({
            ...insertedRecord,
            startDate: dailyStartDateTime,
            endDate: dailyEndDateTime,
          });
        }

        currentDate.setDate(currentDate.getDate() + 1);
      }

      // Async Activity Logging
      this.eventEmitter.emit('property.activity', {
        propertyId: updateBookingDateDto.propertyId,
        // user: We don't have user context here easily, typically SYSTEM or Booking Service triggered
        eventType: PropertyActivityEventType.AVAILABILITY_UPDATED,
        source: PropertyActivitySource.BOOKING_SERVICE,
        changes: {
          startDate: startDateTime,
          endDate: endDateTime,
          blockType: updateBookingDateDto.blockType,
          reason: updateBookingDateDto.reason,
          bookingId: updateBookingDateDto.bookingId,
          blockId: updateBookingDateDto.blockId || (insertedRecord as any)?.blockId
        },
        description: `Dates blocked from ${startDate.toDateString()} to ${endDate.toDateString()} (${updateBookingDateDto.blockType})`
      });

      return expandedResponse;

    } catch (error) {
      console.error('Error in updateBookingBlockDate:', error);
      throw error;
    }
  }

  async checkBlockDates(updateBookingDateDto: UpdateBookingDateDto) {
    const existingRecord = await this.propertyBlockDateRepository.findOverlappingRecord(
      updateBookingDateDto?.startDate,
      updateBookingDateDto?.endDate,
      updateBookingDateDto?.propertyId,
    );

    if (existingRecord?.length > 0) {
      return false;
    }
    return true;
  }
  async checkDuplicateBlockDates() {
    const [propertyBlockDateDuplicates, propertyDuplicates] = await Promise.all([
      this.propertyBlockDateRepository.findDuplicateBlockDates(),
      this.propertyRepository.findDuplicateBlockDatesInProperty(),
    ]);

    const propertyBlockDateIds = propertyBlockDateDuplicates?.[0]?.allDuplicateIdsToDelete || [];
    const propertyIds = propertyDuplicates?.[0]?.allDuplicateIdsToDelete || [];

    if (propertyBlockDateIds.length > 0) {
      await this.propertyBlockDateRepository.softDeleteBlockDates(propertyBlockDateIds);
    }

    if (propertyIds.length > 0) {
      await this.propertyRepository.softDeleteBlockDatesInProperty(propertyIds);
    }

    return {
      propertyBlockDateDuplicatesDeleted: propertyBlockDateIds,
      propertyDuplicatesDeleted: propertyIds,
      counts: {
        propertyBlockDate: propertyBlockDateIds.length,
        property: propertyIds.length,
      },
    };
  }

  async bulkBlockMultipleProperties(
    bulkDto: BulkMultiPropertyBlockDateDto,
    user?: UserDocument
  ) {
    const total = bulkDto.properties.length;
    const succeeded = [];
    const failed = [];

    for (const property of bulkDto.properties) {
      try {
        const dto: CreatePropertyBlockDateRangeDto = {
          propertySerialId: property.propertySerialId,
          blockType: bulkDto.blockType,
          reason: bulkDto.reason,
          dates: bulkDto.dates,
        };
        const result = await this.createBlockDateRange(dto, user);
        succeeded.push({ propertySerialId: property.propertySerialId, result });
      } catch (error) {
        failed.push({ propertySerialId: property.propertySerialId, error: error.message || error });
      }
    }

    return { total, succeeded, failed };
  }

  async bulkUnblockMultipleProperties(
    bulkDto: BulkMultiPropertyUnblockDateDto,
    user?: UserDocument
  ) {
    const total = bulkDto.properties.length;
    const succeeded = [];
    const failed = [];

    for (const property of bulkDto.properties) {
      try {
        const dto: DeletePropertyBlockDateRangeDto = {
          propertyId: property.propertyId,
          dates: bulkDto.dates,
        };
        const result = await this.deleteBlockDateRange(dto, user);
        succeeded.push({ propertyId: property.propertyId, result });
      } catch (error) {
        failed.push({ propertyId: property.propertyId, error: error.message || error });
      }
    }

    return { total, succeeded, failed };
  }

  async createBlockDateRange(
    createBookingDateDto: CreatePropertyBlockDateRangeDto,
    user?: UserDocument
  ) {
    console.log('Received createBookingDateDto:', JSON.stringify(createBookingDateDto, null, 2));
    const { dates, ...rest } = createBookingDateDto;
 
    // Validate dates array
    if (!dates || !Array.isArray(dates) || dates.length === 0) {
      console.error('Invalid dates:', { dates, type: typeof dates, isArray: Array.isArray(dates) });
      throw new BadRequestException('Dates array is required and must not be empty');
    }

    // Resolve property._id from propertySerialId before cluster validation
    const property = await this.propertyService.getPropertyId({
      propertySerialId: createBookingDateDto.propertySerialId,
    });
    try{

    const resolvedPropertyId = rest.propertyId
      ? new Types.ObjectId(rest.propertyId.toString())
      : property?._id;

    if (resolvedPropertyId) {
      for (const [rangeStart, rangeEnd] of dates) {
        await this.validateClusterBlockDateConstraints(
          resolvedPropertyId,
          new Date(rangeStart),
          new Date(rangeEnd),
        );
      }
    }
  } catch (err) {
    console.error('Cluster validation failed for createBlockDateRange', { error: err, propertyId: dates });
  }
    const blockId = this.generateRandomString(5);

    // const updateBlockDateDto = {
    //   propertyId: property?._id,
    //   startDate: dates[0][0],
    //   endDate: dates[dates.length - 1][1],
    // };
    // const isAvailable = await this.checkBlockDates(updateBlockDateDto);

    // if (!isAvailable) {
    //   throw new BadRequestException('Block dates already exist for the given date range');
    // }

    const payloads: CreatePropertyBlockDateDto[] = dates.map((date) => ({
      ...rest,
      blockId: blockId,
      dates: [date[0], date[1]],
    }));

    // Serialize range creation to avoid MongoDB write-conflicts
    const response: any[] = [];
    for (const payload of payloads) {
      const created = await this.createBlockDate(payload);
      response.push(created);
    }

    // Async Activity Logging
    if (response.length > 0) {
      try {
        console.log('Fetched property for activity logging:', { propertyId: property?._id, propertySerialId: createBookingDateDto.propertySerialId });

        if (property?.propertyId) {
          const source = user?.isAdmin ? PropertyActivitySource.ADMIN : PropertyActivitySource.HOST;
          this.eventEmitter.emit('property.activity', {
            propertyId: property.propertyId,
            // user: user context not directly available in arg, assume SYSTEM/ADMIN or passed context if refactored
            eventType: PropertyActivityEventType.AVAILABILITY_UPDATED,
            source: source, // Often host triggered from Calendar
            userId: user._id,
            user: {
              _id: user._id,
              name: user.firstName + ' ' + user.lastName,
              email: user.email,
              phone: user.phone,
              role: user.userSubType
            },
            changes: {
              dates: dates,
              blockType: rest.blockType,
              reason: rest.reason,
              blockId: blockId
            },
            description: `Manual block created for ${dates.length} range(s) (${rest.blockType})`
          });
        }
      } catch (err) {
        console.error('Failed to log sync activity for block date creation', err);
      }
    }

    return response?.[0];
  }

  async deleteBlockDateRange(
    deleteBlockDateDto: DeletePropertyBlockDateRangeDto,
    user?: UserDocument,
    skipClusterValidation = false,
  ) {
    const { dates, ...rest } = deleteBlockDateDto;

    // Validate dates array
    if (!dates || !Array.isArray(dates) || dates.length === 0) {
      throw new BadRequestException('Dates array is required and must not be empty');
    }

    const bookingBlockTypes = [
      BlockType.BOOKING,
      BlockType.OTHEROTA,
      BlockType.MANUAL_DIRECT_BOOKING,
      BlockType.BOOKING_REQUEST,
    ];

    // Collect all booked night dates (as YYYY-MM-DD strings) across the entire unblock request.
    // A booking's endDate is the checkout day and NOT a booked night,
    // so occupied nights = [startDate .. endDate-1day].
    const bookedNightSet = new Set<string>();

    for (const [rangeStart, rangeEnd] of dates) {
      // Cluster-level validation (parent ↔ child booking checks) — skipped for system
      // operations like channel manager date adjustments, where the child's existing block
      // belongs to the same booking being modified and must be removed.
      if (!skipClusterValidation) {
        await this.validateClusterBlockDateConstraints(
          rest.propertyId,
          new Date(rangeStart),
          new Date(rangeEnd),
        );
      }

      // For channel manager system operations, skip the booking-protection check entirely.
      // The CM is authoritative — it explicitly tells us which dates to unblock, and the
      // overlapping block found here IS the booking being modified (not a separate booking).
      if (!skipClusterValidation) {
        // Find booking blocks that overlap with this range.
        // The input range [rangeStart, rangeEnd] is INCLUSIVE of both dates,
        // but findOverlappingRecord treats endDate as exclusive (startDate < endDate).
        // So we add 1 day to rangeEnd to ensure bookings starting on the last day are caught.
        const queryEnd = new Date(rangeEnd);
        queryEnd.setUTCHours(0, 0, 0, 0);
        queryEnd.setDate(queryEnd.getDate() + 1); // exclusive upper bound

        const overlappingBlocks = await this.propertyBlockDateRepository.findOverlappingRecord(
          new Date(rangeStart),
          queryEnd,
          rest.propertyId,
        );

        for (const block of overlappingBlocks ?? []) {
          if (!bookingBlockTypes.includes(block?.blockType as BlockType)) {
            continue;
          }
          // Expand booking block's occupied nights [startDate, endDate) into individual date strings
          const blockStart = new Date(block.startDate);
          blockStart.setUTCHours(0, 0, 0, 0);
          const blockEnd = new Date(block.endDate);
          blockEnd.setUTCHours(0, 0, 0, 0);
          const cursor = new Date(blockStart);
          while (cursor < blockEnd) { // exclusive of checkout day
            bookedNightSet.add(cursor.toISOString().split('T')[0]);
            cursor.setDate(cursor.getDate() + 1);
          }
        }
      }
    }

    // Build safe (non-booked) date ranges by expanding each original range,
    // filtering out booked nights, then re-grouping into contiguous ranges.
    const safeDateRanges: Date[][] = [];
    const protectedDates: string[] = [];

    for (const [rangeStart, rangeEnd] of dates) {
      const start = new Date(rangeStart);
      start.setUTCHours(0, 0, 0, 0);
      const end = new Date(rangeEnd);
      end.setUTCHours(0, 0, 0, 0);

      // Expand range to individual dates (inclusive of both start and end)
      const safeDates: Date[] = [];
      const cursor = new Date(start);
      while (cursor <= end) {
        const dateStr = cursor.toISOString().split('T')[0];
        if (bookedNightSet.has(dateStr)) {
          protectedDates.push(dateStr);
        } else {
          safeDates.push(new Date(cursor));
        }
        cursor.setDate(cursor.getDate() + 1);
      }

      // Re-group safe dates into contiguous sub-ranges
      if (safeDates.length > 0) {
        let subStart = safeDates[0];
        let subEnd = safeDates[0];
        for (let i = 1; i < safeDates.length; i++) {
          const diff = safeDates[i].getTime() - subEnd.getTime();
          if (diff === 24 * 60 * 60 * 1000) {
            subEnd = safeDates[i]; // extend
          } else {
            safeDateRanges.push([new Date(subStart), new Date(subEnd)]);
            subStart = safeDates[i];
            subEnd = safeDates[i];
          }
        }
        safeDateRanges.push([new Date(subStart), new Date(subEnd)]);
      }
    }

    // If every requested date is booked, throw a clear error (only for manual unblocks)
    if (safeDateRanges.length === 0 && !skipClusterValidation) {
      throw new BadRequestException(
        `Cannot unblock: All selected dates have active bookings. Protected dates: ${[...new Set(protectedDates)].sort().join(', ')}`,
      );
    }

    // For channel manager operations with no safe ranges (shouldn't happen), pass all dates through
    if (safeDateRanges.length === 0 && skipClusterValidation) {
      for (const [rangeStart, rangeEnd] of dates) {
        safeDateRanges.push([new Date(rangeStart), new Date(rangeEnd)]);
      }
    }

    const payloads: DeletePropertyBlockDateDto[] = safeDateRanges.map((range) => ({
      ...rest,
      dates: [range[0], range[1]],
    }));
    // Serialize range creation to avoid MongoDB write-conflicts
    const response: any[] = [];
    for (const payload of payloads) {
      console.log('Processing delete payload:', JSON.stringify(payload, null, 2));
      const created = await this.deleteBlockDates(payload);
      response.push(created);
    }

    // Async Activity Logging
    if (response.length > 0) {
      let logUser = undefined;
      let source = user?.isAdmin ? PropertyActivitySource.ADMIN : PropertyActivitySource.HOST;
      if (user) {
        logUser = {
          userId: user._id,
          name: user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : undefined,
          email: user.email,
          phone: user.phone,
          role: user.userSubType
        };
      }

      this.eventEmitter.emit('property.activity', {
        propertyId: rest.propertyId, // deleteBlockDateDto has propertyId in rest
        user: logUser,
        eventType: PropertyActivityEventType.AVAILABILITY_UPDATED,
        source: source,
        changes: {
          dates: safeDateRanges,
          operation: 'unblock',
          protectedBookingDates: [...new Set(protectedDates)].sort(),
        },
        description: `Manual unblock for ${safeDateRanges.length} range(s)${protectedDates.length > 0 ? ` (${[...new Set(protectedDates)].length} booking date(s) protected)` : ''}`
      });
    }

    const result = response?.[0];
    // Include protected dates info in the return so the caller knows which dates were skipped
    if (protectedDates.length > 0) {
      const uniqueProtected = [...new Set(protectedDates)].sort();
      console.log(`[DELETE_BLOCK_DATE_RANGE] Protected booking dates skipped: ${uniqueProtected.join(', ')}`);
      return {
        ...(typeof result === 'object' ? result : { data: result }),
        protectedBookingDates: uniqueProtected,
        message: `Unblocked successfully. ${uniqueProtected.length} date(s) with active bookings were not unblocked: ${uniqueProtected.join(', ')}`,
      };
    }
    return result;
  }

  // New code
  async createOtherOtaBookingBlock(createBookingDateDto: UpdateBookingDateDto) {
    // Check for overlapping records on the trigger property
    const existingRecord = await this.propertyBlockDateRepository.findOverlappingRecord(
      createBookingDateDto?.startDate,
      createBookingDateDto?.endDate,
      createBookingDateDto?.propertyId,
    );

    console.log('Existing overlapping records for trigger property:', existingRecord?.length);

    if (existingRecord && existingRecord.length > 0) {
      
      console.log('Overlapping record found for trigger property:', existingRecord?.length);
      //throw new BadRequestException('Property is already blocked for these dates');
    }

    const propertyDetail: any = await this.propertyService.getPropertyDetail(
      createBookingDateDto?.propertyId,
    );

    const startDate = new Date(createBookingDateDto.startDate);
    const endDate = new Date(createBookingDateDto.endDate);
    // const checkInTime = convertTo24Hour(propertyDetail.checkIn);
    // const checkOutTime = convertTo24Hour(propertyDetail.checkOut);

    // Store as a single range record instead of individual dates
    // Using 00:00:00 time for consistent date handling
    const startDateTime = this.toUtcMidnight(startDate);
    const endDateTime = this.toUtcMidnight(endDate);



    const blockData = {
      blockType: createBookingDateDto.blockType,
      reason: 'Blocked due to booking in other OTA',
      startDate: startDateTime,
      endDate: endDateTime,
      propertyId: createBookingDateDto?.propertyId,
      bookingId: createBookingDateDto?.bookingId,

      blockId: createBookingDateDto?.blockId ? createBookingDateDto?.blockId : null,
    };

    // Async Activity Logging
    this.eventEmitter.emit('property.activity', {
      propertyId: createBookingDateDto.propertyId,
      eventType: PropertyActivityEventType.AVAILABILITY_UPDATED,
      source: PropertyActivitySource.CHANNEL_MANAGER,
      changes: {
        startDate: startDateTime,
        endDate: endDateTime,
        blockType: createBookingDateDto.blockType,
        reason: blockData.reason,
        bookingId: createBookingDateDto.bookingId,
        blockId: blockData.blockId
      },
      description: `Dates blocked by Channel Manager (Other OTA)`
    });

    // Cluster and Mapping Logic
    const clusterMappings = await this.propertyClusterMappingService.getClusterAndMapping(
      createBookingDateDto?.propertyId,
    );

    // find cluster to check if trigger property is parent or not
    const clusters = await this.propertyClusterService.getClusterByHHPropertyId(createBookingDateDto?.propertyId?.toString());
    const cluster = clusters?.[0]; // Get the first cluster if it exists
    console.log('Cluster found for property:', cluster ? 'Yes' : 'No', { cluster });

    const isParent = cluster?.propertyIds?.find(
      (id) => id.hhPropertyId.toString() === createBookingDateDto?.propertyId?.toString()
    )?.isParent ?? false;

    if (typeof clusterMappings === 'object' && clusterMappings?.affectProperty?.length > 0) {
      const triggerPropertyId = clusterMappings?.triggerProperty?.hhPropertyId.toString();
      const affectedProperties = clusterMappings?.affectProperty.map((affect) =>
        affect?.hhPropertyId.toString(),
      );

      // 1. Process Trigger Property
      const propertyBlockData = {
        ...blockData,
        propertyId: triggerPropertyId,
      };
      console.log('Processing trigger property:', triggerPropertyId);

      const triggerResult = await this.propertyBlockDateRepository.createBlockdates([propertyBlockData]);

      await this.updatePropertyBlockDatesWithSplit(
        triggerPropertyId,
        startDateTime,
        endDateTime,
        createBookingDateDto.blockType,
        createBookingDateDto.reason,
        createBookingDateDto.bookingId,
        createBookingDateDto.blockId,
      );

      console.log('Trigger property block created:', triggerResult);


      // 2. Process Affected Properties
      const affectedBlockPromises = affectedProperties.map(async (propertyId) => {
        const affectedPropertyId = new ObjectId(propertyId);
        console.log('Processing affected property:', propertyId);
        const propagationReason = isParent ? 'Parent Listing Blocked' : 'Child Listing Blocked';
        const propagationBlockId =
          createBookingDateDto?.bookingId?.toString() ??
          createBookingDateDto?.blockId ??
          this.generateRandomString(5);

        const existingAffectedBlocks = await this.propertyBlockDateRepository.findPropertyBlockDates(
          affectedPropertyId,
        );

        const existingPropagationBlocks = (existingAffectedBlocks || []).filter(
          (block: any) =>
            block?.status === true &&
            block?.deleted === false &&
            block?.blockType === BlockType?.BLOCK &&
            block?.reason === propagationReason &&
            !block?.bookingId,
        );

        const isAlreadyCovered = this.isRangeCoveredByBlocks(
          existingPropagationBlocks,
          startDateTime,
          endDateTime,
        );

        if (isAlreadyCovered) {
          console.log(
            '[createOtherOtaBookingBlock] Skipping affected property block creation because range is already covered',
            {
              propertyId,
              startDate: startDateTime,
              endDate: endDateTime,
              reason: propagationReason,
            },
          );
          return { propertyId, skipped: true };
        }

        const affectedBlockData = {
          ...blockData,
          blockType: BlockType?.BLOCK,
          bookingId: undefined,
          blockId: propagationBlockId,
          reason: propagationReason,
          propertyId,
        };

        const result = await this.propertyBlockDateRepository.createBlockdates([affectedBlockData]);

        await this.updatePropertyBlockDatesWithSplit(
          propertyId,
          startDateTime,
          endDateTime,
          BlockType?.BLOCK,
          propagationReason,
          undefined,
          propagationBlockId,
        );

        return { propertyId, skipped: false, result };
      });

      const data = await Promise.all(affectedBlockPromises);
      console.log('Affected properties data:', data);

      // Generate individual dates array from range for channel manager sync
      const individualDates = [];
      let currentDate = new Date(startDate);
      while (currentDate < endDate) {
        individualDates.push(currentDate.toISOString().split('T')[0]);
        currentDate.setDate(currentDate.getDate() + 1);
      }

      const affectedPropertiesToSync = data
        .filter((item) => !item?.skipped)
        .map((item) => item.propertyId.toString());

      const propertiesToSync = [triggerPropertyId.toString(), ...affectedPropertiesToSync];

      console.log('[createOtherOtaBookingBlock] Properties selected for availability sync:', propertiesToSync);

      const formattedDateRanges = await Promise.all(
        propertiesToSync.map(async (propertyId) => {
          return await this.generateFormattedDateRanges(
            individualDates,
            propertyId,
            0,
          );
        }),
      );

      const flattenedDateRanges = formattedDateRanges?.flatMap((range) =>
        Array.isArray(range.values) ? range.values : [],
      );

      if (flattenedDateRanges?.length > 0) {
        try {
          await lastValueFrom(
            this.channelManagerXClient.send('hhAvailability', { values: flattenedDateRanges }),
          );
          await this.channelManagerXClient.send('createAvailabilityLog', {
            propertyId: flattenedDateRanges[0]?.property_id,
            date: flattenedDateRanges[0]?.date,
            data: flattenedDateRanges
          });

        } catch (error) {
          await this.channelManagerXClient.send('createAvailabilityLog', {
            propertyId: flattenedDateRanges[0]?.property_id,
            date: flattenedDateRanges[0]?.date,
            error: error
          });
        }

      }
    } else {
      // No Cluster Logic

      // ✅ 1. Save to DB FIRST — always, regardless of channel manager status
      await this.propertyBlockDateRepository.createBlockdates([blockData]);

      await this.updatePropertyBlockDatesWithSplit(
        createBookingDateDto?.propertyId,
        startDateTime,
        endDateTime,
        createBookingDateDto.blockType,
        createBookingDateDto.reason,
        createBookingDateDto.bookingId,
        createBookingDateDto.blockId,
      );

      // ✅ 2. Sync to channel manager — best-effort, never blocks DB writes
      try {
        const individualDates = [];
        let currentDate = new Date(startDate);
        while (currentDate < endDate) {
          individualDates.push(currentDate.toISOString().split('T')[0]);
          currentDate.setDate(currentDate.getDate() + 1);
        }

        const formattedDateRange = await this.generateFormattedDateRanges(
          individualDates,
          createBookingDateDto?.propertyId?.toString(),
          0,
        );

        if (formattedDateRange?.values?.length > 0) {
          await lastValueFrom(
            this.channelManagerXClient.send('hhAvailability', { values: formattedDateRange?.values }),
          );
          await this.channelManagerXClient.send('createAvailabilityLog', {
            propertyId: formattedDateRange?.values[0]?.property_id,
            date: formattedDateRange?.values[0]?.date,
            data: formattedDateRange,
          });
        }
      } catch (error) {
        console.error('[createOtherOtaBookingBlock] Channel manager sync failed (non-fatal):', error);
        try {
          await this.channelManagerXClient.send('createAvailabilityLog', {
            propertyId: createBookingDateDto?.propertyId?.toString(),
            error: error?.message ?? error,
          });
        } catch (_) { /* ignore log failure */ }
      }
    }


    return { message: 'Other OTA Booking Block created successfully' };
  }

  // Helper method to update property document's blockDates with smart split logic
  private async updatePropertyBlockDatesWithSplit(
    propertyId: any,
    startDateTime: Date,
    endDateTime: Date,
    blockType: string,
    reason: string,
    bookingId: any,
    blockId: string,
  ) {
    // Get existing block dates from property document to handle splitting
    const propertyDoc = await this.propertyRepository.findOne({ _id: propertyId });
    const existingPropertyBlocks = (propertyDoc?.blockDates || []).filter(
      (bd: any) =>
        bd.status === true &&
        bd.deleted === false &&
        new Date(bd.startDate) < endDateTime &&
        new Date(bd.endDate) > startDateTime
    );

    const propertyBlocksToAdd = [];

    // Smart split: Handle overlapping blocks by splitting them
    for (const existingBlock of existingPropertyBlocks) {
      const existingStart = new Date((existingBlock.startDate as any).getTime());
      const existingEnd = new Date((existingBlock.endDate as any).getTime());

      // Check if there's a part BEFORE the new block
      if (existingStart < startDateTime) {
        propertyBlocksToAdd.push({
          _id: new ObjectId(),
          status: true,
          deleted: false,
          blockType: existingBlock.blockType,
          reason: existingBlock.reason,
          startDate: existingStart,
          endDate: new Date(Math.min(startDateTime.getTime(), existingEnd.getTime())),
          propertyId: propertyId,
          bookingId: existingBlock.bookingId,
          blockId: existingBlock.blockId,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }

      // Check if there's a part AFTER the new block
      if (existingEnd > endDateTime) {
        propertyBlocksToAdd.push({
          _id: new ObjectId(),
          status: true,
          deleted: false,
          blockType: existingBlock.blockType,
          reason: existingBlock.reason,
          startDate: new Date(Math.max(endDateTime.getTime(), existingStart.getTime())),
          endDate: existingEnd,
          propertyId: propertyId,
          bookingId: existingBlock.bookingId,
          blockId: existingBlock.blockId,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }

    // Remove overlapping blocks from property document's blockDates array
    await this.propertyRepository.findOneAndUpdate(
      { _id: propertyId },
      {
        $pull: {
          blockDates: {
            status: true,
            deleted: false,
            $or: [{ startDate: { $lt: endDateTime }, endDate: { $gt: startDateTime } }],
          },
        },
      },
    );

    // Prepare all blocks to add to property document (new block + split blocks
    const allPropertyBlocks = [
      {
        _id: new ObjectId(),
        status: true,
        deleted: false,
        blockType: blockType,
        reason: reason,
        startDate: startDateTime,
        endDate: endDateTime,
        propertyId: propertyId,
        bookingId: bookingId,
        blockId: blockId || this.generateRandomString(5),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      ...propertyBlocksToAdd,
    ];

    // Add all blocks to property document's blockDates array in one operation
    if (allPropertyBlocks.length > 0) {
      await this.propertyRepository.findOneAndUpdate(
        { _id: propertyId },
        {
          $push: {
            blockDates: { $each: allPropertyBlocks },
          },
        },
      );
    }
  }

  async updateBlockDateForChannelManager(updateBookingDateDto: UpdateBookingDateDto) {
    // Validate input dates
    const startDate = new Date(updateBookingDateDto.startDate);
    const endDate = new Date(updateBookingDateDto.endDate);

    if (startDate >= endDate) {
      throw new Error('Start date must be before end date');
    }

    // Normalize dates to UTC midnight
    const startDateTime = new Date(startDate);
    startDateTime.setUTCHours(0, 0, 0, 0);
    const endDateTime = new Date(endDate);
    endDateTime.setUTCHours(0, 0, 0, 0);

    console.log('startDateTime', startDateTime);
    console.log('endDateTime', endDateTime);

    // Get property details for check-in/out times
    const propertyDetail: any = await this.propertyService.getPropertyDetail(
      updateBookingDateDto?.propertyId,
    );

    if (!propertyDetail) {
      throw new Error('Property not found');
    }

    const checkInTime = convertTo24Hour(propertyDetail.checkIn);
    const checkOutTime = convertTo24Hour(propertyDetail.checkOut);

    // Generate blockId if not provided
    const blockId = updateBookingDateDto?.blockId || this.generateRandomString(5);

    const blockData = {
      blockType: updateBookingDateDto.blockType,
      reason: updateBookingDateDto.reason,
      startDate: startDateTime,
      endDate: endDateTime,
      propertyId: updateBookingDateDto?.propertyId,
      bookingId: updateBookingDateDto?.bookingId,
      blockId: blockId,
    };

    // =================================================================
    // Find overlapping records from BOTH sources
    // =================================================================

    // Source 1: propertyBlockDateRepository (separate collection)
    const existingRepoRecords = await this.propertyBlockDateRepository.findOverlappingRecord(
      startDateTime,
      endDateTime,
      updateBookingDateDto?.propertyId,
    );

    // Source 2: Property document's embedded blockDates array
    const propertyDoc = await this.propertyRepository.findOne({
      _id: updateBookingDateDto.propertyId
    });

    if (!propertyDoc) {
      throw new Error('Property document not found');
    }

    const existingPropertyBlocks = (propertyDoc?.blockDates || []).filter(
      (bd: any) =>
        bd.status === true &&
        bd.deleted === false &&
        new Date(bd.startDate) <= endDateTime &&
        new Date(bd.endDate) >= startDateTime
    );

    // =================================================================
    // PART 1: Handle propertyBlockDateRepository with split logic
    // =================================================================

    let insertedRecords = [];
    const repoBlocksToAdd = [];

    if (existingRepoRecords && existingRepoRecords.length > 0) {
      console.log('Found overlapping records in propertyBlockDateRepository, applying split logic');

      for (const existingBlock of existingRepoRecords) {
        const existingStart = new Date((existingBlock.startDate as any).getTime());
        existingStart.setUTCHours(0, 0, 0, 0);
        const existingEnd = new Date((existingBlock.endDate as any).getTime());
        existingEnd.setUTCHours(0, 0, 0, 0);

        // BEFORE portion: If existing block starts before new block
        // The "before" portion should end exactly at new block's start date
        if (existingStart < startDateTime) {
          repoBlocksToAdd.push({
            blockType: existingBlock.blockType,
            reason: existingBlock.reason,
            startDate: existingStart,
            endDate: new Date(startDateTime), // End exactly where new block starts
            propertyId: updateBookingDateDto.propertyId,
            bookingId: existingBlock.bookingId,
            blockId: existingBlock.blockId,
          });
        }

        // AFTER portion: If existing block ends after new block
        // The "after" portion should start exactly at new block's end date
        if (existingEnd > endDateTime) {
          repoBlocksToAdd.push({
            blockType: existingBlock.blockType,
            reason: existingBlock.reason,
            startDate: new Date(endDateTime), // Start exactly where new block ends
            endDate: existingEnd,
            propertyId: updateBookingDateDto.propertyId,
            bookingId: existingBlock.bookingId,
            blockId: existingBlock.blockId,
          });
        }
      }

      // Soft delete the overlapping records
      const overlappingIds = existingRepoRecords.map((r: any) => r._id);
      if (overlappingIds.length > 0) {
        await this.propertyBlockDateRepository.softDeleteMany({
          _id: { $in: overlappingIds },
        });
        console.log('Soft deleted overlapping records:', overlappingIds);
      }

      // Insert the new block + split portions
      const allRepoBlocks = [blockData, ...repoBlocksToAdd];
      insertedRecords = await this.propertyBlockDateRepository.createBlockdates(allRepoBlocks);
      console.log('Created split records in propertyBlockDateRepository:', allRepoBlocks.length);
    } else {
      // No overlap - just insert the new block
      insertedRecords = await this.propertyBlockDateRepository.createBlockdates([blockData]);
    }

    // =================================================================
    // PART 2: Handle property document's blockDates array with split logic
    // Uses existingPropertyBlocks found above for this operation
    // =================================================================

    const propertyBlocksToAdd = [];

    // Apply split logic using existingPropertyBlocks from property document
    for (const existingBlock of existingPropertyBlocks || []) {
      const existingStart = new Date((existingBlock.startDate as any).getTime());
      existingStart.setUTCHours(0, 0, 0, 0);
      const existingEnd = new Date((existingBlock.endDate as any).getTime());
      existingEnd.setUTCHours(0, 0, 0, 0);

      // BEFORE portion: end exactly at new block's start date
      if (existingStart < startDateTime) {
        propertyBlocksToAdd.push({
          _id: new ObjectId(),
          status: true,
          deleted: false,
          blockType: existingBlock.blockType,
          reason: existingBlock.reason,
          startDate: existingStart,
          endDate: new Date(startDateTime), // End exactly where new block starts
          propertyId: updateBookingDateDto.propertyId,
          bookingId: existingBlock.bookingId,
          blockId: existingBlock.blockId,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }

      // AFTER portion: start exactly at new block's end date
      if (existingEnd > endDateTime) {
        propertyBlocksToAdd.push({
          _id: new ObjectId(),
          status: true,
          deleted: false,
          blockType: existingBlock.blockType,
          reason: existingBlock.reason,
          startDate: new Date(endDateTime), // Start exactly where new block ends
          endDate: existingEnd,
          propertyId: updateBookingDateDto.propertyId,
          bookingId: existingBlock.bookingId,
          blockId: existingBlock.blockId,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }

    console.log('propertyBlocksToAdd', propertyBlocksToAdd);

    // Prepare the new block for property document
    const newPropertyBlock = {
      _id: new ObjectId(),
      status: true,
      deleted: false,
      blockType: updateBookingDateDto.blockType,
      reason: updateBookingDateDto.reason,
      startDate: startDateTime,
      endDate: endDateTime,
      propertyId: updateBookingDateDto.propertyId,
      bookingId: updateBookingDateDto.bookingId,
      blockId: blockId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const allPropertyBlocks = [newPropertyBlock, ...propertyBlocksToAdd];
    console.log('allPropertyBlocks', allPropertyBlocks);

    // ATOMIC UPDATE: Remove overlapping blocks from property document
    // Match by date range since _ids differ between propertyBlockDateRepository and embedded blockDates
    await this.propertyRepository.findOneAndUpdate(
      { _id: updateBookingDateDto.propertyId },
      {
        // Remove overlapping blocks by date range overlap (inclusive match)
        $pull: {
          blockDates: {
            status: true,
            deleted: false,
            startDate: { $lte: endDateTime },
            endDate: { $gte: startDateTime }
          }
        }
      }
    );

    // Add new blocks (separate operation but safer than complex $pull with $or)
    if (allPropertyBlocks?.length > 0) {
      await this.propertyRepository.findOneAndUpdate(
        { _id: updateBookingDateDto.propertyId },
        {
          $push: {
            blockDates: { $each: allPropertyBlocks }
          }
        }
      );
    }

    // =================================================================
    // PART 3: Build expanded response for backward compatibility
    // =================================================================

    const expandedResponse = [];
    let currentDate = new Date(startDate);

    while (currentDate < endDate) {
      const dailyStartDateTime = new Date(
        currentDate.toISOString().split('T')[0] + 'T' + checkInTime + 'Z',
      );

      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      let dailyEndDateTime = new Date(
        nextDate.toISOString().split('T')[0] + 'T' + checkOutTime + 'Z'
      );

      if (nextDate > endDate) {
        dailyEndDateTime = endDate;
      }

      // Only add if not the last day (maintains original logic)
      if (currentDate.toISOString().split('T')[0] !== endDate.toISOString().split('T')[0]) {
        if (insertedRecords?.length > 0) {
          expandedResponse.push({
            ...insertedRecords[0],
            startDate: dailyStartDateTime,
            endDate: dailyEndDateTime,
          });
        }
      }

      currentDate.setDate(currentDate.getDate() + 1);
    }

    return expandedResponse;
  }



  async checkBlockDate(checkBookingDateDto: CheckBookingDateDto) {
    const existingRecord = await this.propertyBlockDateRepository.findOverlappingRecord(
      checkBookingDateDto?.startDate,
      checkBookingDateDto?.endDate,
      checkBookingDateDto?.propertyId,
    );

    if (existingRecord?.length > 0) {
      return false;
    }
    return true;
  }

  async checkBlockDateExcludingBooking(data: {
    startDate: Date;
    endDate: Date;
    propertyId: Types.ObjectId;
    excludeBookingId: Types.ObjectId;
  }) {
    const existingRecord =
      await this.propertyBlockDateRepository.findOverlappingRecordExcludingBooking(
        data.startDate,
        data.endDate,
        data.propertyId,
        data.excludeBookingId,
      );

    return !(existingRecord?.length > 0);
  }

  async deleteBookedBlockDate(deleteBookedBlockDateDto: DeleteBookedBlockDateDto) {
    return await this.propertyBlockDateRepository.deleteBookedBlockDate(deleteBookedBlockDateDto);
  }

  private async generateFormattedDateRanges(
    dates: string[],
    propertyId: string,
    availability: number,
  ) {
    // Remove duplicate dates
    const uniqueDates = [...new Set(dates)];
    console.log(`[generateFormattedDateRanges] PropertyId: ${propertyId}, Original dates count: ${dates.length}, Unique dates count: ${uniqueDates.length}, Dates:`, uniqueDates);

    const channexPropertyDetail = await lastValueFrom(
      this.channelManagerXClient.send('getChannexPropertyDetail', propertyId),
    );

    if (channexPropertyDetail) {
      const values = dates.map((dateStr) => {
        const date = new Date(dateStr);
        if (isNaN(date.getTime())) {
          throw new BadRequestException(`Invalid date format: ${dateStr}`);
        }

        return {
          availability: availability,
          date: date.toISOString().split('T')[0],
          property_id: channexPropertyDetail?.channexPropertyId,
          room_type_id: channexPropertyDetail?.roomTypeId,
        };
      });

      console.log(`[generateFormattedDateRanges] Generated ${values.length} entries for propertyId: ${propertyId}`);
      return { values };
    }
    console.log(`[generateFormattedDateRanges] No channex property detail found for propertyId: ${propertyId}`);
    return { values: [] };
  }
  generateDatesArray(startDate: Date, endDate: Date): string[] {
    const dates: string[] = [];
    let currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      dates.push(new Date(currentDate).toISOString().split('T')[0] as string);
      currentDate.setDate(currentDate.getDate() + 1);
    }
    return dates;
  }

  /** 
     * Generates merged parent property block dates by combining existing and new block dates within a booking range.
     * Handles overlapping dates and merges adjacent/contiguous block periods only within the specified range.
     * 
     * @param existingBlockDates - Array of existing block dates on the property
     * @param newBlockDates - Array of new block dates to merge
     * @param startDate - Start date of the booking range to merge within
     * @param endDate - End date of the booking range to merge within
     * @returns Object containing blocks to remove and blocks to add
     */
  async generateParentPropertyBlockDates(
    existingBlockDates: BlockDocument[],
    newBlockDates: BlockDocument[],
    startDate: Date,
    endDate: Date,
  ): Promise<{ pullBlockIds: ObjectId[]; pushBlocks: Partial<BlockDocument>[]; }> {
    const rangeStart = this.normalizeToUTCMidnight(startDate).getTime();
    const rangeEnd = this.normalizeToUTCMidnight(endDate).getTime();

    const pullBlockIds: ObjectId[] = [];
    const segmentsOutsideRange: BlockDocument[] = [];
    const segmentsInsideRange: BlockDocument[] = [];

    // Log existing blocks for debugging
    // existingBlockDates.forEach((block, idx) => {
    //   console.log(`[generateParentPropertyBlockDates] Existing block ${idx}: ${block.startDate.toISOString()}_to_${block.endDate.toISOString()}, blockType=${block.blockType}`);
    // });

    // Log new blocks for debugging
    // newBlockDates.forEach((block, idx) => {
    //   console.log(`[generateParentPropertyBlockDates] New block ${idx}: ${block.startDate.toISOString()}_to_${block.endDate.toISOString()}, blockType=${block.blockType}`);
    // });

    for (const block of existingBlockDates) {
      const blockStart = this.normalizeToUTCMidnight(block.startDate).getTime();
      const blockEnd = this.normalizeToUTCMidnight(block.endDate).getTime();
      const overlapsRange = blockStart < rangeEnd && blockEnd > rangeStart;

      // console.log(`[generateParentPropertyBlockDates] Processing existing block: ${new Date(blockStart).toISOString()}_to_${new Date(blockEnd).toISOString()}, overlapsRange=${overlapsRange}`);

      if (!overlapsRange) {
        // Completely outside - DO NOT include in output
        // These blocks are unchanged and should not be re-inserted
        // console.log(`[generateParentPropertyBlockDates] Block completely outside range - SKIPPING`);
        continue;
      } else {
        // Overlapping: pull block ID
        if (block._id) pullBlockIds.push(block._id);

        // console.log(`[generateParentPropertyBlockDates] Block overlaps - adding to pullBlockIds, checking for fragments`);

        // Add outside left fragment if it exists
        if (blockStart < rangeStart) {
          // console.log(`[generateParentPropertyBlockDates] Adding left fragment: ${new Date(blockStart).toISOString()}_to_${new Date(rangeStart).toISOString()}`);
          segmentsOutsideRange.push({
            ...block,
            startDate: new Date(blockStart),
            endDate: new Date(rangeStart)
          });
        }

        // Add outside right fragment if it exists
        if (blockEnd > rangeEnd) {
          // console.log(`[generateParentPropertyBlockDates] Adding right fragment: ${new Date(rangeEnd).toISOString()}_to_${new Date(blockEnd).toISOString()}`);
          segmentsOutsideRange.push({
            ...block,
            startDate: new Date(rangeEnd),
            endDate: new Date(blockEnd)
          });
        }
        // *** NO original block added for the overlap
      }
    }

    // Add new blocks (inside range only)
    for (const block of newBlockDates) {
      const blockStart = this.normalizeToUTCMidnight(block.startDate).getTime();
      const blockEnd = this.normalizeToUTCMidnight(block.endDate).getTime();
      const clippedStart = Math.max(blockStart, rangeStart);
      const clippedEnd = Math.min(blockEnd, rangeEnd);
      if (clippedStart < clippedEnd) {
        //console.log(`[generateParentPropertyBlockDates] Adding new block to insideRange: ${new Date(clippedStart).toISOString()}_to_${new Date(clippedEnd).toISOString()}`);
        segmentsInsideRange.push({
          ...block,
          startDate: new Date(clippedStart),
          endDate: new Date(clippedEnd),
        });
      }
    }

    // Sort new segments (inside range) by start
    segmentsInsideRange.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

    //console.log(`[generateParentPropertyBlockDates] Before merge: segmentsOutsideRange=${segmentsOutsideRange.length}, segmentsInsideRange=${segmentsInsideRange.length}`);

    // Merge contiguous/overlapping new segments (by blockType) to get list of candidate new ranges
    const mergedNewSegments: BlockDocument[] = [];
    for (const seg of segmentsInsideRange) {
      if (mergedNewSegments.length === 0) {
        mergedNewSegments.push({ ...seg });
      } else {
        const last = mergedNewSegments[mergedNewSegments.length - 1];
        // Only merge if same blockType and overlapping/contiguous
        if (seg.blockType === last.blockType && seg.startDate.getTime() <= last.endDate.getTime()) {
          last.endDate = new Date(Math.max(last.endDate.getTime(), seg.endDate.getTime()));
          last.reason = seg.reason;
        } else {
          mergedNewSegments.push({ ...seg });
        }
      }
    }

    // Build list of existing covered intervals INSIDE the booking range so we can subtract them
    const existingInside: { start: number; end: number }[] = [];
    let replaceableCoverageCount = 0;
    for (const block of existingBlockDates) {
      if (newBlockDates.some((newBlock) => this.shouldDirectManualOverrideBlock(newBlock, block))) {
        replaceableCoverageCount += 1;
        continue;
      }

      const bStart = this.normalizeToUTCMidnight(block.startDate).getTime();
      const bEnd = this.normalizeToUTCMidnight(block.endDate).getTime();
      // consider only portion that overlaps the requested range
      const clippedStart = Math.max(bStart, rangeStart);
      const clippedEnd = Math.min(bEnd, rangeEnd);
      if (clippedStart < clippedEnd) {
        existingInside.push({ start: clippedStart, end: clippedEnd });
      }
    }

    if (replaceableCoverageCount > 0) {
      console.log(
        `[${new Date().toISOString()}] [BLOCK_REASON_PRECEDENCE] scope=cluster_or_parent overlapRange=${new Date(rangeStart).toISOString()}_${new Date(rangeEnd).toISOString()} replaceableCoverageCount=${replaceableCoverageCount}`,
      );
    }

    // Merge existingInside intervals into a union (sorted)
    existingInside.sort((a, b) => a.start - b.start);
    const mergedExistingInside: { start: number; end: number }[] = [];
    for (const iv of existingInside) {
      if (mergedExistingInside.length === 0) mergedExistingInside.push({ ...iv });
      else {
        const last = mergedExistingInside[mergedExistingInside.length - 1];
        if (iv.start <= last.end) {
          last.end = Math.max(last.end, iv.end);
        } else {
          mergedExistingInside.push({ ...iv });
        }
      }
    }

    // console.log(`[generateParentPropertyBlockDates] mergedNewSegments=${mergedNewSegments.length}, mergedExistingInside=${mergedExistingInside.length}`);

    // Subtract existing covered intervals from merged new segments to get only the uncovered portions
    const uncoveredSegments: BlockDocument[] = [];
    for (const newSeg of mergedNewSegments) {
      let cursor = newSeg.startDate.getTime();
      const newEnd = newSeg.endDate.getTime();

      // If no existing coverage, the entire new segment is uncovered
      if (mergedExistingInside.length === 0) {
        uncoveredSegments.push({
          ...newSeg,
          startDate: new Date(cursor),
          endDate: new Date(newEnd),
        });
        continue;
      }

      // Process each existing coverage interval
      for (const cov of mergedExistingInside) {
        if (cov.end <= cursor) continue; // coverage before cursor
        if (cov.start >= newEnd) break; // coverage after newSeg

        // if there is a gap before this coverage
        if (cov.start > cursor) {
          const segStart = cursor;
          const segEnd = Math.min(cov.start, newEnd);
          if (segStart < segEnd) {
            // console.log(`[generateParentPropertyBlockDates] Found uncovered gap: ${new Date(segStart).toISOString()}_to_${new Date(segEnd).toISOString()}`);
            uncoveredSegments.push({
              ...newSeg,
              startDate: new Date(segStart),
              endDate: new Date(segEnd),
            });
          }
        }

        // advance cursor past this covered portion
        cursor = Math.max(cursor, cov.end);
        if (cursor >= newEnd) break;
      }

      // any tail after last coverage
      if (cursor < newEnd) {
        // console.log(`[generateParentPropertyBlockDates] Found uncovered tail: ${new Date(cursor).toISOString()}_to_${new Date(newEnd).toISOString()}`);
        uncoveredSegments.push({
          ...newSeg,
          startDate: new Date(cursor),
          endDate: new Date(newEnd),
        });
      }
    }

    // console.log(`[generateParentPropertyBlockDates] uncoveredSegments=${uncoveredSegments.length}, segmentsOutsideRange=${segmentsOutsideRange.length}`);

    // Log all segments for debugging
    // console.log('[generateParentPropertyBlockDates] Segments outside range:');
    // segmentsOutsideRange.forEach((seg, idx) => {
    //   console.log(`  ${idx}: ${seg.startDate.toISOString()}_to_${seg.endDate.toISOString()}, blockType=${seg.blockType}`);
    // });

    // console.log('[generateParentPropertyBlockDates] Uncovered segments:');
    // uncoveredSegments.forEach((seg, idx) => {
    //   console.log(`  ${idx}: ${seg.startDate.toISOString()}_to_${seg.endDate.toISOString()}, blockType=${seg.blockType}`);
    // });

    // Prepare final push blocks: outside fragments (to preserve existing blocks) + uncovered new segments (gaps)
    const pushBlocks: PartialBlockDocument[] = [];
    for (const seg of [...segmentsOutsideRange, ...uncoveredSegments]) {
      if (seg.startDate.getTime() >= seg.endDate.getTime()) continue;
      pushBlocks.push({
        startDate: seg.startDate,
        endDate: seg.endDate,
        blockType: seg.blockType,
        reason: seg.reason,
        propertyId: seg.propertyId,
        blockId: seg.blockId,
        status: true,
        deleted: false,
        deletedAt: null,
      });
    }

    // console.log(`[generateParentPropertyBlockDates] Final output: pullBlockIds=${pullBlockIds.length}, pushBlocks=${pushBlocks.length} (${segmentsOutsideRange.length} fragments + ${uncoveredSegments.length} gaps)`);

    return { pullBlockIds, pushBlocks };
  }

  async createBlockDate(createPropertyBlockDateDto: CreatePropertyBlockDateDto, sendUpdateToChannelManager: boolean = true) {
    const { dates, propertySerialId, blockType, reason, bookingId, blockId } = createPropertyBlockDateDto;
    const operationTimestamp = new Date().toISOString();

    // Ensure blockData conforms to PropertyBlockDate interface (reason required)
    const blockData: PropertyBlockDate = {
      blockType,
      reason: typeof reason === 'string' ? reason : '',
      bookingId,
      dates,
      blockId
    };

    // Normalize dates to string[] for downstream helpers
    const dateStrings: string[] = (dates as any[]).map((d) =>
      typeof d === 'string' ? d : new Date(d).toISOString().slice(0, 10)
    );

    // Validate property exists
    const property = await this.propertyService.getPropertyId({ propertySerialId });
    if (!property?._id) {
      throw new BadRequestException('Property not found for the provided serial ID');
    }

    try {
      // Fetch cluster mappings (if property is part of a cluster)
      let clusterMappings = null;
      let parentPropertyId = null;
      try {
        const triggerPropertyClusterMappings = await this.propertyClusterService.getClusterOfTriggerProperty(property._id);
        
        parentPropertyId = triggerPropertyClusterMappings?.parentHHPropertyId;
        clusterMappings = await this.propertyClusterMappingService.getClusterAndMapping(property._id);
      } catch (err) {
        console.error(`[${new Date().toISOString()}] [CREATE_BLOCK_DATE_ERROR] operation=create, propertyId=${property._id}, phase=clusterFetch, error=${err.message}`);
      }

      const parentProperty = parentPropertyId
        ? await this.propertyService.getPropertyDetail(new Types.ObjectId(parentPropertyId))
        : null;

      // Decide flow: cluster-aware vs single-property
      let propertiesToNotify: string[] = [];
      let blockHistoryId: Types.ObjectId | null = null;
      const isClusterFlow = !!clusterMappings && (
        (Array.isArray(clusterMappings?.affectProperty) && clusterMappings.affectProperty?.length > 0) ||
        (!!parentPropertyId && !!parentProperty)
      );

      if (isClusterFlow) {
        // Filter out deleted/inactive blocks from parent property
        const activeParentBlocks = ((parentProperty?.blockDates as unknown as BlockDocument[]) || [])
          .filter((block: any) => block.status !== false && block.deleted !== true);

        const clusterHandled = await this.handleClusterBlockDateCreation(
          property,
          dateStrings,
          blockData,
          clusterMappings,
          activeParentBlocks,
          parentPropertyId,
          parentProperty
        );
        propertiesToNotify = clusterHandled?.propertiesToNotify ?? [property._id.toString()];
        blockHistoryId = (clusterHandled?.blockHistoryId as Types.ObjectId) || null;
      } else {
        const singleHandled = await this.handleSinglePropertyBlockDateCreation(
          property,
          dateStrings,
          blockData
        );
        propertiesToNotify = singleHandled.propertiesToNotify;
        blockHistoryId = (singleHandled.blockHistoryId as Types.ObjectId) || null;
      }

      // Build deduplicated formatted date ranges for channel manager
      const formattedDateRanges = await this.buildAvailabilityPayloadForProperties(
        this.generateDatesArray(new Date(dateStrings[0]), new Date(dateStrings[dateStrings.length - 1])),
        propertiesToNotify,
        0,
      );

      // Generate contiguous date ranges for block history
      const sortedDates = dateStrings.map((date) => new Date(date)).sort((a, b) => a.getTime() - b.getTime());
      const dateRanges = this.generateContiguousDateRanges(sortedDates);

      // Send availability update to channel manager
      if (sendUpdateToChannelManager && formattedDateRanges?.length > 0) {
        const payload = { values: formattedDateRanges };

        const response = await lastValueFrom(this.channelManagerXClient.send('hhAvailability', payload));

        // Update block history with channel manager response
        if (blockHistoryId) {
          await this.propertyBlockHistoryService.upsertBlockHistory({
            id: blockHistoryId,
            blockDetails: {
              status: response === true ? BlockDetailsStatus.SUCCESS : BlockDetailsStatus.FAILED,
              meta: { payload, response },
            },
          });
        }
      }

      return { message: 'Block dates updated successfully', propertySerialId };
    } catch (error) {
      console.error(`[${new Date().toISOString()}] [CREATE_BLOCK_DATE_ERROR] operation=create, propertySerialId=${propertySerialId}, status=FAILED, error=${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Dedicated handler for cluster-specific block date creation operations.
   * - Updates parent property block dates when applicable
   * - Applies block dates to trigger and affected child properties
   * - Prepares properties to notify Channel Manager
   * - Creates cluster-aware block history
   */
  private async handleClusterBlockDateCreation(
    property: { _id: Types.ObjectId },
    dates: string[],
    blockData: PropertyBlockDate,
    clusterMappings: any,
    parentPropertyBlockData: BlockDocument[],
    parentPropertyId?: string | null,
    parentProperty?: any
  ): Promise<{ propertiesToNotify: string[]; blockHistoryId?: Types.ObjectId }> {
    const operationTimestamp = new Date().toISOString();
    const affectedPropertiesWithoutParent = (clusterMappings?.affectProperty)?.filter(
      (affect: any) => affect.hhPropertyId != parentPropertyId
    ) || [];

    // console.log(`[${operationTimestamp}] [CLUSTER_BLOCK_CREATION] triggerPropertyId=${property._id}, hasParent=${!!parentPropertyId}, parentPropertyId=${parentPropertyId || 'N/A'}, affectedCount=${affectedPropertiesWithoutParent.length}`);

    // When cluster and parent exist, update parent's block dates and children accordingly
    if (clusterMappings && parentPropertyId && parentProperty) {
      // Sort dates and normalize to start of day (no time consideration)
      dates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
      const startDate = this.normalizeDateToStartOfDay(new Date(dates[0]));
      const endDate = this.normalizeDateToStartOfDay(new Date(dates[dates.length - 1]));
      endDate.setUTCDate(endDate.getUTCDate() + 1); // Checkout date is exclusive

      const isParentTrigger = property._id.toString() === parentPropertyId;

      // console.log(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION] triggerPropertyId=${property._id}, isParentTrigger=${isParentTrigger}, dateRange=${startDate.toISOString().slice(0, 10)}_to_${endDate.toISOString().slice(0, 10)}`);

      // ✅ OPTIMIZED: Cache parent block dates once at the start (eliminates 2 duplicate DB calls)
      const parentBlockDatesCache = await this.propertyBlockDateRepository.getBlockDateList(new Types.ObjectId(parentPropertyId));
      const triggerBlocksCache = isParentTrigger
        ? parentBlockDatesCache
        : await this.propertyBlockDateRepository.getBlockDateList(property._id);

      // console.log(`[${operationTimestamp}] [CLUSTER_BLOCK_CREATION] isParentTrigger=${isParentTrigger}, triggerBlocksCached=${triggerBlocksCache.length}, parentBlocksCached=${parentBlockDatesCache.length}`);

      // Merge with trigger property's blocks (uses cached data)
      let mergeStartDate = startDate;
      let mergeEndDate = endDate;

      let expanded = true;
      while (expanded) {
        expanded = false;
        const currentStart = mergeStartDate.getTime();
        const currentEnd = mergeEndDate.getTime();

        for (const existingBlock of triggerBlocksCache) {
          if (this.shouldDirectManualOverrideBlock(blockData, existingBlock)) {
            continue;
          }

          if (existingBlock.startDate && existingBlock.endDate) {
            const blockStart = this.normalizeDateToStartOfDay(existingBlock.startDate).getTime();
            const blockEnd = this.normalizeDateToStartOfDay(existingBlock.endDate).getTime();

            const hasOverlap = blockStart < currentEnd && blockEnd > currentStart;
            const touchesOnly = (blockEnd === currentStart || blockStart === currentEnd);
            const overlaps = hasOverlap && !touchesOnly;

            if (overlaps) {
              const normalizedStart = this.normalizeDateToStartOfDay(existingBlock.startDate);
              const normalizedEnd = this.normalizeDateToStartOfDay(existingBlock.endDate);

              if (normalizedStart < mergeStartDate) {
                mergeStartDate = normalizedStart;
                expanded = true;
              }
              if (normalizedEnd > mergeEndDate) {
                mergeEndDate = normalizedEnd;
                expanded = true;
              }
            }
          }
        }
      }

      // console.log(`[${operationTimestamp}] [CLUSTER_BLOCK_CREATION] phase=${isParentTrigger ? 'parentMerge' : 'childMerge'}Complete, mergedRange=${mergeStartDate.toISOString().slice(0, 10)}_to_${mergeEndDate.toISOString().slice(0, 10)}`);

      // Calculate parent's aggregate merge range using cached data
      let parentMergeStartDate = mergeStartDate;
      let parentMergeEndDate = mergeEndDate;
      let parentExpanded = true;

      while (parentExpanded) {
        parentExpanded = false;
        const currentStart = parentMergeStartDate.getTime();
        const currentEnd = parentMergeEndDate.getTime();

        for (const existingBlock of parentBlockDatesCache) {
          if (existingBlock.startDate && existingBlock.endDate) {
            const blockStart = this.normalizeDateToStartOfDay(existingBlock.startDate).getTime();
            const blockEnd = this.normalizeDateToStartOfDay(existingBlock.endDate).getTime();

            const hasOverlap = blockStart < currentEnd && blockEnd > currentStart;
            const touchesOnly = (blockEnd === currentStart || blockStart === currentEnd);
            const overlaps = hasOverlap && !touchesOnly;

            if (overlaps) {
              const normalizedStart = this.normalizeDateToStartOfDay(existingBlock.startDate);
              const normalizedEnd = this.normalizeDateToStartOfDay(existingBlock.endDate);

              if (normalizedStart < parentMergeStartDate) {
                parentMergeStartDate = normalizedStart;
                parentExpanded = true;
              }
              if (normalizedEnd > parentMergeEndDate) {
                parentMergeEndDate = normalizedEnd;
                parentExpanded = true;
              }
            }
          }
        }
      }

      // console.log(`[${operationTimestamp}] [CLUSTER_BLOCK_CREATION] phase=parentAggregate, parentMergedRange=${parentMergeStartDate.toISOString().slice(0, 10)}_to_${parentMergeEndDate.toISOString().slice(0, 10)}`);

      // Prepare new block for parent (uses parent's aggregate range)
      // If child triggers the block, parent gets "Child Listing Blocked" reason
      const parentBlockReason = isParentTrigger ? blockData.reason : 'Child Listing Blocked';
      const newParentBlockDate: BlockDocument = {
        _id: new Types.ObjectId(),
        startDate: parentMergeStartDate,
        endDate: parentMergeEndDate,
        blockType: blockData.blockType,
        reason: parentBlockReason,
        bookingId: blockData?.bookingId,
        blockId: blockData?.blockId || this.generateRandomString(5),
        propertyId: new Types.ObjectId(parentPropertyId),
      } as unknown as BlockDocument;

      // Generate blocks for property collection (from property.blockDates)
      const { pullBlockIds: parentPullBlockIds, pushBlocks: parentPushBlocks } =
        await this.generateParentPropertyBlockDates(
          parentPropertyBlockData,
          [newParentBlockDate],
          parentMergeStartDate,
          parentMergeEndDate
        );

      // Generate blocks for propertyBlockDate collection
      const { pullBlockIds: blockDatePullIds, pushBlocks: blockDatePushBlocks } =
        await this.generateParentPropertyBlockDates(
          parentBlockDatesCache,
          [newParentBlockDate],
          parentMergeStartDate,
          parentMergeEndDate
        );


      // Update parent property in transaction
      const session = await this.propertyBlockDateModel.startSession();
      try {
        await session.startTransaction();

        // console.log(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION] phase=updatingParent, parentPropertyId=${parentPropertyId}, transactionStarted=true`);

        // Update property collection blockDates attribute
        await this.propertyService.updateParentPropertyBlockDates(
          parentPushBlocks,
          new Types.ObjectId(parentPropertyId),
          parentPullBlockIds,
          session
        );

        // Update propertyBlockDate collection documents
        await this.propertyBlockDateRepository.updatePropertyBlockDate(
          new Types.ObjectId(parentPropertyId),
          blockDatePushBlocks,
          blockDatePullIds,
          session
        );

        await session.commitTransaction();

        // console.log(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION] phase=parentUpdated, parentPropertyId=${parentPropertyId}, status=SUCCESS`);
      } catch (error) {
        await session.abortTransaction();
        // console.error(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION_ERROR] phase=parentUpdate, parentPropertyId=${parentPropertyId}, status=FAILED, error=${error.message}`);
        throw error;
      } finally {
        await session.endSession();
      }

      // Block dates for child properties (trigger + affected)
      // Include trigger property only if it's not the parent
      let childPropertyIds: Types.ObjectId[] = [];

      if (isParentTrigger && affectedPropertiesWithoutParent.length === 0) {
        // Parent is trigger and no affected properties from mapping - get children from cluster definition
        try {
          const cluster = await this.propertyClusterService.getClusterOfTriggerProperty(property._id);
          if (cluster && cluster.propertyIds && Array.isArray(cluster.propertyIds)) {
            childPropertyIds = cluster.propertyIds
              .filter((p: any) => p.isParent !== true && p.hhPropertyId)
              .map((p: any) => new Types.ObjectId(p.hhPropertyId.toString()));

            // console.log(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION] phase=fetchChildrenFromCluster, parentPropertyId=${parentPropertyId}, childrenFromCluster=${childPropertyIds.length}`);
          }
        } catch (err) {
          // console.error(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION_ERROR] phase=fetchChildrenFromCluster, error=${err.message}`);
        }
      } else {
        // Use the existing logic for child trigger or when affected properties exist
        childPropertyIds = [
          ...(isParentTrigger ? [] : [property._id]),
          ...affectedPropertiesWithoutParent.map((affect: any) => new Types.ObjectId(affect.hhPropertyId))
        ];
      }

      // Deduplicate child properties
      const childProperties: Types.ObjectId[] = childPropertyIds.filter((id, index, self) =>
        index === self.findIndex(otherId => otherId.toString() === id.toString())
      );

      // console.log(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION] phase=processingChildren, triggerPropertyId=${property._id}, childPropertiesCount=${childProperties.length}, childPropertyIds=${childProperties.map(id => id.toString()).join(',')}`);

      // Process each child property
      for (const childPropertyId of childProperties) {
        // Determine if this is the trigger child
        const isCurrentTriggerChild = childPropertyId.toString() === property._id.toString();

        // Use the trigger child's merge range, or calculate new range for affected children
        let childMergeStartDate: Date;
        let childMergeEndDate: Date;

        if (isCurrentTriggerChild) {
          // Use the already calculated merge range for trigger child
          childMergeStartDate = mergeStartDate;
          childMergeEndDate = mergeEndDate;
        } else {
          // For affected children, calculate their own merge range
          childMergeStartDate = startDate;
          childMergeEndDate = endDate;

          const childExistingBlocks = await this.propertyBlockDateRepository.getBlockDateList(childPropertyId);

          let childExpanded = true;
          while (childExpanded) {
            childExpanded = false;
            const currentStart = childMergeStartDate.getTime();
            const currentEnd = childMergeEndDate.getTime();

            for (const existingBlock of childExistingBlocks) {
              if (existingBlock.startDate && existingBlock.endDate) {
                const blockStart = this.normalizeDateToStartOfDay(existingBlock.startDate).getTime();
                const blockEnd = this.normalizeDateToStartOfDay(existingBlock.endDate).getTime();

                const hasOverlap = blockStart < currentEnd && blockEnd > currentStart;
                const touchesOnly = (blockEnd === currentStart || blockStart === currentEnd);
                const overlaps = hasOverlap && !touchesOnly;

                if (overlaps) {
                  const normalizedStart = this.normalizeDateToStartOfDay(existingBlock.startDate);
                  const normalizedEnd = this.normalizeDateToStartOfDay(existingBlock.endDate);

                  if (normalizedStart < childMergeStartDate) {
                    childMergeStartDate = normalizedStart;
                    childExpanded = true;
                  }
                  if (normalizedEnd > childMergeEndDate) {
                    childMergeEndDate = normalizedEnd;
                    childExpanded = true;
                  }
                }
              }
            }
          }
        }

        // console.log(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION] phase=childMergeCalculated, childPropertyId=${childPropertyId}, isTrigger=${isCurrentTriggerChild}, mergedRange=${childMergeStartDate.toISOString().slice(0, 10)}_to_${childMergeEndDate.toISOString().slice(0, 10)}`);

        // Fetch existing blocks from property.blockDates array
        const overlappingRecords = await this.propertyService.getPropertyDetail(childPropertyId);
        const existingPropertyBlockData = (overlappingRecords?.blockDates || []) as unknown as BlockDocument[];

        // Fetch existing blocks from propertyBlockDate collection
        const existingBlockDateRecords = await this.propertyBlockDateRepository.getBlockDateList(childPropertyId);

        // If parent triggers the block, children get "Parent Listing Blocked" reason
        // If this is the trigger child itself, keep original reason
        const childBlockReason = isParentTrigger ? 'Parent Listing Blocked' :
          (isCurrentTriggerChild ? blockData.reason : 'Child Listing Blocked');
        const newChildBlockDate: BlockDocument = {
          _id: new Types.ObjectId(),
          startDate: childMergeStartDate,
          endDate: childMergeEndDate,
          propertyId: childPropertyId,
          reason: childBlockReason,
          blockType: blockData.blockType,
          bookingId: blockData.bookingId,
          blockId: this.generateRandomString(5), // Always generate unique blockId for child properties
          status: true,
          deleted: false,
        } as unknown as BlockDocument;

        // Generate blocks for property.blockDates array
        const { pullBlockIds: childPullBlockIds, pushBlocks: childPushBlocks } =
          await this.generateParentPropertyBlockDates(
            existingPropertyBlockData,
            [newChildBlockDate],
            childMergeStartDate,
            childMergeEndDate
          );

        // console.log(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION] phase=childBlockGenerated, childPropertyId=${childPropertyId}, pullBlockIdsCount=${childPullBlockIds.length}, pushBlocksCount=${childPushBlocks.length}`);

        // Update property.blockDates array
        await this.propertyService.updateParentPropertyBlockDates(
          childPushBlocks,
          childPropertyId,
          childPullBlockIds
        );

        // Generate blocks for propertyBlockDate collection
        const { pullBlockIds: blockDatePullIds, pushBlocks: blockDatePushBlocks } =
          await this.generateParentPropertyBlockDates(
            existingBlockDateRecords,
            [newChildBlockDate],
            childMergeStartDate,
            childMergeEndDate
          );

        // console.log(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION] phase=childBlockDateCollectionOutput, childPropertyId=${childPropertyId}, pullBlockIdsCount=${blockDatePullIds.length}, pushBlocksCount=${blockDatePushBlocks.length}`);

        // Update propertyBlockDate collection
        await this.propertyBlockDateRepository.updatePropertyBlockDate(
          childPropertyId,
          blockDatePushBlocks,
          blockDatePullIds
        );

        // console.log(`[${new Date().toISOString()}] [CLUSTER_BLOCK_CREATION] phase=childUpdated, childPropertyId=${childPropertyId}, status=SUCCESS`);
      }

      // Create cluster-aware block history
      const sortedDates = dates.map((date) => new Date(date)).sort((a, b) => a.getTime() - b.getTime());
      const dateRanges = this.generateContiguousDateRanges(sortedDates);

      const clusterDetails = {
        clusterId: clusterMappings?.clusterId ? new ObjectId(String(clusterMappings.clusterId)) : undefined,
        status: ClusterBlockDetailsStatus.CONNECTED,
        meta: { clusterMappings },
        mappingDetails: [],
      };

      const blockHistoryId = await this.propertyBlockHistoryService.upsertBlockHistory({
        id: null,
        type: blockData?.bookingId ? BlockHistoryType.BOOK : BlockHistoryType.BLOCK,
        blockDetails: {
          status: BlockDetailsStatus.SUCCESS,
          meta: {
            payload: { _id: property._id, dateRanges, block: blockData, clusterDetails },
            response: blockData,
          },
        },
        bookingId: blockData.bookingId,
        propertyId: property._id,
      });

      const propertiesToNotify = [
        parentPropertyId.toString(),
        ...childProperties.map(id => id.toString()),
      ];

      return { propertiesToNotify };
    }

    // If cluster exists but no parent, return properties to notify
    if (clusterMappings) {
      const propertiesToNotify = [
        property._id.toString(),
        ...affectedPropertiesWithoutParent.map((p: any) => p.hhPropertyId.toString()),
      ];

      // Create block history for non-parent cluster
      const sortedDates = dates.map((date) => new Date(date)).sort((a, b) => a.getTime() - b.getTime());
      const dateRanges = this.generateContiguousDateRanges(sortedDates);

      const blockHistoryId = await this.propertyBlockHistoryService.upsertBlockHistory({
        id: null,
        type: blockData?.bookingId ? BlockHistoryType.BOOK : BlockHistoryType.BLOCK,
        blockDetails: {
          status: BlockDetailsStatus.SUCCESS,
          meta: {
            payload: { _id: property._id, dateRanges, block: blockData },
            response: blockData,
          },
        },
        bookingId: blockData.bookingId,
        propertyId: property._id,
      });

      return { propertiesToNotify };
    }

    return { propertiesToNotify: [property._id.toString()] };
  }

  /**
   * Helper function to normalize date to start of day (00:00:00.000)
   * Removes time component for date-only comparisons
   */
  private normalizeDateToStartOfDay(date: Date): Date {
    const normalized = new Date(date);
    normalized.setUTCHours(0, 0, 0, 0);
    return normalized;
  }

  /**
   * Expands a date range by finding overlapping blocks and merging them.
   * Uses an iterative approach to expand the range until no more overlaps are found.
   * @param blocks - Array of existing block documents to check for overlap
   * @param startDate - Initial start date to expand from
   * @param endDate - Initial end date to expand to
   * @returns Expanded start and end dates that encompass all overlapping blocks
   */
  private expandMergeRange(
    blocks: BlockDocument[],
    startDate: Date,
    endDate: Date
  ): { start: Date; end: Date } {
    // Validate input dates
    const inputStart = startDate instanceof Date && !isNaN(startDate.getTime()) ? startDate : new Date();
    const inputEnd = endDate instanceof Date && !isNaN(endDate.getTime()) ? endDate : new Date();

    let mergeStart = this.normalizeDateToStartOfDay(inputStart);
    let mergeEnd = this.normalizeDateToStartOfDay(inputEnd);

    let expanded = true;
    while (expanded) {
      expanded = false;
      const currentStart = mergeStart.getTime();
      const currentEnd = mergeEnd.getTime();

      for (const block of blocks) {
        if (!block.startDate || !block.endDate) continue;

        const blockStart = this.normalizeDateToStartOfDay(block.startDate).getTime();
        const blockEnd = this.normalizeDateToStartOfDay(block.endDate).getTime();

        // Check for actual overlap (not just touching at boundaries)
        const hasOverlap = blockStart < currentEnd && blockEnd > currentStart;
        const touchesOnly = blockEnd === currentStart || blockStart === currentEnd;

        if (hasOverlap && !touchesOnly) {
          const normalizedStart = this.normalizeDateToStartOfDay(block.startDate);
          const normalizedEnd = this.normalizeDateToStartOfDay(block.endDate);

          if (normalizedStart.getTime() < mergeStart.getTime()) {
            mergeStart = normalizedStart;
            expanded = true;
          }
          if (normalizedEnd.getTime() > mergeEnd.getTime()) {
            mergeEnd = normalizedEnd;
            expanded = true;
          }
        }
      }
    }

    return { start: mergeStart, end: mergeEnd };
  }

  /**
   * Generates a random alphanumeric string of specified length.
   * Defaults to 12 characters if no length is provided.
   */
  private generateRandomString(length: number = 12): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  private getOtaDisplayName(source: string): string {
    const map: Record<string, string> = {
      airbnb: 'Airbnb',
      bookingcom: 'Booking.com',
      makemytrip: 'MakeMyTrip',
      agoda: 'Agoda',
      goibibo: 'Goibibo',
    };
    return map[source?.toLowerCase()] ?? 'OTA';
  }

  private async resolveBookingSourceName(block: any): Promise<string> {
    if (block.blockType === BlockType.OTHEROTA && block.bookingId) {
      try {
        const bookings = await lastValueFrom(
          this.bookingClient.send('getOtherOtaBookingDetail', [block.bookingId]),
        );
        const booking = Array.isArray(bookings) ? bookings[0] : bookings;
        if (booking?.source) return this.getOtaDisplayName(booking.source);
      } catch {
        // fall through to default
      }
    }
    return 'Homeyhuts';
  }

  /**
   * Checks if a booking block truly overlaps with the unblock range.
   * A booking's endDate is the checkout date (not an occupied night),
   * so we treat the booking's occupied range as [startDate, endDate) — exclusive of endDate.
   */
  private isBookingBlockRealOverlap(
    block: any,
    unblockStart: Date,
    unblockEnd: Date,
    bookingBlockTypes: BlockType[],
  ): boolean {
    if (!bookingBlockTypes.includes(block?.blockType as BlockType)) return false;

    // Normalize all dates to UTC midnight to avoid timezone-related false positives.
    // Without normalization, a date like "2025-06-17" parsed in IST becomes
    // 2025-06-16T18:30:00Z, which would incorrectly overlap with a checkout on
    // 2025-06-17T00:00:00Z even though the 17th is the checkout day (not a booked night).
    const normalizeToUTCMidnight = (d: Date | string): number => {
      const date = new Date(d);
      date.setUTCHours(0, 0, 0, 0);
      return date.getTime();
    };

    const blockStart = normalizeToUTCMidnight(block.startDate);
    const blockEnd = normalizeToUTCMidnight(block.endDate); // checkout day — not a booked night
    const rangeStart = normalizeToUTCMidnight(unblockStart);
    const rangeEnd = normalizeToUTCMidnight(unblockEnd);
    return rangeStart < blockEnd && rangeEnd > blockStart;
  }

  private async validateClusterBlockDateConstraints(
    propertyId: Types.ObjectId,
    startDate: Date,
    endDate: Date,
  ): Promise<void> {
    const clusters = await this.propertyClusterService.getClusterByHHPropertyId(
      propertyId.toString(),
    );
    const cluster = clusters?.[0];
    if (!cluster) return;

    const bookingBlockTypes = [
      BlockType.BOOKING,
      BlockType.OTHEROTA,
      BlockType.MANUAL_DIRECT_BOOKING,
      BlockType.BOOKING_REQUEST,
    ];

    // Normalize input dates to UTC midnight to avoid timezone issues.
    // e.g. new Date("2025-06-17") in IST → 2025-06-16T18:30:00Z, which would
    // cause false-positive overlaps with blocks stored at UTC midnight.
    const normalizedStart = new Date(startDate);
    normalizedStart.setUTCHours(0, 0, 0, 0);

    // The input range [startDate, endDate] is inclusive. findOverlappingRecord treats
    // endDate as exclusive, so add 1 day to catch bookings starting on the last date.
    const queryEnd = new Date(endDate);
    queryEnd.setUTCHours(0, 0, 0, 0);
    queryEnd.setDate(queryEnd.getDate() + 1);

    const isParent = cluster.propertyIds?.find(
      (p) => p.hhPropertyId.toString() === propertyId.toString(),
    )?.isParent ?? false;

    if (isParent) {
      // Parent: check if any child has an active booking on these dates
      const childPropertyIds = cluster.propertyIds
        ?.filter((p) => !p.isParent && p.hhPropertyId)
        .map((p) => new Types.ObjectId(p.hhPropertyId.toString())) || [];

      const childBlockChecks = await Promise.all(
        childPropertyIds.map((childId) =>
          this.propertyBlockDateRepository.findOverlappingRecord(normalizedStart, queryEnd, childId),
        ),
      );

      const firstChildBookingBlock = childBlockChecks
        .flat()
        .find((block) => this.isBookingBlockRealOverlap(block, normalizedStart, queryEnd, bookingBlockTypes));

      if (firstChildBookingBlock) {
        const otaName = await this.resolveBookingSourceName(firstChildBookingBlock);
        const suffix = firstChildBookingBlock.blockType === BlockType.OTHEROTA
          ? ` (via OTA)`
          : '';
        throw new BadRequestException(
          `Cannot unblock: One or more child properties have active bookings/ Blocking from "${otaName}" for the selected dates${suffix}.`,
        );
      }
    } else {
      // Child: check if parent has an active booking on these dates
      const parentPropertyId = cluster.propertyIds?.find((p) => p.isParent)?.hhPropertyId;
      if (!parentPropertyId) return;

      const [parentBlocks, parentProperty] = await Promise.all([
        this.propertyBlockDateRepository.findOverlappingRecord(
          normalizedStart,
          queryEnd,
          new Types.ObjectId(parentPropertyId.toString()),
        ),
        this.propertyRepository.findOne({ _id: new Types.ObjectId(parentPropertyId.toString()) }),
      ]);

      const bookingBlock = parentBlocks?.find((block) =>
        this.isBookingBlockRealOverlap(block, normalizedStart, queryEnd, bookingBlockTypes),
      );

      if (bookingBlock) {
        const otaName = await this.resolveBookingSourceName(bookingBlock);
        const parentTitle = (parentProperty as any)?.title ?? 'the parent property';
        throw new BadRequestException(
          `Cannot unblock: The parent property "${parentTitle}" has an active booking from "${otaName}" for the selected dates.`,
        );
      }
    }
  }

  async checkClusterHasBookingBlock(data: {
    propertyId: string;
    startDate: string;
    endDate: string;
  }): Promise<{ hasBooking: boolean; sourceName?: string; isOTA?: boolean }> {
    const propertyId = new Types.ObjectId(data.propertyId);
    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);
    // The input dates may be inclusive. Add 1 day for exclusive upper bound in overlap queries.
    const queryEnd = new Date(endDate);
    queryEnd.setUTCHours(0, 0, 0, 0);
    queryEnd.setDate(queryEnd.getDate() + 1);
    console.log(`[${new Date().toISOString()}] [CHECK_BOOKING_BLOCK] propertyId=${propertyId}, startDate=${startDate.toISOString()}, endDate=${endDate.toISOString()}, queryEnd=${queryEnd.toISOString()}`);

    const bookingBlockTypes = [
      BlockType.BOOKING,
      BlockType.OTHEROTA,
      BlockType.MANUAL_DIRECT_BOOKING,
      BlockType.BOOKING_REQUEST,
    ];

    const findBookingBlock = (blocks: any[]) =>
      blocks?.find((block) => this.isBookingBlockRealOverlap(block, startDate, queryEnd, bookingBlockTypes));
    console.log("-----------------------------------------------------------------------------");
    const clusters = await this.propertyClusterService.getClusterByHHPropertyId(
      propertyId.toString(),
    );
    console.log(`[${new Date().toISOString()}] [CHECK_CLUSTER_BOOKING_BLOCK] clustersFound=${clusters?.length ?? 0} for propertyId=${propertyId}`);
    const cluster = clusters?.[0];
    if (!cluster) {
      const selfBlocks = await this.propertyBlockDateRepository.findOverlappingRecord(
        startDate,
        queryEnd,
        propertyId,
      );
      const bookingBlock = findBookingBlock(selfBlocks ?? []);
      if (!bookingBlock) return { hasBooking: false };

      const sourceName = await this.resolveBookingSourceName(bookingBlock);
      return { hasBooking: true, sourceName, isOTA: bookingBlock.blockType === BlockType.OTHEROTA };
    }
    console.log("+++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++", cluster._id, cluster.propertyIds);

    const isParent = cluster.propertyIds?.find(
      (p) => p.hhPropertyId.toString() === propertyId.toString(),
    )?.isParent ?? false;
      console.log(`[CHECK_CLUSTER_BOOKING_BLOCK] clusterId=${cluster._id}, isParent=${isParent}`);
    if (isParent) {
      const childPropertyIds = cluster.propertyIds
        ?.filter((p) => !p.isParent && p.hhPropertyId)
        .map((p) => new Types.ObjectId(p.hhPropertyId.toString())) || [];

        console.log(`[CHECK_CLUSTER_BOOKING_BLOCK] isParent=true, childPropertyIdsCount=${childPropertyIds.length}, childPropertyIds=${childPropertyIds.map(id => id.toString()).join(',')}`);

      const [selfBlocks, ...childBlockChecks] = await Promise.all([
        this.propertyBlockDateRepository.findOverlappingRecord(startDate, queryEnd, propertyId),
        ...childPropertyIds.map((childId) =>
          this.propertyBlockDateRepository.findOverlappingRecord(startDate, queryEnd, childId),
        ),
      ]);

      const bookingBlock = findBookingBlock(selfBlocks ?? []) ?? childBlockChecks.flatMap((b) => b ?? []).find((b) => this.isBookingBlockRealOverlap(b, startDate, queryEnd, bookingBlockTypes));
      if (!bookingBlock) return { hasBooking: false };

      const sourceName = await this.resolveBookingSourceName(bookingBlock);
      return { hasBooking: true, sourceName, isOTA: bookingBlock.blockType === BlockType.OTHEROTA };
    } else {
     const parentPropertyId = cluster.propertyIds?.find((p) => p.isParent)?.hhPropertyId;
      if (!parentPropertyId) return;

      const [parentBlocks, parentProperty] = await Promise.all([
        this.propertyBlockDateRepository.findOverlappingRecord(
          startDate,
          queryEnd,
          new Types.ObjectId(parentPropertyId.toString()),
        ),
        this.propertyRepository.findOne({ _id: new Types.ObjectId(parentPropertyId.toString()) }),
      ]);

      const bookingBlock = parentBlocks?.find((block) =>
        this.isBookingBlockRealOverlap(block, startDate, queryEnd, bookingBlockTypes),
      );


      if (bookingBlock) {
        console.log(`[${new Date().toISOString()}] [CHECK_CLUSTER_BOOKING_BLOCK] bookingBlock found on child property, blockId=${bookingBlock._id}, blockType=${bookingBlock.blockType}`);
        const sourceName = await this.resolveBookingSourceName(bookingBlock);
        return { hasBooking: true, sourceName, isOTA: bookingBlock.blockType === BlockType.OTHEROTA };
      }

      return { hasBooking: false };
    }
  }

  private async handleSinglePropertyBlockDateCreation(
    property: { _id: Types.ObjectId },
    dates: string[],
    blockData: PropertyBlockDate
  ): Promise<{ propertiesToNotify: string[]; blockHistoryId?: Types.ObjectId }> {
    const operationTimestamp = new Date().toISOString();

    console.log(`[${operationTimestamp}] [SINGLE_BLOCK_CREATION] propertyId=${property._id}, datesCount=${dates.length}`);

    // Prepare date range from provided dates
    dates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
    const startDate = new Date(dates[0]);
    startDate.setUTCHours(0, 0, 0, 0);
    const endDate = new Date(dates[dates.length - 1]);
    endDate.setUTCDate(endDate.getUTCDate() + 1);
    endDate.setUTCHours(0, 0, 0, 0);

    // Fetch existing blocks from property.blockDates array
    const propertyDetail = await this.propertyService.getPropertyDetail(property._id);
    const existingPropertyBlockData = (propertyDetail?.blockDates || []) as unknown as BlockDocument[];

    // Fetch existing blocks from propertyBlockDate collection
    const existingBlockDateRecords = await this.propertyBlockDateRepository.getBlockDateList(property._id);


    // For single property: find gaps in the requested range only
    const { pullBlockIds: propertyPullBlockIds, pushBlocks: propertyPushBlocks } =
      this.generateSinglePropertyBlockDates(
        existingPropertyBlockData,
        startDate,
        endDate,
        blockData,
        property._id
      );
    // console.log('property pullBlockIds', propertyPullBlockIds);
    // console.log('property pushBlocks', propertyPushBlocks);

    // console.log(`[${new Date().toISOString()}] [SINGLE_BLOCK_CREATION] phase=propertyCollectionGenerated, propertyId=${property._id}, pullBlockIdsCount=${propertyPullBlockIds.length}, pushBlocksCount=${propertyPushBlocks.length}`);

    // Generate blocks for propertyBlockDate collection
    const { pullBlockIds: blockDatePullIds, pushBlocks: blockDatePushBlocks } =
      this.generateSinglePropertyBlockDates(
        existingBlockDateRecords,
        startDate,
        endDate,
        blockData,
        property._id
      );

    // console.log('blockDate pullBlockIds', blockDatePullIds);
    // console.log('blockDate pushBlocks', blockDatePushBlocks);

    // console.log(`[${new Date().toISOString()}] [SINGLE_BLOCK_CREATION] phase=blockDateCollectionGenerated, propertyId=${property._id}, pullBlockIdsCount=${blockDatePullIds.length}, pushBlocksCount=${blockDatePushBlocks.length}`);

    const session = await this.propertyBlockDateModel.startSession();

    try {
      await session.startTransaction();

      // console.log(`[${new Date().toISOString()}] [SINGLE_BLOCK_CREATION] phase=updatingProperty, propertyId=${property._id}, transactionStarted=true`);

      // Update property.blockDates array
      await this.propertyService.updateParentPropertyBlockDates(
        propertyPushBlocks,
        property._id,
        [],
        session
      );

      // Update propertyBlockDate collection
      await this.propertyBlockDateRepository.updatePropertyBlockDate(
        property._id,
        blockDatePushBlocks,
        [],
        session
      );

      await session.commitTransaction();

      // console.log(`[${new Date().toISOString()}] [SINGLE_BLOCK_CREATION] phase=propertyUpdated, propertyId=${property._id}, status=SUCCESS`);
    } catch (error) {
      await session.abortTransaction();
      // console.error(`[${new Date().toISOString()}] [SINGLE_BLOCK_CREATION_ERROR] phase=propertyUpdate, propertyId=${property._id}, status=FAILED, error=${error.message}`);
      throw error;
    } finally {
      await session.endSession();
    }

    // Create block history
    const sortedDates = dates.map((date) => new Date(date)).sort((a, b) => a.getTime() - b.getTime());
    const dateRanges = this.generateContiguousDateRanges(sortedDates);

    await this.propertyBlockHistoryService.upsertBlockHistory({
      id: null,
      type: blockData?.bookingId ? BlockHistoryType.BOOK : BlockHistoryType.BLOCK,
      blockDetails: {
        status: BlockDetailsStatus.SUCCESS,
        meta: {
          payload: { _id: property._id, dateRanges, block: blockData },
          response: blockData,
        },
      },
      bookingId: blockData.bookingId,
      propertyId: property._id,
    });

    // console.log(`[${new Date().toISOString()}] [SINGLE_BLOCK_CREATION] phase=complete, propertyId=${property._id}, status=SUCCESS`);

    return {
      propertiesToNotify: [property._id.toString()]
    };
  }

  /**
   * Generate block dates for single property - only fills gaps within requested range
   * Does NOT modify or fragment existing blocks outside the range
   */
  private generateSinglePropertyBlockDates(
    existingBlocks: BlockDocument[],
    requestedStart: Date,
    requestedEnd: Date,
    blockData: PropertyBlockDate,
    propertyId: Types.ObjectId
  ): { pullBlockIds: Types.ObjectId[]; pushBlocks: PartialBlockDocument[] } {

    const requestedStartTime = requestedStart.getTime();
    const requestedEndTime = requestedEnd.getTime();
    const pullBlockIds: Types.ObjectId[] = [];
    const preservedFragments: PartialBlockDocument[] = [];

    // console.log(`[generateSinglePropertyBlockDates] Input: existingBlocksCount=${existingBlocks.length}, requestedRange=${requestedStart.toISOString()}_to_${requestedEnd.toISOString()}`);

    // Find all existing blocks that overlap with requested range
    const overlappingBlocks = existingBlocks.filter(block => {
      if (!block.startDate || !block.endDate) return false;
      const blockStart = block.startDate.getTime();
      const blockEnd = block.endDate.getTime();
      // Check if there's any overlap with requested range
      return blockStart < requestedEndTime && blockEnd > requestedStartTime;
    }).sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

    const coverageBlocks = overlappingBlocks.filter((block) => {
      if (!this.shouldDirectManualOverrideBlock(blockData, block)) {
        return true;
      }

      if (block._id) {
        pullBlockIds.push(block._id);
      }

      const blockStart = block.startDate.getTime();
      const blockEnd = block.endDate.getTime();

      if (blockStart < requestedStartTime) {
        preservedFragments.push({
          startDate: new Date(blockStart),
          endDate: new Date(requestedStartTime),
          blockType: block.blockType,
          reason: block.reason,
          propertyId: block.propertyId,
          bookingId: block.bookingId,
          blockId: block.blockId,
          status: true,
          deleted: false,
          deletedAt: null,
        });
      }

      if (blockEnd > requestedEndTime) {
        preservedFragments.push({
          startDate: new Date(requestedEndTime),
          endDate: new Date(blockEnd),
          blockType: block.blockType,
          reason: block.reason,
          propertyId: block.propertyId,
          bookingId: block.bookingId,
          blockId: block.blockId,
          status: true,
          deleted: false,
          deletedAt: null,
        });
      }

      return false;
    });

    if (pullBlockIds.length > 0) {
      console.log(
        `[${new Date().toISOString()}] [BLOCK_REASON_PRECEDENCE] scope=single_property propertyId=${propertyId.toString()} requestedRange=${requestedStart.toISOString()}_${requestedEnd.toISOString()} overriddenPropagationBlocks=${pullBlockIds.length}`,
      );
    }

    // If no overlapping blocks, create one block for entire range
    if (coverageBlocks.length === 0) {
      const newBlock = {
        _id: new Types.ObjectId(),
        startDate: requestedStart,
        endDate: requestedEnd,
        blockType: blockData.blockType,
        reason: blockData.reason,
        propertyId: propertyId,
        bookingId: blockData.bookingId,
        blockId: blockData.blockId || this.generateRandomString(5),
        status: true,
        deleted: false,
        deletedAt: null,
      };

      // console.log(`[generateSinglePropertyBlockDates] No overlapping blocks - creating full range block`);
      return { pullBlockIds, pushBlocks: [...preservedFragments, newBlock] };
    }

    // Find gaps within the requested range
    const gaps: { start: Date; end: Date }[] = [];
    let currentPosition = requestedStartTime;

    for (const block of coverageBlocks) {
      const blockStart = Math.max(block.startDate.getTime(), requestedStartTime);
      const blockEnd = Math.min(block.endDate.getTime(), requestedEndTime);

      // If there's a gap before this block
      if (currentPosition < blockStart) {
        gaps.push({
          start: new Date(currentPosition),
          end: new Date(blockStart)
        });
        // console.log(`[generateSinglePropertyBlockDates] Found gap: ${new Date(currentPosition).toISOString()}_to_${new Date(blockStart).toISOString()}`);
      }

      // Move current position to end of this block (within requested range)
      currentPosition = Math.max(currentPosition, blockEnd);
    }

    // Check if there's a gap after the last block
    if (currentPosition < requestedEndTime) {
      gaps.push({
        start: new Date(currentPosition),
        end: new Date(requestedEndTime)
      });
      // console.log(`[generateSinglePropertyBlockDates] Found gap at end: ${new Date(currentPosition).toISOString()}_to_${new Date(requestedEndTime).toISOString()}`);
    }

    // Create blocks for all gaps
    const pushBlocks: PartialBlockDocument[] = [
      ...preservedFragments,
      ...gaps.map(gap => ({
        _id: new Types.ObjectId(),
        startDate: gap.start,
        endDate: gap.end,
        blockType: blockData.blockType,
        reason: blockData.reason,
        propertyId: propertyId,
        bookingId: blockData.bookingId,
        blockId: blockData.blockId || this.generateRandomString(5),
        status: true,
        deleted: false,
        deletedAt: null,
      })),
    ];


    return {
      pullBlockIds,
      pushBlocks
    };
  }

  /**
   * Builds a deduplicated availability payload for Channel Manager.
   * Filters invalid entries and prevents JSON parse errors.
   */
  private async buildAvailabilityPayloadForProperties(
    dates: string[],
    propertyIds: string[],
    availability: number
  ): Promise<Array<{ availability: number; date: string; property_id: string; room_type_id: string }>> {
    const uniqueSet = new Set<string>();
    const payload: Array<{ availability: number; date: string; property_id: string; room_type_id: string }> = [];
    console.log(`Building availability payload for ${propertyIds?.length} properties over ${dates?.length} dates:`, dates);
    // Normalize and compute contiguous sequence for the date span
    const normalizedDates = [...dates].sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
    if (normalizedDates?.length === 0) {
      return [];
    }
    const sequenceDates = getSpecificDates(
      new Date(normalizedDates[0]),
      new Date(normalizedDates[normalizedDates?.length - 1]),
      ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    ).map((d) => d.split('T')[0]);

    // Process properties with controlled concurrency to prevent memory overload
    // Limit concurrent operations for shared MongoDB servers
    const results: any[] = [];
    const batchSize = 3; // Process 3 properties at a time
    const totalBatches = Math.ceil(propertyIds?.length / batchSize);

    console.log(`Building availability payload: ${propertyIds?.length} properties in ${totalBatches} batches`);

    for (let i = 0; i < propertyIds?.length; i += batchSize) {
      const batch = propertyIds.slice(i, i + batchSize);
      const currentBatch = Math.floor(i / batchSize) + 1;

      console.log(`Processing availability batch ${currentBatch} of ${totalBatches} (${batch.length} properties)`);

      const batchPromises = batch.map(async (propertyId) => {
        try {
          const result = await this.generateFormattedDateRanges(sequenceDates, propertyId, availability);
          const values = Array.isArray((result as any)?.values) ? (result as any).values : [];
          return values.filter((item) => item && typeof item === 'object');
        } catch (e) {
          console.warn('Failed to build availability payload for property', { propertyId, error: (e as Error)?.message });
          return [];
        }
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);

      console.log(`Memory usage: ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)}MB`);

      // Release memory and allow event loop to process
      if (i + batchSize < propertyIds?.length) {
        await new Promise(resolve => setImmediate(resolve));
      }
    }

    console.log(`Completed building availability payload for all ${propertyIds?.length} properties`);

    // Flatten results and deduplicate
    for (const propertyValues of results) {
      for (const item of propertyValues) {
        try {
          const key = JSON.stringify(item);
          if (!uniqueSet.has(key)) {
            uniqueSet.add(key);
            payload.push(item);
          }
        } catch (e) {
          console.warn('Skipping invalid availability item', { item, error: (e as Error)?.message });
        }
      }
    }
    return payload;
  }

  /**
 * Processes block dates for a single property
 * Creates block records in database and block history
 */
  private async processBlockForProperty(
    propertyId: Types.ObjectId,
    dateRanges: Date[][],
    blockPayload: any,
  ) {
    // Fetch property details
    const propertyDetail = await this.propertyService.getPropertyDetail(propertyId);

    // Create block dates with transaction
    const blockData = await this.propertyBlockDateRepository.createBlockDateWithTransaction(
      propertyDetail,
      dateRanges,
      blockPayload,
    );

    // Create block history record
    let blockHistory: any = null;
    if (blockData) {
      blockHistory = await this.propertyBlockHistoryService.upsertBlockHistory({
        id: null,
        type: blockPayload.bookingId ? BlockHistoryType.BOOK : BlockHistoryType.BLOCK,
        blockDetails: {
          status: BlockDetailsStatus.SUCCESS,
          meta: {
            payload: { propertyDetail, dateRanges, blockPayload },
            response: blockData,
          },
        },
        bookingId: blockPayload.bookingId,
        propertyId: propertyDetail._id,
      });
    }

    // Return mapping log record
    return {
      propertyId,
      hhblockStatus: blockData ? BlockDetailsStatus.SUCCESS : BlockDetailsStatus.FAILED,
      meta: {
        payload: { propertyDetail, dateRanges, blockPayload },
        response: blockData,
      },
      blockHistoryId: blockHistory?._id,
    };
  }


  private generateContiguousDateRanges(sortedDates: Date[]) {
    const dateRanges = [];
    let tempRange = [];

    for (let i = 0; i < (sortedDates?.length || 0); i++) {
      tempRange.push(sortedDates[i]);
      const nextDate = new Date(sortedDates[i]);
      nextDate.setDate(nextDate.getDate() + 1);

      if (!sortedDates.some((d) => d.toISOString() === nextDate.toISOString())) {
        dateRanges.push([...tempRange]);
        tempRange = [];
      }
    }

    return dateRanges;
  }

  async deleteBlockDates(deletePropertyBlockDateDto: DeletePropertyBlockDateDto, sendUpdateToChannelManager: boolean = true) {
    const { dates, propertyId } = deletePropertyBlockDateDto;
    const operationTimestamp = new Date().toISOString();

    console.log(`[${operationTimestamp}] [DELETE_BLOCK_DATE] operation=delete, propertyId=${propertyId}, dateCount=${dates?.length}`);

    // Validate input dates
    if (dates?.length === 0) {
      console.error(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE_ERROR] operation=delete, propertyId=${propertyId}, status=FAILED, error=No dates provided`);
      throw new BadRequestException('No dates provided for deletion');
    }

    // Implement transaction retry mechanism
    const MAX_RETRIES = 3;
    let retryCount = 0;

    while (retryCount < MAX_RETRIES) {
      const session = await this.propertyBlockDateModel.startSession();

      try {
        // Fetch cluster information
        const [clusterMappings, propertyCluster] = await Promise.all([
          this.propertyClusterMappingService.getClusterMappingForDeleteDate(propertyId),
          this.propertyClusterService.getClusterByHHPropertyId(propertyId.toString())
        ]);

        const parentPropertyId = propertyCluster?.[0]?.propertyIds.find(el => el?.isParent)?.hhPropertyId;

        console.log(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE] operation=delete, propertyId=${propertyId}, hasCluster=${!!clusterMappings}, parentPropertyId=${parentPropertyId || 'N/A'}, retryAttempt=${retryCount + 1}`);

        await session.startTransaction();

        let result;
        if (!clusterMappings) {
          // Simple case: No cluster mapping - delete from current property only
          console.log(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE] operation=delete, propertyId=${propertyId}, propertyType=standalone, flow=single`);
          result = await this.handleStandalonePropertyDeletion(dates, propertyId, session, sendUpdateToChannelManager);
        } else {
          const clusterMappingsWithIds = await this.propertyClusterMappingService.getClusterAndMapping(propertyId);
          const isParentProperty = propertyId.toString() === parentPropertyId?.toString();

          // Check if clusterMappingsWithIds is an object with affectProperty
          const hasAffectedProperties = typeof clusterMappingsWithIds === 'object' &&
            Array.isArray(clusterMappingsWithIds?.affectProperty) &&
            clusterMappingsWithIds.affectProperty.length > 0;

          if (!hasAffectedProperties) {
            if (isParentProperty) {
              // Parent is trigger - get children from cluster and process them
              console.log(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE] operation=delete, propertyId=${propertyId}, propertyType=parent, flow=parentTrigger`);

              // Fetch child properties from cluster definition
              const cluster = await this.propertyClusterService.getClusterOfTriggerProperty(propertyId);
              const childPropertyIds = cluster?.propertyIds
                ?.filter((p: any) => p.isParent !== true && p.hhPropertyId)
                .map((p: any) => new Types.ObjectId(p.hhPropertyId.toString())) || [];

              console.log(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE] operation=delete, parentPropertyId=${propertyId}, childrenCount=${childPropertyIds.length}`);

              // Process all properties (parent + children) in parallel without committing
              const allPropertyIds = [propertyId, ...childPropertyIds];
              const { validDateObjs, validDates } = this.processAndValidateDates(dates);

              await Promise.all(allPropertyIds.map(async (propId) => {
                try {
                  // Get existing blocks
                  const existingBlocks = await this.propertyBlockDateRepository.getBlockDateList(propId);
                  const sortedDates = validDateObjs.sort((a, b) => a.getTime() - b.getTime());
                  const dateRanges = this.generateContiguousDateRanges(sortedDates);

                  // Compute updates
                  const pullBlockIds: Types.ObjectId[] = [];
                  const pushBlocks: PartialBlockDocument[] = [];

                  for (const range of dateRanges) {
                    if (range?.length === 0) continue;
                    const start = range[0];
                    const end = range[range?.length - 1];
                    const delStart = start.getTime();
                    const delEnd = end.getTime() + 24 * 60 * 60 * 1000;

                    const updates = this.computeBlockUpdates(existingBlocks, delStart, delEnd);
                    pullBlockIds.push(...updates.pullBlockIds);
                    pushBlocks.push(...updates.pushBlocks);
                  }

                  const uniquePullIds = [...new Set(pullBlockIds.map(id => id.toString()))].map(id => new Types.ObjectId(id));

                  // Apply changes
                  if (uniquePullIds?.length > 0 || pushBlocks?.length > 0) {
                    await this.propertyBlockDateRepository.updatePropertyBlockDate(propId, pushBlocks, uniquePullIds, session);
                  }

                  // Unblock property
                  await this.propertyService.unblockPropertyBlockDates(propId, validDates, session);

                  // Send to channel manager (non-blocking) - only if enabled
                  if (sendUpdateToChannelManager) {
                    const expandedDates = validDateObjs?.length === 2 && validDateObjs[0].getTime() !== validDateObjs[1].getTime()
                      ? this.generateDatesArray(validDateObjs[0], validDateObjs[1]).map(dateStr => new Date(dateStr))
                      : validDateObjs;
                    this.sendToChannelManager(expandedDates, propId.toString()).catch(err =>
                      console.error(`[DELETE_BLOCK_DATE] Channel manager update failed for ${propId}: ${err.message}`)
                    );
                  }

                  console.log(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE] operation=delete, propertyId=${propId}, status=SUCCESS`);
                } catch (childErr) {
                  console.error(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE_ERROR] operation=delete, propertyId=${propId}, error=${childErr.message}`);
                  throw childErr;
                }
              }));

              result = { message: 'Block dates deleted successfully (parent + children)', propertyId, childrenCount: childPropertyIds.length };
            } else {
              // Child property with no affected mapping - delete from current property only
              console.log(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE] operation=delete, propertyId=${propertyId}, propertyType=child, flow=clusterNoAffected`);
              result = await this.handleClusterWithoutAffectedProperties(dates, propertyId, session, sendUpdateToChannelManager);
            }
          } else {
            // Complex case: Cluster with affected properties
            result = await this.handleClusterWithAffectedProperties(
              dates,
              propertyId,
              clusterMappings,
              clusterMappingsWithIds,
              parentPropertyId?.toString(),
              session,
              propertyCluster?.[0]?.propertyIds?.map(({ hhPropertyId, isParent }) => ({ hhPropertyId: hhPropertyId.toString(), isParent })),
              sendUpdateToChannelManager
            );
          }
        }

        await session.commitTransaction();

        console.log(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE] operation=delete, propertyId=${propertyId}, status=SUCCESS, retryAttempt=${retryCount + 1}`);
        return result;

      } catch (err) {
        await session.abortTransaction();

        // Check if this is a retryable error
        const isRetryableError = this.isRetryableTransactionError(err);

        console.error(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE_ERROR] operation=delete, propertyId=${propertyId}, retryAttempt=${retryCount + 1}, isRetryable=${isRetryableError}, error=${err.message}`);

        if (isRetryableError && retryCount < MAX_RETRIES - 1) {
          retryCount++;
          const delayMs = Math.pow(2, retryCount) * 100;
          console.log(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE] operation=delete, propertyId=${propertyId}, action=retrying, nextAttempt=${retryCount + 1}, delayMs=${delayMs}`);
          // Wait before retrying with exponential backoff
          await this.delay(delayMs);
          continue;
        }
        // If not retryable or max retries reached, throw the error
        console.error(`[${new Date().toISOString()}] [DELETE_BLOCK_DATE_ERROR] operation=delete, propertyId=${propertyId}, status=FAILED, maxRetriesReached=${retryCount >= MAX_RETRIES - 1}, error=${err.message}`);
        throw new BadRequestException(err.message || 'Failed to delete block dates');

      } finally {
        await session.endSession();
      }
    }
  }

  private isRetryableTransactionError(error: any): boolean {
    const retryableErrors = [
      'WriteConflict',
      'Write conflict during plan execution',
      'yielding is disabled',
      'Transaction with',
      'has been aborted',
      'TransientTransactionError',
      'UnknownTransactionCommitResult',
      'Please retry your operation or multi-document transaction'
    ];

    const errorMessage = error.message || error.toString();
    return retryableErrors.some(retryableError => errorMessage.includes(retryableError));
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private async handleStandalonePropertyDeletion(
    dates: Date[],
    propertyId: Types.ObjectId,
    session: any,
    sendUpdateToChannelManager: boolean = true
  ) {
    const { validDateObjs, validDates } = this.processAndValidateDates(dates);

    if (validDateObjs?.length === 0) {
      throw new BadRequestException('No valid dates provided for deletion');
    }

    // Get existing block dates
    const existingBlocks = await this.propertyBlockDateRepository.getBlockDateList(propertyId);

    // Group dates into contiguous ranges
    const sortedDates = validDateObjs.sort((a, b) => a.getTime() - b.getTime());
    const dateRanges = this.generateContiguousDateRanges(sortedDates);

    // Collect changes
    const pullBlockIds: Types.ObjectId[] = [];
    const pushBlocks: PartialBlockDocument[] = [];

    // For each contiguous range, compute block updates
    const start = dateRanges[0][0];
    const end = new Date(dateRanges[dateRanges?.length - 1][dateRanges[dateRanges?.length - 1]?.length - 1]);
    const delStart = start.getTime();
    const delEnd = new Date(end.getTime() + 24 * 60 * 60 * 1000).getTime(); // end of last day

    const updates = this.computeBlockUpdates(existingBlocks, delStart, delEnd);
    pullBlockIds.push(...updates.pullBlockIds);
    pushBlocks.push(...updates.pushBlocks);

    // Remove duplicates
    const uniquePullIds = [...new Set(pullBlockIds.map(id => id.toString()))].map(id => new Types.ObjectId(id));

    // Apply changes
    if (uniquePullIds?.length > 0 || pushBlocks?.length > 0) {
      await this.propertyBlockDateRepository.updatePropertyBlockDate(propertyId, pushBlocks, uniquePullIds, session);
    }

    // Unblock property
    await this.propertyService.unblockPropertyBlockDates(propertyId, validDates, session);
    console.log('dates to unblock:', validDates, this.generateDatesArray(start, end));
    // Send to channel manager - only if enabled
    if (sendUpdateToChannelManager) {
      await this.sendToChannelManager(this.generateDatesArray(start, end)?.map(date => new Date(date)), propertyId.toString());
    }

    await session.commitTransaction();
    return { message: 'Block dates deleted successfully (standalone)', propertyId };
  }

  private async handleClusterWithoutAffectedProperties(
    dates: Date[],
    propertyId: Types.ObjectId,
    session: any,
    sendUpdateToChannelManager: boolean = true
  ) {
    const { validDateObjs, validDates } = this.processAndValidateDates(dates);
    if (validDateObjs?.length === 0) {
      throw new BadRequestException('No valid dates provided for deletion');
    }

    // Get existing block dates
    const existingBlocks = await this.propertyBlockDateRepository.getBlockDateList(propertyId);

    // Group dates into contiguous ranges
    const sortedDates = validDateObjs.sort((a, b) => a.getTime() - b.getTime());
    const dateRanges = this.generateContiguousDateRanges(sortedDates);

    // Collect changes
    const pullBlockIds: Types.ObjectId[] = [];
    const pushBlocks: PartialBlockDocument[] = [];

    // For each contiguous range, compute block updates
    for (const range of dateRanges) {
      if (range?.length === 0) continue;
      const start = range[0];
      const end = range[range?.length - 1];
      const delStart = start.getTime();
      const delEnd = end.getTime() + 24 * 60 * 60 * 1000; // end of last day

      const updates = this.computeBlockUpdates(existingBlocks, delStart, delEnd);
      pullBlockIds.push(...updates.pullBlockIds);
      pushBlocks.push(...updates.pushBlocks);
    }

    // Remove duplicates
    const uniquePullIds = [...new Set(pullBlockIds.map(id => id.toString()))].map(id => new Types.ObjectId(id));

    // Apply changes
    if (uniquePullIds?.length > 0 || pushBlocks?.length > 0) {
      await this.propertyBlockDateRepository.updatePropertyBlockDate(propertyId, pushBlocks, uniquePullIds, session);
    }

    // Unblock property
    await this.propertyService.unblockPropertyBlockDates(propertyId, validDates, session);

    // Expand dates for channel manager - ensure all individual dates are sent
    const expandedDates = validDateObjs?.length === 2 &&
      validDateObjs[0].getTime() !== validDateObjs[1].getTime()
      ? this.generateDatesArray(validDateObjs[0], validDateObjs[1]).map(dateStr => new Date(dateStr))
      : validDateObjs;

    // Send to channel manager - only if enabled
    if (sendUpdateToChannelManager) {
      await this.sendToChannelManager(expandedDates, propertyId.toString());
    }

    await session.commitTransaction();
    return { message: 'Block dates deleted successfully (no cluster)', propertyId };
  }

  private async handleClusterWithAffectedProperties(
    dates: Date[],
    propertyId: Types.ObjectId,
    clusterMappings: Types.ObjectId[],
    clusterMappingsWithIds: any,
    parentPropertyId: string,
    session: any,
    propertyIdsInCluster: Array<{ hhPropertyId: string; isParent: boolean }>,
    sendUpdateToChannelManager: boolean = true
  ) {
    console.log(`[${new Date().toISOString()}] [ HANDLE_CLUSTER_DELETION ] propertyIdsInCluster=${propertyIdsInCluster.map(el => el.hhPropertyId)}`);
    const triggerPropertyId = clusterMappingsWithIds.triggerProperty?.hhPropertyId?.toString();
    if (!triggerPropertyId) {
      throw new BadRequestException('Trigger property not found in cluster');
    }

    // Get property details and process dates
    const propertyDetail = await this.propertyService.getPropertyDetail(new ObjectId(triggerPropertyId));
    const checkInTime = convertTo24Hour(propertyDetail?.checkIn?.toString() || '00:00');

    const requestedDateObjs = this.processClusterDates(dates, checkInTime);
    if (requestedDateObjs?.length === 0) {
      throw new BadRequestException('No valid dates provided for deletion');
    }

    // Expand date range to individual dates if only start and end dates are provided
    // This ensures all dates between start and end are processed for channel manager
    let expandedDateObjs = requestedDateObjs;
    if (requestedDateObjs.length === 2) {
      const startDate = new Date(requestedDateObjs[0]);
      const endDate = new Date(requestedDateObjs[1]);

      // Check if these are actually a range (different dates)
      if (startDate.getTime() !== endDate.getTime()) {
        expandedDateObjs = this.generateDatesArray(startDate, endDate).map(dateStr => new Date(dateStr));
        console.log(`[${new Date().toISOString()}] [HANDLE_CLUSTER_DELETION] Expanded date range from ${requestedDateObjs.length} to ${expandedDateObjs.length} dates: ${expandedDateObjs.map(d => d.toISOString().split('T')[0]).join(', ')}`);
      }
    }

    const childPropertiesHaveBlockDateIds = clusterMappings?.map(el => new Types.ObjectId(el)).filter(el => el.toString() !== parentPropertyId.toString());

    let datesToUnblock;

    if (propertyId.toString() !== parentPropertyId) {
      const hasBlockDate = await this.propertyService.propertyHaveBlockDates(
        childPropertiesHaveBlockDateIds,
        expandedDateObjs
      );
      const filteredDates = !hasBlockDate ? expandedDateObjs : [];
      datesToUnblock = expandedDateObjs;
    } else {
      datesToUnblock = expandedDateObjs;
    }

    console.log(`[${new Date().toISOString()}] [ HANDLE_CLUSTER_DELETION ] datesToUnblock=${datesToUnblock.map(d => d.toISOString())}`);

    // Process block date deletions for all properties
    const datesToBeUpdatedOfParent = await this.processClusterDeletions(
      clusterMappingsWithIds,
      expandedDateObjs,
      parentPropertyId,
      datesToUnblock,
      session,
      propertyIdsInCluster?.filter(el => !el.isParent).map(el => new Types.ObjectId(el.hhPropertyId))?.filter((id) => id != propertyId) || []
    );

    console.log('Dates to unblock:', datesToBeUpdatedOfParent);

    // Generate and send formatted date ranges - only if enabled
    if (sendUpdateToChannelManager) {
      await this.generateAndSendClusterDateRanges(
        dates,
        clusterMappingsWithIds,
        parentPropertyId,
        datesToUnblock,
        datesToBeUpdatedOfParent
      );
    }

    await session.commitTransaction();
    return { message: 'Block dates deleted successfully', propertyId };
  }
  private normalizeToUTCMidnight(date: Date): Date {
    const d = new Date(date.getTime());
    d.setUTCHours(0, 0, 0, 0);
    return d;
  }

  /**
   * Computes block updates by processing block dates and deletion ranges while preserving protected ranges.
   * 
   * @param blockDates - Array of existing block documents to process
   * @param delStart - Start timestamp (milliseconds) of the deletion range
   * @param delEnd - End timestamp (milliseconds) of the deletion range
   * @param removeRangeDates - Optional array of protected date ranges (from other children) that should not be deleted
   * @returns Object containing IDs to remove, blocks to add, and updated block array
   * 
   * @throws Will log warnings for invalid inputs but continues processing valid data
   * 
   * Logic Flow:
   * 1. Validates and converts removeRangeDates to protected timestamp ranges
   * 2. Filters blocks into overlapping and non-overlapping with deletion range
   * 3. For overlapping blocks:
   *    - Keeps segments before deletion range
   *    - Keeps segments after deletion range
   *    - Preserves any protected ranges within the deletion range
   *    - Merges adjacent/overlapping segments
   * 4. Returns remnant blocks with original metadata preserved
   */
  private computeBlockUpdates(
    blockDates: Array<BlockDocument>,
    delStart: number,
    delEnd: number,
    removeRangeDates?: Array<PartialBlockDocument> | null
  ): ComputeBlockUpdatesResult {
    // Validate and handle edge cases for removeRangeDates (protected ranges from other children)
    const protectedRanges: Array<{ startTime: number; endTime: number }> = [];
    if (removeRangeDates && Array.isArray(removeRangeDates)) {
      for (const range of removeRangeDates) {
        // Validate date objects
        if (!range.startDate || !range.endDate ||
          !(range.startDate instanceof Date) ||
          !(range.endDate instanceof Date) ||
          isNaN(range.startDate.getTime()) ||
          isNaN(range.endDate.getTime())) {
          continue;
        }
        const startTime = range.startDate.getTime();
        const endTime = range.endDate.getTime();
        if (startTime <= endTime) {
          protectedRanges.push({ startTime, endTime });
        }
      }
    }

    // Helper to get UTC timestamp from Date
    const parseDateTime = (date: Date): number => date.getTime();

    // Handle empty input
    if (!blockDates || blockDates?.length === 0) {
      return { pullBlockIds: [], pushBlocks: [], updatedBlockDates: [] };
    }

    // Validate deletion range inputs
    if (!Number.isFinite(delStart) || !Number.isFinite(delEnd) || delStart > delEnd) {
      return { pullBlockIds: [], pushBlocks: [], updatedBlockDates: [] };
    }

    // Parse all existing blocks to timestamps for overlap check
    const parsedBlocks = blockDates.map(block => ({
      ...block,
      startTime: parseDateTime(block.startDate),
      endTime: parseDateTime(block.endDate)
    })).filter(block => {
      // Skip invalid blocks
      if (block.startTime >= block.endTime) {
        return false;
      }
      return true;
    });

    // Filter blocks that overlap with the unblock range
    // Overlap condition: block intersects unblock range at all
    const overlappingBlocks = parsedBlocks.filter(block =>
      block.startTime <= delEnd && block.endTime >= delStart
    );

    // Non-overlapping blocks: retain as-is for updated array
    const nonOverlappingBlocks = parsedBlocks.filter(block =>
      !overlappingBlocks.some(overlap => overlap._id === block._id)
    );

    const pullBlockIds: Types.ObjectId[] = [];
    const pushBlocks: PartialBlockDocument[] = [];
    const newRemnants: Array<PartialBlockDocument> = [];

    // For each overlapping block, compute remnants after subtracting the unblock range
    // BUT preserve any protected ranges (other children's blocks)
    for (const block of overlappingBlocks) {
      const blockStart = block.startTime;
      const blockEnd = block.endTime;
      const blockType = block.blockType || BlockType.BLOCK;

      // Mark this block for removal
      pullBlockIds.push(block._id);

      // Segments to keep after unblocking (using timestamps)
      const segmentsToKeep: Array<Segment> = [];

      // 1. Keep segment before unblock range (if exists)
      if (blockStart < delStart) {
        segmentsToKeep.push({ start: blockStart, end: delStart });
      }

      // 2. Keep segment after unblock range (if exists)
      if (blockEnd > delEnd) {
        segmentsToKeep.push({ start: delEnd, end: blockEnd });
      }

      // 3. Keep any protected ranges that fall within the unblock range
      // Find protected ranges that overlap with the unblock range within this block
      for (const item of protectedRanges) {
        const protectedStart = Math.max(item.startTime, delStart, blockStart);
        const protectedEnd = Math.min(item.endTime, delEnd, blockEnd);

        // If there's a valid overlap between protected range and unblock range within block
        if (protectedStart < protectedEnd) {
          segmentsToKeep.push({ start: protectedStart, end: protectedEnd });
        }
      }

      // Sort segments by start time
      segmentsToKeep.sort((a, b) => a.start - b.start);

      // Merge overlapping/adjacent segments
      const mergedSegments: Array<Segment> = [];
      for (const segment of segmentsToKeep) {
        if (mergedSegments?.length === 0) {
          mergedSegments.push({ start: segment.start, end: segment.end });
        } else {
          const last = mergedSegments[mergedSegments?.length - 1];
          // If segments overlap or are adjacent, merge them
          if (segment.start <= last.end) {
            last.end = Math.max(last.end, segment.end);
          } else {
            mergedSegments.push({ start: segment.start, end: segment.end });
          }
        }
      }

      // Create blocks for each merged segment with all relevant fields
      for (const segment of mergedSegments) {
        const startDate = this.normalizeToUTCMidnight(new Date(segment.start));
        const endDate = this.normalizeToUTCMidnight(new Date(segment.end));

        if (startDate.getTime() < endDate.getTime()) {
          const remnant: PartialBlockDocument = {
            startDate,
            endDate,
            blockType,
            // Preserve original block fields where applicable
            status: block.status,
            deleted: block.deleted,
            deletedAt: block.deletedAt,
            reason: block.reason,
            propertyId: new Types.ObjectId(block.propertyId),
            ...(block.bookingId ? { bookingId: new Types.ObjectId(block.bookingId) } : {}),
            blockId: block.blockId || this.generateRandomString(5),
            // Note: _id will be assigned by MongoDB, not included here
          };
          pushBlocks.push(remnant);
          newRemnants.push(remnant);
        }
      }
    }

    // Build full updated array
    const nonOverlappingWithDates = nonOverlappingBlocks.map(block => ({
      _id: block._id,
      startDate: this.normalizeToUTCMidnight(new Date(block.startTime)),
      endDate: this.normalizeToUTCMidnight(new Date(block.endTime)),
      blockType: block.blockType || BlockType.BLOCK,
      status: block.status,
      deleted: block.deleted,
      deletedAt: block.deletedAt,
      reason: block.reason,
      propertyId: block.propertyId,
      blockId: block.blockId,
      createdAt: block.createdAt,
      updatedAt: block.updatedAt
    }));


    let updatedBlockDates = [...nonOverlappingWithDates, ...newRemnants];

    // Sort by startDate for consistent order
    updatedBlockDates.sort((a, b) => {
      const aTime = a.startDate instanceof Date ? a.startDate.getTime() : 0;
      const bTime = b.startDate instanceof Date ? b.startDate.getTime() : 0;
      return aTime - bTime;
    });
    return { pullBlockIds, pushBlocks, updatedBlockDates };
  }


  private processAndValidateDates(dates: (Date | string)[]) {
    if (!dates || dates?.length === 0) {
      throw new BadRequestException('No dates provided for deletion in processAndValidateDates');
    }
    console.log('dates::', dates);
    const validDates = dates
      .filter(date => {
        if (!date) return false;
        const d = typeof date === 'string' ? new Date(date) : date;
        return !isNaN(d.getTime());
      })
      .map(date => typeof date === 'string' ? new Date(date) : date);

    return { validDates, validDateObjs: validDates };
  }



  private processClusterDates(dates: Date[], checkInTime: string) {
    return dates
      .filter(date => {
        if (!date) return false;
        const d = typeof date === 'string' ? new Date(date) : date;
        return !isNaN(d.getTime());
      })
      .map(date => typeof date === 'string' ? new Date(date) : date);
  }

  private async processClusterDeletions(
    clusterMappingsWithIds: any,
    requestedDateObjs: Date[],
    parentPropertyId: string,
    datesToUnblock: Date[],
    session: any,
    otherChildPropertyIds: Types.ObjectId[]
  ) {
    const operationTimestamp = new Date().toISOString();
    let datesToBeUpdatedOfParent: Date[] = [];
    const triggerPropertyId = clusterMappingsWithIds.triggerProperty?.hhPropertyId;
    const affectedProperties = clusterMappingsWithIds.affectProperty
      .filter(el => el?.hhPropertyId.toString() !== parentPropertyId?.toString());

    console.log(`[${operationTimestamp}] [CLUSTER_DELETION] triggerPropertyId=${triggerPropertyId}, parentPropertyId=${parentPropertyId}, affectedCount=${affectedProperties.length}, datesToUnblockCount=${datesToUnblock.length}`);

    console.log(`[${operationTimestamp}] [CLUSTER_DELETION] datesToUnblock=${datesToUnblock.map(d => d.toISOString())}`);

    // Step 1: Handle trigger property
    await this.propertyService.unblockPropertyBlockDates(
      new Types.ObjectId(triggerPropertyId),
      requestedDateObjs,
      session
    );
    // Delete block dates for trigger property from blockDate Collection
    await this.propertyBlockDateRepository.deleteBlockDates(
      requestedDateObjs,
      new Types.ObjectId(triggerPropertyId),
      session
    );

    console.log(`[${new Date().toISOString()}] [CLUSTER_DELETION] phase=triggerPropertyDeleted, triggerPropertyId=${triggerPropertyId}, status=SUCCESS`);

    const parentProperty = await this.propertyService.getPropertyDetail(new Types.ObjectId(parentPropertyId));

    // Step 2: Process affected properties sequentially to avoid write conflicts
    const affectedPropertyIds = affectedProperties.map(prop => new ObjectId(prop.hhPropertyId.toString()));

    // Process properties one by one instead of in parallel to prevent MongoDB write conflicts
    if (affectedPropertyIds?.length > 0) {
      console.log(`[${new Date().toISOString()}] [CLUSTER_DELETION] phase=processingAffected, affectedPropertyCount=${affectedPropertyIds.length}`);

      for (const propertyId of affectedPropertyIds) {
        try {
          await this.propertyBlockDateRepository.deleteBlockDates(requestedDateObjs, propertyId, session);
          await this.propertyService.unblockPropertyBlockDates(propertyId, requestedDateObjs, session);

          console.log(`[${new Date().toISOString()}] [CLUSTER_DELETION] phase=affectedPropertyDeleted, affectedPropertyId=${propertyId}, status=SUCCESS`);
        } catch (error) {
          console.error(`[${new Date().toISOString()}] [CLUSTER_DELETION_ERROR] phase=affectedPropertyDeletion, affectedPropertyId=${propertyId}, status=FAILED, error=${error.message}`);
          // Continue with next property even if one fails
        }
      }
    }

    // Check if all operations succeeded before proceeding with parent property logic
    // Note: In a transaction, if any operation failed above, the transaction will be aborted anyway
    if (datesToUnblock?.length === 0) {
      console.log(`[${new Date().toISOString()}] [CLUSTER_DELETION] phase=complete, status=NO_DATES_TO_UNBLOCK`);
      return;
    }
    datesToUnblock.sort((a, b) => a.getTime() - b.getTime());

    // Calculate start and end timestamps for the deletion range
    const startDateObj = new Date(datesToUnblock[0]);
    startDateObj.setUTCHours(0, 0, 0, 0);
    const startDate = startDateObj.getTime();

    // For end date, we need the start of the day AFTER the last date to unblock
    // This makes the range [startDate, endDate) exclusive of endDate
    // Example: unblocking [16, 17] should give range [16-00:00, 18-00:00)
    const endDateObj = new Date(datesToUnblock[datesToUnblock?.length - 1]);
    endDateObj.setUTCHours(0, 0, 0, 0);
    endDateObj.setDate(endDateObj.getDate() + 1); // Move to start of next day
    const endDate = endDateObj.getTime();

    console.log(`[${new Date().toISOString()}] [CLUSTER_DELETION] phase=processingParent, parentPropertyId=${parentPropertyId}, dateRange=${new Date(startDate).toISOString()}_to_${new Date(endDate).toISOString()}`);

    // Step 3: Handle parent property logic
    if (parentPropertyId === triggerPropertyId.toString()) {
      console.log(`[${new Date().toISOString()}] [CLUSTER_DELETION] phase=parentIsTrigger, parentPropertyId=${parentPropertyId}, action=deletingDirectly`);
      await this.propertyBlockDateRepository.deleteBlockDates(
        datesToUnblock,
        new Types.ObjectId(parentPropertyId),
        session
      );
    } else if (datesToUnblock?.length > 0 && parentPropertyId) {
      const childPropertyHaveblockDate = await this.propertyService.propertyHaveBlockDates2(
        affectedPropertyIds,
        datesToUnblock
      );

      // find if any other child properties have block dates in the ranges
      const parentPropertyBlockDates = await this.propertyBlockDateRepository.findPropertyBlockDates(new Types.ObjectId(parentPropertyId));

      const childPropertiesBlockedDatesInRange = await this.propertyBlockDateRepository.findChildPropertiesBlockedDatesInRange(otherChildPropertyIds, new Date(startDate), new Date(endDate));

      const { blocksToCreate: pushBlocks, blockIdsToRemove: pullBlockIds, datesRemovedFromParent } = this.processParentBlocksExcludingChildRanges(
        parentPropertyBlockDates as unknown as BlockDocument[],
        childPropertiesBlockedDatesInRange as unknown as PartialBlockDocument[],
        startDate,
        endDate
      );
      console.group('[processClusterDeletions] parent deletion');
      console.log('Counts:', { create: pushBlocks?.length, remove: pullBlockIds?.length });
      console.log('Removed dates:', datesRemovedFromParent);
      console.log('pull Blocks:', pullBlockIds);
      console.log('Push blocks:', pushBlocks);
      console.groupEnd();

      await this.propertyBlockDateRepository.updatePropertyBlockDate(
        new Types.ObjectId(parentPropertyId),
        pushBlocks,
        pullBlockIds,
        session
      );

      if (!childPropertyHaveblockDate?.hasOverlap) {

        const { pushBlocks, pullBlockIds } = this.computeBlockUpdates(
          parentProperty?.blockDates as unknown as BlockDocument[],
          startDate,
          endDate,
          null
        );

        if (pushBlocks?.length > 0 || pullBlockIds?.length > 0) {
          await this.propertyService.updateParentPropertyBlockDates(
            pushBlocks,
            new Types.ObjectId(parentPropertyId),
            pullBlockIds,
            session
          );
        }
        datesToBeUpdatedOfParent = datesToBeUpdatedOfParent.concat(datesRemovedFromParent);
      } else {
        // parent property needs to be updated excluding other children's block dates in the blockDate collection
        const childPropertiesBlockedDatesInRange = await this.propertyBlockDateRepository.findChildPropertiesBlockedDatesInRange(otherChildPropertyIds, new Date(startDate), new Date(endDate));

        const { blocksToCreate, blockIdsToRemove, datesRemovedFromParent } = this.processParentBlocksExcludingChildRanges(
          parentProperty?.blockDates as unknown as BlockDocument[],
          childPropertiesBlockedDatesInRange as unknown as PartialBlockDocument[],
          startDate,
          endDate
        );

        await this.propertyBlockDateRepository.updatePropertyBlockDate(
          new Types.ObjectId(parentPropertyId),
          blocksToCreate,
          blockIdsToRemove,
          session
        );

        // update parent blocks excluding other children's block dates in property collection
        const otherChildPropertiesBlockedDates = childPropertyHaveblockDate?.allBlockedDates || [];

        // new method to find parent blocks excluding children
        const parentBlockDates = parentProperty?.blockDates || [];
        const computeResult = this.computeParentBlocksExcludingChildren(
          parentBlockDates as unknown as BlockDocument[],
          otherChildPropertiesBlockedDates,
          startDate,
          endDate
        );
        const { pullBlockIds, pushBlocks } = computeResult;

        await this.propertyService.updateParentPropertyBlockDates(
          pushBlocks,
          new Types.ObjectId(parentPropertyId),
          pullBlockIds,
          session
        );
        datesToBeUpdatedOfParent = datesToBeUpdatedOfParent.concat(datesRemovedFromParent);
      }
    }
    return datesToBeUpdatedOfParent;
  }


  private processParentBlocksExcludingChildRanges(
    parentBlockDates: BlockDocument[],
    childPropertiesBlockedDates: PartialBlockDocument[],
    delStart: number,
    delEnd: number
  ): BlockDateOperationResult {
    const mergedChildRanges = this.buildAndMergeChildBlockRanges(childPropertiesBlockedDates);

    const overlappingParentBlocks = parentBlockDates.filter(
      (block) =>
        block.startDate &&
        block.endDate &&
        this.doRangesOverlap(block.startDate.getTime(), block.endDate.getTime(), delStart, delEnd)
    );

    const blocksToCreate: Partial<BlockDocument>[] = [];
    const blockIdsToRemove: Types.ObjectId[] = [];
    const removedDatesSet = new Set<number>();

    for (const parentBlock of overlappingParentBlocks) {
      const blockStart = parentBlock.startDate.getTime();
      const blockEnd = parentBlock.endDate.getTime();

      // Important: Ensure we have a valid _id before adding to removal list
      if (parentBlock._id) {
        blockIdsToRemove.push(parentBlock._id);
      } else {
        console.warn('Parent block missing _id, cannot mark for removal:', parentBlock);
      }

      // Process the entire parent block range, not just the intersection
      // This ensures we preserve segments before and after the deletion range
      const newBlockSegments = this.createParentBlocksExcludingChildRanges(
        parentBlock,
        blockStart,
        blockEnd,
        mergedChildRanges,
        removedDatesSet,
        delStart,
        delEnd
      );

      blocksToCreate.push(...newBlockSegments);
    }
    const buildDates = (start, end) => {
      const dates: Date[] = [];
      for (let timestamp = start; timestamp < end; timestamp += 24 * 60 * 60 * 1000) {
        dates.push(new Date(timestamp));
      }
      return dates;
    }
    const datesRemovedFromParent = childPropertiesBlockedDates?.length > 0 ? Array.from(removedDatesSet)
      .sort((a, b) => a - b)
      .map((timestamp) => new Date(timestamp)) : buildDates(delStart, delEnd);

    return {
      blocksToCreate,
      blockIdsToRemove,
      datesRemovedFromParent,
    };
  }

  buildAndMergeChildBlockRanges(
    childBlocks: PartialBlockDocument[]
  ): Array<{ start: number; end: number }> {
    if (!childBlocks || !Array.isArray(childBlocks)) return [];

    const childRanges: Array<{ start: number; end: number }> = [];

    for (const childBlock of childBlocks) {
      if (childBlock.startDate && childBlock.endDate) {
        childRanges.push({
          start: childBlock.startDate.getTime(),
          end: childBlock.endDate.getTime(),
        });
      }
    }

    return this.mergeConsecutiveRanges(childRanges);
  }

  mergeConsecutiveRanges(
    ranges: Array<{ start: number; end: number }>
  ): Array<{ start: number; end: number }> {
    if (ranges?.length === 0) return [];

    ranges?.sort((a, b) => a.start - b.start);

    const mergedRanges: Array<{ start: number; end: number }> = [{ ...ranges[0] }];

    for (let i = 1; i < ranges?.length; i++) {
      const currentRange = ranges[i];
      const lastMergedRange = mergedRanges[mergedRanges?.length - 1];

      if (currentRange.start <= lastMergedRange.end) {
        lastMergedRange.end = Math.max(lastMergedRange.end, currentRange.end);
      } else {
        mergedRanges.push({ ...currentRange });
      }
    }

    return mergedRanges;
  }

  createParentBlocksExcludingChildRanges(
    parentBlock: BlockDocument,
    rangeStart: number,
    rangeEnd: number,
    childRanges: Array<{ start: number; end: number }>,
    removedDatesSet: Set<number>,
    delStart: number,
    delEnd: number
  ): Partial<BlockDocument>[] {
    const ONE_DAY_MS = 86400000;
    const newBlockSegments: Partial<BlockDocument>[] = [];
    let currentSegmentStart: number | null = null;

    for (let dayTimestamp = rangeStart; dayTimestamp < rangeEnd; dayTimestamp += ONE_DAY_MS) {
      // Check if this day is within the deletion range
      const isInDeletionRange = dayTimestamp >= delStart && dayTimestamp < delEnd;

      // Check if this day is blocked by a child property (protected)
      const isBlockedByChild = this.isTimestampInChildRanges(dayTimestamp, childRanges);

      // Decision logic:
      // - Keep the day if it's OUTSIDE the deletion range (preserve segments before/after)
      // - Keep the day if it's INSIDE deletion range AND blocked by child (protected - cannot unblock)
      // - Remove the day if it's INSIDE deletion range AND NOT blocked by child (can safely unblock)
      const shouldKeepDay = !isInDeletionRange || isBlockedByChild;

      if (shouldKeepDay) {
        // Start a new segment or continue the current one
        if (currentSegmentStart === null) currentSegmentStart = dayTimestamp;
      } else {
        // This day should be removed (it's in deletion range and not blocked by child)
        // Only add to removedDatesSet if it's actually being removed (not protected by child)
        removedDatesSet.add(dayTimestamp);

        // If we had a segment going, close it
        if (currentSegmentStart !== null) {
          newBlockSegments.push(
            this.cloneBlockWithNewDateRange(parentBlock, currentSegmentStart, dayTimestamp)
          );
          currentSegmentStart = null;
        }
      }
    }

    // Close any remaining segment
    if (currentSegmentStart !== null) {
      newBlockSegments.push(
        this.cloneBlockWithNewDateRange(parentBlock, currentSegmentStart, rangeEnd)
      );
    }
    return newBlockSegments;
  }

  isTimestampInChildRanges(
    timestamp: number,
    childRanges: Array<{ start: number; end: number }>
  ): boolean {
    if (childRanges?.length === 0) return false;

    let left = 0;
    let right = childRanges?.length - 1;

    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      const range = childRanges[mid];

      if (timestamp >= range.start && timestamp < range.end) {
        return true;
      }

      if (timestamp < range.start) right = mid - 1;
      else left = mid + 1;
    }

    return false;
  }

  doRangesOverlap(start1: number, end1: number, start2: number, end2: number): boolean {
    return start1 < end2 && start2 < end1;
  }

  cloneBlockWithNewDateRange(
    sourceBlock: BlockDocument,
    startTimestamp: number,
    endTimestamp: number
  ): Partial<BlockDocument> {
    return {
      blockId: sourceBlock?.blockId || this.generateRandomString(5),
      blockType: sourceBlock.blockType,
      reason: sourceBlock.reason,
      propertyId: sourceBlock.propertyId,
      startDate: new Date(startTimestamp),
      endDate: new Date(endTimestamp),
      status: sourceBlock.status ?? true,
      deleted: false,
      deletedAt: null,
    };
  }



  private computeParentBlocksExcludingChildren(
    parentBlockDates: BlockDocument[],
    childPropertiesBlockedDates: PartialBlockDocument[],
    delStart: number,
    delEnd: number
  ): { pullBlockIds: Types.ObjectId[]; pushBlocks: PartialBlockDocument[] } {
    // Validate inputs
    if (!parentBlockDates || parentBlockDates?.length === 0) {
      return { pullBlockIds: [], pushBlocks: [] };
    }

    if (!Number.isFinite(delStart) || !Number.isFinite(delEnd) || delStart > delEnd) {
      return { pullBlockIds: [], pushBlocks: [] };
    }

    const pullBlockIds: Types.ObjectId[] = [];
    const pushBlocks: PartialBlockDocument[] = [];

    // Step 1: Filter parent property block dates that overlap with delStart and delEnd range
    const overlappingParentBlocks = parentBlockDates.filter(block => {
      if (!block.startDate || !block.endDate) {
        return false;
      }

      const blockStart = block.startDate.getTime();
      const blockEnd = block.endDate.getTime();

      // Check if block overlaps with deletion range
      return blockStart < delEnd && blockEnd > delStart;
    });

    // Step 2: Build a set of child property blocked ranges for fast lookup
    const childBlockedRanges: Array<{ start: number; end: number }> = [];
    if (childPropertiesBlockedDates && Array.isArray(childPropertiesBlockedDates)) {
      for (const childBlock of childPropertiesBlockedDates) {
        if (childBlock.startDate && childBlock.endDate) {
          const childStart = childBlock.startDate.getTime();
          const childEnd = childBlock.endDate.getTime();

          // Only include child blocks that fall within or overlap the deletion range
          if (childStart < delEnd && childEnd > delStart) {
            childBlockedRanges.push({
              start: Math.max(childStart, delStart),
              end: Math.min(childEnd, delEnd)
            });
          }
        }
      }
    }

    // Sort child blocked ranges by start time
    childBlockedRanges.sort((a, b) => a.start - b.start);
    // Step 3: Process each overlapping parent block
    for (const parentBlock of overlappingParentBlocks) {
      const blockStart = parentBlock.startDate.getTime();
      const blockEnd = parentBlock.endDate.getTime();

      // Mark this block for removal (will be replaced with new segments)
      if (parentBlock._id) {
        pullBlockIds.push(parentBlock._id);
      }

      // Compute the segments of this parent block that should be kept
      const segmentsToKeep: Array<{ start: number; end: number }> = [];

      // If no child properties have block dates, only keep segments outside deletion range
      if (childBlockedRanges?.length === 0) {
        // Only preserve parts outside the deletion range
        if (blockStart < delStart) {
          segmentsToKeep.push({ start: blockStart, end: delStart });
        }
        if (blockEnd > delEnd) {
          segmentsToKeep.push({ start: delEnd, end: blockEnd });
        }
      } else {
        // Child properties have block dates - keep only those parts
        // Calculate the part of the parent block within the deletion range
        const rangeStart = Math.max(blockStart, delStart);
        const rangeEnd = Math.min(blockEnd, delEnd);

        // Initial segment: the entire overlap with deletion range
        let currentSegments = [{ start: rangeStart, end: rangeEnd }];

        // Subtract child blocked ranges from current segments
        for (const childRange of childBlockedRanges) {
          const newSegments: Array<{ start: number; end: number }> = [];

          for (const segment of currentSegments) {
            // If child range doesn't overlap with this segment, keep segment as-is
            if (childRange.end <= segment.start || childRange.start >= segment.end) {
              newSegments.push(segment);
              continue;
            }

            // Split segment by removing child blocked range
            // Keep part before child range
            if (segment.start < childRange.start) {
              newSegments.push({ start: segment.start, end: childRange.start });
            }

            // Keep part after child range
            if (segment.end > childRange.end) {
              newSegments.push({ start: childRange.end, end: segment.end });
            }
          }

          currentSegments = newSegments;
        }

        // Add resulting segments to segmentsToKeep (ranges with child blocks removed)
        segmentsToKeep.push(...currentSegments);

        // Also preserve parts of parent block outside the deletion range
        if (blockStart < delStart) {
          segmentsToKeep.push({ start: blockStart, end: delStart });
        }
        if (blockEnd > delEnd) {
          segmentsToKeep.push({ start: delEnd, end: blockEnd });
        }
      }

      // Sort and merge overlapping/adjacent segments
      segmentsToKeep.sort((a, b) => a.start - b.start);

      const mergedSegments: Array<{ start: number; end: number }> = [];
      for (const segment of segmentsToKeep) {
        if (mergedSegments?.length === 0) {
          mergedSegments.push({ ...segment });
        } else {
          const last = mergedSegments[mergedSegments?.length - 1];
          // Merge if overlapping or adjacent (within 1ms)
          if (segment.start <= last.end) {
            last.end = Math.max(last.end, segment.end);
          } else {
            mergedSegments.push({ ...segment });
          }
        }
      }

      // Create new block documents for each merged segment
      for (const segment of mergedSegments) {
        if (segment.start >= segment.end) {
          continue; // Skip invalid segments
        }

        const newBlock: PartialBlockDocument = {
          startDate: new Date(segment.start),
          endDate: new Date(segment.end),
          blockType: parentBlock.blockType,
          reason: parentBlock.reason,
          ...(parentBlock.propertyId ? { propertyId: new Types.ObjectId(parentBlock.propertyId) } : { propertyId: null }),
          ...(parentBlock.bookingId ? { bookingId: new Types.ObjectId(parentBlock.bookingId) } : { bookingId: null }),
          blockId: parentBlock?.blockId || this.generateRandomString(5),
          status: parentBlock.status,
          deleted: parentBlock.deleted,
          deletedAt: parentBlock.deletedAt,
        };
        pushBlocks.push(newBlock);
      }
    }

    // Step 4: Remove duplicates from pushBlocks
    const uniquePushBlocks: PartialBlockDocument[] = [];
    const seenRanges = new Set<string>();

    for (const block of pushBlocks) {
      const rangeKey = `${block.startDate.getTime()}-${block.endDate.getTime()}-${block.propertyId}`;
      if (!seenRanges.has(rangeKey)) {
        seenRanges.add(rangeKey);
        uniquePushBlocks.push(block);
      }
    }
    return { pullBlockIds, pushBlocks: uniquePushBlocks };
  }

  private async generateAndSendClusterDateRanges(
    dates: Date[],
    clusterMappingsWithIds: any,
    parentPropertyId: string,
    datesToUnblock: Date[],
    datesToBeUpdatedOfParent: Date[]
  ) {
    const operationTimestamp = new Date().toISOString();
    const triggerPropertyId = clusterMappingsWithIds.triggerProperty?.hhPropertyId?.toString();

    const affectedProperties = clusterMappingsWithIds.affectProperty
      .filter(el => el?.hhPropertyId.toString() !== parentPropertyId?.toString());

    console.log(`[${operationTimestamp}] [CLUSTER_CHANNEX_PAYLOAD] triggerPropertyId=${triggerPropertyId}, parentPropertyId=${parentPropertyId}, affectedCount=${affectedProperties.length}, datesToUnblockCount=${datesToUnblock.length}, parentDatesCount=${datesToBeUpdatedOfParent?.length || 0}`);

    // Use datesToUnblock for child properties - these are the actual dates that were unblocked
    // datesToUnblock already contains the correct individual dates (e.g., [15, 16] not [15, 17))
    let childDatesToSend: (Date | string)[];
    if (datesToUnblock?.length > 0) {
      // Use the actual dates that were unblocked for child properties
      childDatesToSend = datesToUnblock;
      console.log(`[ChannelManager - Date Processing] Using datesToUnblock for child properties:`, datesToUnblock.map(d => d.toISOString().split('T')[0]));
    } else if (dates?.length > 0) {
      // Fallback to original dates if datesToUnblock is empty
      const startDate = new Date(dates[0]);
      const endDate = new Date(dates[1]);

      console.log(`[ChannelManager - Date Processing] Fallback - dates[0]:`, startDate.toISOString());
      console.log(`[ChannelManager - Date Processing] Fallback - dates[1]:`, endDate.toISOString());

      // If same date, just use that single date; otherwise generate range including both dates
      if (startDate.getTime() === endDate.getTime()) {
        childDatesToSend = [startDate.toISOString().split('T')[0]];
      } else {
        // Include both start and end dates (both are inclusive)
        childDatesToSend = this.generateDatesArray(startDate, endDate);
      }
    } else {
      childDatesToSend = dates;
    }

    // Deduplicate properties to avoid generating multiple payloads for the same property
    const propertiesToProcess: Array<{ propertyId: string; type: string }> = [];
    const seenPropertyIds = new Set<string>();

    // Add trigger property
    if (!seenPropertyIds.has(triggerPropertyId)) {
      propertiesToProcess.push({ propertyId: triggerPropertyId, type: 'trigger' });
      seenPropertyIds.add(triggerPropertyId);
    }

    // Add affected properties (excluding duplicates)
    for (const prop of affectedProperties) {
      const propId = prop.hhPropertyId.toString();
      if (!seenPropertyIds.has(propId)) {
        propertiesToProcess.push({ propertyId: propId, type: 'affected' });
        seenPropertyIds.add(propId);
      }
    }

    // Log child properties payload details
    const dateRangePromises = propertiesToProcess.map((prop, index) => {
      console.log(`[${new Date().toISOString()}] [CLUSTER_CHANNEX_PAYLOAD] phase=generatingPayload, propertyId=${prop.propertyId}, propertyType=${prop.type}, index=${index + 1}/${propertiesToProcess.length}`);
      return this.generateFormattedDateRanges(
        childDatesToSend.map(date => new Date(date).toISOString().split('T')[0]),
        prop.propertyId,
        1
      );
    });

    // Add parent property if needed
    let parentPayloadIndex = -1;
    if (datesToBeUpdatedOfParent?.length > 0 && parentPropertyId) {

      const changesOfParentSet = this.generateFormattedDateRanges(
        datesToBeUpdatedOfParent.map(date => new Date(date).toISOString().split('T')[0]),
        parentPropertyId.toString(),
        1
      );
      parentPayloadIndex = dateRangePromises.length;
      dateRangePromises.push(changesOfParentSet);
    }

    const formattedDateRanges = await Promise.all(dateRangePromises);

    // Log individual payloads for child and parent
    console.log(`\n[ChannelManager - Payload Breakdown]`);
    formattedDateRanges.forEach((range, index) => {
      if (index < propertiesToProcess.length) {
        const prop = propertiesToProcess[index];
        console.log(`[ChannelManager - Child Property ${index + 1}] PropertyId: ${prop.propertyId}`);
        console.log(`[ChannelManager - Child Property ${index + 1}] Payload entries: ${range?.values?.length || 0}`);
        console.log(`[ChannelManager - Child Property ${index + 1}] Payload:`, JSON.stringify(range?.values, null, 2));
      } else if (index === parentPayloadIndex) {
        console.log(`[ChannelManager - Parent Property] PropertyId: ${parentPropertyId}`);
        console.log(`[ChannelManager - Parent Property] Payload entries: ${range?.values?.length || 0}`);
        console.log(`[ChannelManager - Parent Property] Payload:`, JSON.stringify(range?.values, null, 2));
      }
    });

    const allFormattedDateRanges = formattedDateRanges.flatMap(range =>
      Array.isArray(range?.values) ? range.values : []
    );

    // Deduplicate payload entries based on property_id, room_type_id, and date combination
    const uniquePayloadMap = new Map<string, any>();
    allFormattedDateRanges.forEach(entry => {
      const key = `${entry.property_id}-${entry.room_type_id}-${entry.date}`;
      if (!uniquePayloadMap.has(key)) {
        uniquePayloadMap.set(key, entry);
      }
    });
    const deduplicatedPayload = Array.from(uniquePayloadMap.values());

    // Send to channel manager
    if (deduplicatedPayload?.length > 0) {
      try {
        await lastValueFrom(
          this.channelManagerXClient.send('hhAvailability', {
            values: deduplicatedPayload
          })
        );
      } catch (error) {
        console.error(`[${new Date().toISOString()}] [CLUSTER_CHANNEX_PAYLOAD_ERROR] phase=channexSend, status=FAILED, error=${error.message}`, error.stack);
      }
    } else {
      console.log(`[${new Date().toISOString()}] [CLUSTER_CHANNEX_PAYLOAD] phase=complete, status=NO_PAYLOAD_TO_SEND`);
    }
  }

  private async sendToChannelManager(dates: Date[], propertyId: string) {
    const operationTimestamp = new Date().toISOString();

    try {
      const formattedDateRanges = await this.generateFormattedDateRanges(
        dates.map(date => new Date(date).toISOString().split('T')[0]),
        propertyId,
        1
      );

      console.log(`[${operationTimestamp}] [STANDALONE_CHANNEX_PAYLOAD] propertyId=${propertyId}, datesCount=${dates.length}, payloadSize=${formattedDateRanges?.values?.length || 0}`);

      if (formattedDateRanges?.values?.length > 0) {
        const payload = { values: formattedDateRanges.values };
        console.log(`[${new Date().toISOString()}] [STANDALONE_CHANNEX_PAYLOAD] phase=sendingToChannex, propertyId=${propertyId}, payloadSize=${formattedDateRanges.values.length}`);

        const response = await lastValueFrom(
          this.channelManagerXClient.send('hhAvailability', payload)
        );

        console.log(`[${new Date().toISOString()}] [STANDALONE_CHANNEX_PAYLOAD] phase=channexResponse, propertyId=${propertyId}, status=SUCCESS, response=${JSON.stringify(response)}`);
      } else {
        console.log(`[${new Date().toISOString()}] [STANDALONE_CHANNEX_PAYLOAD] phase=complete, propertyId=${propertyId}, status=NO_PAYLOAD_TO_SEND`);
      }
    } catch (error) {
      console.error(`[${new Date().toISOString()}] [STANDALONE_CHANNEX_PAYLOAD_ERROR] propertyId=${propertyId}, status=FAILED, error=${error.message}`, error.stack);
    }
  }

  async deleteBlockDateForChannex(deletePropertyBlockDateDto: DeletePropertyBlockDateDto) {
    const { dates, propertyId } = deletePropertyBlockDateDto;

    const session = await this.propertyBlockDateModel.startSession();

    const dateRange = getSpecificDates(dates[0], dates[1], [
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
      'sunday',
    ]);

    try {
      let clusterMappings =
        await this.propertyClusterMappingService.getClusterMappingForDeleteDate(propertyId);

      const propertyCluster = await this.propertyClusterService.getClusterByHHPropertyId(
        propertyId.toString(),
      );

      const parentPropertyId = propertyCluster?.[0]?.propertyIds.find(
        (el) => el?.isParent === true,
      )?.hhPropertyId;

      const formattedDateRangesSet = new Set<string>();

      //If Not Cluster Mapping for this property
      if (!clusterMappings || clusterMappings?.length === 0) {
        const formattedDateRanges = await this.generateFormattedDateRanges(
          dates.map((date) => date.toString()),
          propertyId.toString(),
          1,
        );

        if (Array.isArray(formattedDateRanges?.values)) {
          formattedDateRanges?.values.forEach((item) =>
            formattedDateRangesSet.add(JSON.stringify(item)),
          );
        }

        await this.propertyBlockDateRepository.deleteCancelledBlockDate(
          dateRange.map((date) => new Date(date)),
          propertyId,
        );
      } else {
        const getBlockDateList =
          await this.propertyBlockDateRepository.getMultipleBlockDateList(clusterMappings);

        for (const childProperty of clusterMappings) {
          const propertyDetail: any = await this.propertyService.getPropertyDetail(
            new ObjectId(childProperty),
          );

          const checkInTime = convertTo24Hour(propertyDetail?.checkIn);

          const dateObjects = dateRange.map((date) => new Date(date + 'T' + checkInTime + 'Z'));

          const shouldUnblock = await shouldUnblock6BR(
            dateObjects,
            propertyId,
            clusterMappings,
            getBlockDateList,
          );

          const clusterMappingsWithIds =
            await this.propertyClusterMappingService.getClusterAndMapping(propertyId);

          if (
            typeof clusterMappingsWithIds === 'object' &&
            clusterMappingsWithIds?.affectProperty?.length > 0
          ) {
            const triggerProperty = clusterMappingsWithIds?.triggerProperty;

            const triggerFormattedDateRanges = await this.generateFormattedDateRanges(
              dateRange.map((date) => date.toString()),
              triggerProperty?.hhPropertyId.toString(),
              1,
            );

            if (Array.isArray(triggerFormattedDateRanges?.values)) {
              triggerFormattedDateRanges?.values?.forEach((item) =>
                formattedDateRangesSet.add(JSON.stringify(item)),
              );
            }

            await this.propertyBlockDateRepository.deleteCancelledBlockDate(
              dateObjects,
              new ObjectId(triggerProperty?.hhPropertyId),
            );

            const deletePromises = clusterMappingsWithIds?.affectProperty
              .filter((el) => el?.hhPropertyId.toString() !== parentPropertyId.toString())
              .map(async (propertyToDelete) => {
                const propertyObjectId = new ObjectId(propertyToDelete?.hhPropertyId.toString());

                const formattedDateRanges = await this.generateFormattedDateRanges(
                  dateRange.map((date) => date.toString()),
                  propertyObjectId.toString(),
                  1,
                );

                if (Array.isArray(formattedDateRanges?.values)) {
                  formattedDateRanges?.values?.forEach((item) =>
                    formattedDateRangesSet.add(JSON.stringify(item)),
                  );
                }

                return this.propertyBlockDateRepository.deleteBlockDates(
                  dateObjects,
                  propertyObjectId,
                  session,
                );
              });

            await Promise.all(deletePromises);

            var parentPropertyFormattedDateRanges;

            if (shouldUnblock?.length > 0) {
              parentPropertyFormattedDateRanges = await this.generateFormattedDateRanges(
                shouldUnblock?.map((date) => new Date(date).toISOString().split('T')[0]),
                parentPropertyId.toString(),
                1,
              );
            }

            if (Array.isArray(parentPropertyFormattedDateRanges?.values)) {
              parentPropertyFormattedDateRanges?.values?.forEach((item) =>
                formattedDateRangesSet.add(JSON.stringify(item)),
              );
            }

            if (shouldUnblock.length > 0) {
              await this.propertyBlockDateRepository.deleteBlockDates(
                shouldUnblock,
                new ObjectId(parentPropertyId),
                session,
              );
            }
          } else {
            const formattedDateRanges = await this.generateFormattedDateRanges(
              dateRange.map((date) => date.toString()),
              propertyId.toString(),
              1,
            );

            if (Array.isArray(formattedDateRanges?.values)) {
              formattedDateRanges?.values?.forEach((item) =>
                formattedDateRangesSet.add(JSON.stringify(item)),
              );
            }

            await this.propertyBlockDateRepository.deleteCancelledBlockDate(
              dateObjects,
              propertyId,
            );
          }
        }
      }

      // Send hhAvailability update only once
      const uniqueFormattedDateRanges = Array.from(formattedDateRangesSet).map((item) =>
        JSON.parse(item),
      );

      if (uniqueFormattedDateRanges?.length > 0 && uniqueFormattedDateRanges[0].property_id) {
        await lastValueFrom(
          this.channelManagerXClient.send('hhAvailability', { values: uniqueFormattedDateRanges }),
        );
      }

      return {
        message: 'Block dates deleted successfully',
        propertyId,
      };
    } catch (err) {
      throw new BadRequestException(err);
    }
  }

  async deleteCancellationBlockDate(deletePropertyBlockDateDto: DeletePropertyBlockDateDto) {
    const { dates, propertyId } = deletePropertyBlockDateDto;

    const session = await this.propertyBlockDateModel.startSession();

    try {
      let clusterMappings =
        await this.propertyClusterMappingService.getClusterMappingForDeleteDate(propertyId);

      const propertyCluster = await this.propertyClusterService.getClusterByHHPropertyId(
        propertyId.toString(),
      );

      const parentPropertyId = propertyCluster?.[0]?.propertyIds.find(
        (el) => el?.isParent === true,
      )?.hhPropertyId;

      const formattedDateRangesSet = new Set<string>();

      if (!clusterMappings) {
        const formattedDateRanges = await this.generateFormattedDateRanges(
          dates.map((date) => date.toString()),
          propertyId.toString(),
          1,
        );
        if (Array.isArray(formattedDateRanges?.values)) {
          formattedDateRanges?.values.forEach((item) =>
            formattedDateRangesSet.add(JSON.stringify(item)),
          );
        }

        await this.propertyBlockDateRepository.deleteCancelledBlockDate(
          dates.map((date) => new Date(date)), // Convert dates to Date objects
          propertyId,
        );
      } else {
        const getBlockDateList =
          await this.propertyBlockDateRepository.getMultipleBlockDateList(clusterMappings);

        for (const childProperty of clusterMappings) {
          const propertyDetail: any = await this.propertyService.getPropertyDetail(
            new ObjectId(childProperty),
          );

          const checkInTime = convertTo24Hour(propertyDetail?.checkIn);

          const dateObjects = dates.map((date) => new Date(date + 'T' + checkInTime + 'Z'));

          const shouldUnblock = await shouldUnblock6BR(
            dateObjects,
            propertyId,
            clusterMappings,
            getBlockDateList,
          );
          const clusterMappingsWithIds =
            await this.propertyClusterMappingService.getClusterAndMapping(propertyId);

          if (
            typeof clusterMappingsWithIds === 'object' &&
            clusterMappingsWithIds?.affectProperty?.length > 0
          ) {
            const triggerProperty = clusterMappingsWithIds?.triggerProperty;

            const formattedDateRanges = await this.generateFormattedDateRanges(
              dates.map((date) => date.toString()),
              propertyId.toString(),
              1,
            );

            if (Array.isArray(formattedDateRanges?.values)) {
              formattedDateRanges?.values?.forEach((item) =>
                formattedDateRangesSet.add(JSON.stringify(item)),
              );
            }

            await this.propertyBlockDateRepository.deleteCancelledBlockDate(
              dateObjects,
              new ObjectId(triggerProperty?.hhPropertyId),
            );

            const deletePromises = clusterMappingsWithIds?.affectProperty
              .filter((el) => el?.hhPropertyId.toString() !== parentPropertyId.toString())
              .map(async (propertyToDelete) => {
                const propertyObjectId = new ObjectId(propertyToDelete?.hhPropertyId.toString());

                const formattedDateRanges = await this.generateFormattedDateRanges(
                  dates.map((date) => date.toString()),
                  propertyObjectId.toString(),
                  1,
                );

                if (Array.isArray(formattedDateRanges?.values)) {
                  formattedDateRanges?.values?.forEach((item) =>
                    formattedDateRangesSet.add(JSON.stringify(item)),
                  );
                }

                return await this.propertyBlockDateRepository.deleteBlockDates(
                  dateObjects,
                  propertyObjectId,
                  session,
                );
              });

            await Promise.all(deletePromises);

            var parentPropertyFormattedDateRanges;

            if (shouldUnblock?.length > 0) {
              parentPropertyFormattedDateRanges = await this.generateFormattedDateRanges(
                shouldUnblock?.map((date) => new Date(date).toISOString().split('T')[0]),
                parentPropertyId.toString(),
                1,
              );
            }

            if (Array.isArray(parentPropertyFormattedDateRanges?.values)) {
              parentPropertyFormattedDateRanges?.values?.forEach((item) =>
                formattedDateRangesSet.add(JSON.stringify(item)),
              );
            }

            if (shouldUnblock.length > 0) {
              await this.propertyBlockDateRepository.deleteBlockDates(
                shouldUnblock,
                new ObjectId(parentPropertyId),
                session,
              );
            }
          } else {
            const formattedDateRanges = await this.generateFormattedDateRanges(
              dates.map((date) => date.toString()),
              propertyId.toString(),
              1,
            );

            if (Array.isArray(formattedDateRanges?.values)) {
              formattedDateRanges?.values?.forEach((item) =>
                formattedDateRangesSet.add(JSON.stringify(item)),
              );
            }

            await this.propertyBlockDateRepository.deleteCancelledBlockDate(
              dateObjects,
              propertyId,
            );
          }
        }
      }

      // Send hhAvailability update only once
      const uniqueFormattedDateRanges = Array.from(formattedDateRangesSet).map((item) =>
        JSON.parse(item),
      );

      if (uniqueFormattedDateRanges?.length > 0 && uniqueFormattedDateRanges[0].property_id) {
        await lastValueFrom(
          this.channelManagerXClient.send('hhAvailability', { values: uniqueFormattedDateRanges }),
        );
      }

      return {
        message: 'Block dates deleted successfully',
        propertyId,
      };
    } catch (err) {
      throw new BadRequestException(err);
    }
  }

  async checkBlockDateForManagePrice(checkBookingDateDto: CheckBookingDateDto) {
    const endOfDay = new Date(checkBookingDateDto?.startDate);
    endOfDay.setUTCHours(23, 59, 59, 999);

    // const checkExistingBlockDate = await this.propertyBlockDateRepository.find({
    //   status: true,
    //   deleted: false,
    //   propertyId: checkBookingDateDto?.propertyId,
    //   blockType: BlockType.BOOKING,
    //   startDate: {
    //     $gte: checkBookingDateDto?.startDate,
    //     $lte: endOfDay,
    //   },
    // });

    // if (checkExistingBlockDate?.length > 0) {
    //   throw new BadRequestException({
    //     message: 'Already we have Booking so price not updated',
    //     data: {
    //       BookingDate: checkExistingBlockDate.map((el) => el.startDate),
    //     },
    //   });
    // }
    return true;
  }

  async getBlockDateList(propertyId: Types.ObjectId, from?: string, to?: string) {
    return await this.propertyBlockDateRepository.getBlockDateList(propertyId, from, to);
  }

  async getBlockDatesForDashboard(
    fromDate: string,
    toDate: string,
    propertyIds?: Types.ObjectId[],
    blockType?: string,
  ) {
    const startDate = new Date(fromDate);
    startDate.setUTCHours(0, 0, 0, 0);
    const endDate = new Date(toDate);
    endDate.setUTCHours(0, 0, 0, 0);

    const query: any = {
      status: true,
      deleted: false,
      blockType: "block",
      $or: [
        // startDate during range
        {
          startDate: { $gte: startDate, $lte: endDate },
        },
        // endDate during range
        {
          endDate: { $gte: startDate, $lte: endDate },
        },
        // Spans entire range
        {
          startDate: { $lte: startDate },
          endDate: { $gte: endDate },
        },
      ],
    };

    if (propertyIds && propertyIds.length > 0) {
      query.propertyId = { $in: propertyIds };
    }

    if (blockType) {
      query.blockType = blockType;
    }


    const blockDates = await this.propertyBlockDateRepository.find(query)

    console.log("blockDates", blockDates);
    return blockDates;
  }
  async deleteBlockDateBlockId(blockId: string): Promise<any> {
    return await this.propertyBlockDateRepository.deleteBlockDateBlockId(blockId);
  }

  async createBulkBlockDateForNextPax(
    createPropertyBlockDateDto: CreatePropertyBulkAvailabilityDto,
  ): Promise<any> {
    const { dates, propertyId, blockType, reason } = createPropertyBlockDateDto;
    // Step 1: Fetch the property and validate
    const property = await this.propertyService.findOneProperty(propertyId);

    if (!property || !property._id) {
      throw new BadRequestException('Property not found for the provided serial ID');
    }

    // Step 3: Generate contiguous date ranges
    const sortedDates = dates
      .map((date) => {
        if (typeof date !== 'string') {
          throw new BadRequestException('Invalid date format provided');
        }
        return new Date(date);
      })
      .sort((a, b) => a.getTime() - b.getTime());

    const dateRanges = [];
    let tempRange = [];

    for (let i = 0; i < sortedDates?.length; i++) {
      tempRange.push(sortedDates[i]);
      const nextDate = new Date(sortedDates[i]);
      nextDate.setDate(nextDate.getDate() + 1);

      if (!sortedDates.some((d) => d.toISOString() === nextDate.toISOString())) {
        dateRanges.push([...tempRange]);
        tempRange = [];
      }
    }

    const propertyDetail = await this.propertyService.getPropertyDetail(property._id);
    await this.propertyService.addBlockDatesToProperty(property._id, {
      blockType,
      reason,
      dates,
      blockId: this.generateRandomString(5),
    });

    await this.propertyBlockDateRepository.createBulkPropertyBlock(propertyDetail, dateRanges, {
      dates,
      propertySerialId: property?.propertySerialId,
      blockType,
      reason,
    });

    return {
      message: 'Block dates updated successfully',
      propertySerialId: property.propertySerialId,
    };
  }

  async getBlockDatesUsingBlockId(blockId: string) {
    return await this.propertyBlockDateRepository.getBlockDatesUsingBlockId(blockId);
  }

  async listBlockHistory(d: { page: number; pageSize: number }) {
    return await this.propertyBlockHistoryService.listBlockHistory(d);
  }

  async getBlockHistory(id) {
    return await this.propertyBlockHistoryService.getBlockHistory(id);
  }

  async deleteReservedBlockDates(deleteBookedBlockDateDto: DeleteBookedBlockDateDto) {
    return await this.propertyBlockDateRepository.deleteBookedBlockDate(deleteBookedBlockDateDto);
  }

  async changeblockStatus(bookingId: Types.ObjectId) {
    return await this.propertyBlockDateRepository.changeblockStatus(bookingId);
  }

  async getBlockDataListforSync(propertyId: Types.ObjectId) {
    const blockDates = await this.propertyBlockDateRepository.getPropertyBlockDateList(propertyId);
    if (!blockDates || blockDates?.length === 0) return;

    const allDates: string[] = [];
    for (const block of blockDates) {
      const start = new Date(block.startDate);
      const end = new Date(block.endDate);

      // Loop from startDate up to but not including endDate
      let d = new Date(start);
      while (d < end) {
        const dateStr = d.toISOString().split('T')[0];
        allDates.push(dateStr);

        // Move to next day
        d.setDate(d.getDate() + 1);

        // Prevent accidental inclusion of endDate due to time differences
        const nextDay = new Date(d.toISOString().split('T')[0]);
        if (nextDay.getTime() >= new Date(end.toISOString().split('T')[0]).getTime()) {
          break;
        }
      }
    }

    // Remove duplicates
    const uniqueDates = [...new Set(allDates)];

    const triggerFormattedDateRanges = await this.generateFormattedDateRanges(
      uniqueDates,
      propertyId.toString(), // or triggerProperty
      0,
    );

    // if (triggerFormattedDateRanges.values.length > 0) {
    //   await lastValueFrom(
    //     this.channelManagerXClient.send('hhAvailability', {
    //       values: triggerFormattedDateRanges.values,
    //     }),
    //   );
    // }
    let response;
    try {
      response = await lastValueFrom(
        this.channelManagerXClient.send('addFullSyncLogs', {
          channelId: 'homeyhuts',
          hhPropertyId: propertyId,
          syncType: 'FULL_SYNC',
          channelName: 'homeyhuts',
          response: uniqueDates,
          request: triggerFormattedDateRanges.values,
        }),
      );
    } catch (err) {
      console.log(err, 'err');
    }
    return {
      message: ' Full-Sync Updated successfully',
      propertyId,
      response,
    };
  }

  async updateBlockDateReasonById(blockDateReasonsDto: UpdateBlockDateReasonsByIdDto, user: UserDocument) {
    let propertyId = null;
    let oldReason = null;
    try {
      const existingBlocks = await this.propertyBlockDateRepository.getBlockDatesUsingBlockId(blockDateReasonsDto.blockId);
      if (existingBlocks && existingBlocks.length > 0) {
        propertyId = existingBlocks[0].propertyId;
        oldReason = existingBlocks[0].reason;
      }
    } catch (error) {
      console.error('Error fetching block dates for logging:', error);
    }

    const result = await this.propertyBlockDateRepository.updateBlockDateReasonsById(blockDateReasonsDto);

    // Added Logs 
    if (propertyId) {
      const logUser = {
        userId: user?._id,
        name: user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : undefined,
        email: user?.email,
        phone: user?.phone,
        role: user?.userSubType
      };

      const source = user?.isAdmin ? PropertyActivitySource.ADMIN : PropertyActivitySource.HOST;

      this.eventEmitter.emit('property.activity', {
        propertyId: propertyId,
        user: logUser,
        eventType: PropertyActivityEventType.AVAILABILITY_UPDATED,
        source: source,
        changes: {
          blockId: blockDateReasonsDto.blockId,
          oldReason: oldReason,
          newReason: blockDateReasonsDto.reason
        },
        description: `Block date reason updated to "${blockDateReasonsDto.reason}"`
      });
    }

    return result;
  }

  async updateBlockDateReasons(blockDateReasonsDto: UpdateBlockDateReasonsDto) {
    return await this.propertyBlockDateRepository.updateBlockDateReasons(blockDateReasonsDto);
  }

  async blockDateReasonUpdate(
    dates: Date[],
    propertySerialId: number,
    propertyId: Types.ObjectId,
    reason: string
  ): Promise<void> {
    // Step 1: Delete existing blocks (skips Channex since we're just updating reason)
    // Uses existing deleteBlockDates which handles cluster/non-cluster logic
    await this.deleteBlockDates({ dates, propertyId }, false);

    // Step 2: Create new block with updated reason (also skips Channex)
    await this.createBlockDate({
      dates,
      propertySerialId,
      blockType: BlockType.BLOCK,
      reason,
      blockId: this.generateRandomString(5),
    }, false);

    console.log(`[BLOCK_DATE_REASON_UPDATE] Block dates updated for property ${propertySerialId}`);
  }



  async updateBlockDateReasonBulk(blockDateReasonsDto: BlockDateReasonUpdateDto, user: UserDocument) {
    const { propertySerialId, dates, reason } = blockDateReasonsDto;

    const property = await this.propertyService.findPropertyBySerialId(propertySerialId, ["_id"]);
    if (!property) {
      throw new NotFoundException('Property not found');
    }

    // ── Booking-aware filtering ──
    // Collect all booked night dates (self + parent + child properties in cluster)
    // so we skip reason-update for any date that has an active booking.
    const bookingBlockTypes = [
      BlockType.BOOKING,
      BlockType.OTHEROTA,
      BlockType.MANUAL_DIRECT_BOOKING,
      BlockType.BOOKING_REQUEST,
    ];

    const bookedNightSet = new Set<string>();
    const propertyId = property._id;

    // Determine cluster context once
    const clusters = await this.propertyClusterService.getClusterByHHPropertyId(propertyId.toString());
    const cluster = clusters?.[0];

    // Build list of property IDs to check (self + parent + children)
    const propertyIdsToCheck: Types.ObjectId[] = [propertyId];
    if (cluster) {
      for (const p of cluster.propertyIds ?? []) {
        const pid = p.hhPropertyId?.toString();
        if (pid && pid !== propertyId.toString()) {
          propertyIdsToCheck.push(new Types.ObjectId(pid));
        }
      }
    }

    // Compute the overall date range across all dateArrays
    const allDates: Date[] = dates.flat().map(d => new Date(d));
    if (allDates.length > 0) {
      allDates.sort((a, b) => a.getTime() - b.getTime());
      const overallStart = new Date(allDates[0]);
      overallStart.setUTCHours(0, 0, 0, 0);
      const overallEnd = new Date(allDates[allDates.length - 1]);
      overallEnd.setUTCHours(0, 0, 0, 0);
      // Exclusive upper bound (+1 day) so bookings starting on the last date are caught
      const queryEnd = new Date(overallEnd);
      queryEnd.setDate(queryEnd.getDate() + 1);

      // Query all properties in parallel for overlapping booking blocks
      const blockResults = await Promise.all(
        propertyIdsToCheck.map(pid =>
          this.propertyBlockDateRepository.findOverlappingRecord(overallStart, queryEnd, pid),
        ),
      );

      for (const blocks of blockResults) {
        for (const block of blocks ?? []) {
          if (!bookingBlockTypes.includes(block?.blockType as BlockType)) continue;
          // Expand booked nights [startDate, endDate) — checkout day excluded
          const bStart = new Date(block.startDate);
          bStart.setUTCHours(0, 0, 0, 0);
          const bEnd = new Date(block.endDate);
          bEnd.setUTCHours(0, 0, 0, 0);
          const cursor = new Date(bStart);
          while (cursor < bEnd) {
            bookedNightSet.add(cursor.toISOString().split('T')[0]);
            cursor.setDate(cursor.getDate() + 1);
          }
        }
      }
    }

    const skippedBookingDates: string[] = [];

    // Process each date range — filter out booked dates before updating reason
    for (const dateArray of dates) {
      if (!dateArray || dateArray.length === 0) continue;

      const safeDates: Date[] = [];
      for (const d of dateArray) {
        const dateObj = new Date(d);
        dateObj.setUTCHours(0, 0, 0, 0);
        const dateStr = dateObj.toISOString().split('T')[0];
        if (bookedNightSet.has(dateStr)) {
          skippedBookingDates.push(dateStr);
        } else {
          safeDates.push(dateObj);
        }
      }

      // Only update reason for non-booked dates
      if (safeDates.length > 0) {
        await this.blockDateReasonUpdate(safeDates, propertySerialId, propertyId, reason);
      }
    }

    // Added Logs
    if (property?._id) {
      const logUser = {
        userId: user?._id,
        name: user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : undefined,
        email: user?.email,
        phone: user?.phone,
        role: user?.userSubType
      };

      const source = user?.isAdmin ? PropertyActivitySource.ADMIN : PropertyActivitySource.HOST;

      this.eventEmitter.emit('property.activity', {
        propertyId: property._id,
        user: logUser,
        eventType: PropertyActivityEventType.AVAILABILITY_UPDATED,
        source: source,
        changes: {
          dates: dates, // Log the dates that were updated
          newReason: reason
        },
        description: `Block date reason updated to "${reason}" for multiple date ranges`
      });
    }

    const uniqueSkipped = [...new Set(skippedBookingDates)].sort();

    return {
      message: uniqueSkipped.length > 0
        ? `Block dates reason updated successfully. ${uniqueSkipped.length} date(s) skipped due to active bookings.`
        : 'Block dates reason updated successfully',
      propertySerialId,
      ...(uniqueSkipped.length > 0 && { skippedBookingDates: uniqueSkipped }),
    };
  }


  async updateBlockDateBlockType(data: any) {
    return await this.propertyBlockDateRepository.updateBlockDateBlockType(data);
  }

  /**
   * Validates block date integrity after merge operations
   * Checks for overlapping blocks, gaps in coverage, and data consistency
   * 
   * @param blocks - Array of block documents to validate
   * @param expectedRange - Optional expected coverage range { start, end }
   * @returns Validation result with any detected issues
   */
  private validateBlockDateIntegrity(
    blocks: PartialBlockDocument[],
    expectedRange?: { start: Date; end: Date }
  ): { valid: boolean; issues: string[] } {
    const issues: string[] = [];

    if (!blocks || blocks?.length === 0) {
      return { valid: true, issues: [] };
    }

    // Sort blocks by start date for validation
    const sortedBlocks = [...blocks].sort((a, b) => {
      if (!a.startDate || !b.startDate) return 0;
      return a.startDate.getTime() - b.startDate.getTime();
    });

    // Check 1: Validate each block has valid date range
    for (let i = 0; i < (sortedBlocks?.length || 0); i++) {
      const block = sortedBlocks[i];

      if (!block.startDate || !block.endDate) {
        issues.push(`Block ${i} missing start or end date`);
        continue;
      }

      if (block.startDate.getTime() >= block.endDate.getTime()) {
        issues.push(
          `Block ${i} has invalid date range: start ${block.startDate} >= end ${block.endDate}`
        );
      }
    }

    // Check 2: Detect overlapping blocks of same type
    for (let i = 0; i < (sortedBlocks?.length || 1) - 1; i++) {
      const current = sortedBlocks[i];
      const next = sortedBlocks[i + 1];

      if (!current.startDate || !current.endDate || !next.startDate || !next.endDate) {
        continue;
      }

      const currentEnd = current.endDate.getTime();
      const nextStart = next.startDate.getTime();

      // If same block type and overlapping, this might indicate merge failure
      if (current.blockType === next.blockType && currentEnd > nextStart) {
        issues.push(
          `Overlapping blocks detected: Block ${i} [${current.startDate} to ${current.endDate}] ` +
          `overlaps with Block ${i + 1} [${next.startDate} to ${next.endDate}] - both type ${current.blockType}`
        );
      }
    }

    // Check 3: Validate expected range coverage (if provided)
    if (expectedRange) {
      const rangeStart = expectedRange.start.getTime();
      const rangeEnd = expectedRange.end.getTime();

      const firstBlockStart = sortedBlocks[0]?.startDate?.getTime();
      const lastBlockEnd = sortedBlocks[sortedBlocks?.length - 1]?.endDate?.getTime();

      if (firstBlockStart && firstBlockStart > rangeStart) {
        issues.push(
          `Coverage gap: First block starts at ${new Date(firstBlockStart)} but expected range starts at ${expectedRange.start}`
        );
      }

      if (lastBlockEnd && lastBlockEnd < rangeEnd) {
        issues.push(
          `Coverage gap: Last block ends at ${new Date(lastBlockEnd)} but expected range ends at ${expectedRange.end}`
        );
      }
    }

    // Check 4: Warn about potential merge opportunities (adjacent blocks of same type)
    for (let i = 0; i < sortedBlocks.length - 1; i++) {
      const current = sortedBlocks[i];
      const next = sortedBlocks[i + 1];

      if (!current.endDate || !next.startDate) continue;

      const currentEnd = current.endDate.getTime();
      const nextStart = next.startDate.getTime();

      // Adjacent blocks (touching or very close)
      const ONE_DAY_MS = 86400000;
      if (
        current.blockType === next.blockType &&
        Math.abs(currentEnd - nextStart) <= ONE_DAY_MS
      ) {
        issues.push(
          `Potential merge opportunity: Block ${i} [${current.startDate} to ${current.endDate}] ` +
          `is adjacent to Block ${i + 1} [${next.startDate} to ${next.endDate}] - same type ${current.blockType}`
        );
      }
    }

    const valid = issues.length === 0;
    if (!valid) {
      console.warn('Block date integrity validation found issues:', issues);
    }

    return { valid, issues };
  }

  async unblockOtherOtaBookingByBookingId(propertyId: string, bookingId: string, dates: Date[]) {
    // 1. Get Cluster Mappings
    const clusterMappings = await this.propertyClusterMappingService.getClusterAndMapping(
      new ObjectId(propertyId),
    );

    let propertiesToUnblock: { propertyId: string; isTrigger: boolean }[] = [];

    if (typeof clusterMappings === 'object' && clusterMappings?.affectProperty?.length > 0) {
      const triggerPropertyId = clusterMappings?.triggerProperty?.hhPropertyId.toString();
      const affectedProperties = clusterMappings?.affectProperty.map((affect) =>
        affect?.hhPropertyId.toString(),
      );

      // Add trigger property
      propertiesToUnblock.push({ propertyId: triggerPropertyId, isTrigger: true });

      // Add affected properties
      affectedProperties.forEach((pId) => {
        propertiesToUnblock.push({ propertyId: pId, isTrigger: false });
      });
    } else {
      // Single property case
      propertiesToUnblock.push({ propertyId: propertyId, isTrigger: true });
    }

    // 2. Process Unblocking for each property
    const unblockPromises = propertiesToUnblock.map(async ({ propertyId, isTrigger }) => {
      // Define query based on whether it's a trigger property or affected property
      // Trigger Property: bookingId matches
      // Affected Property: blockId matches the bookingId (as per create logic)
      const query = isTrigger
        ? { bookingId: bookingId, propertyId: propertyId }
        : { blockId: bookingId, propertyId: propertyId };

      // A. Delete from PropertyBlockDate Repository (Soft Delete)
      await this.propertyBlockDateRepository.softDeleteMany(query);

      // B. Update Property Document (pull from blockDates array)
      const pullQuery = isTrigger
        ? { bookingId: bookingId }
        : { blockId: bookingId };

      await this.propertyRepository.findOneAndUpdate(
        { _id: new ObjectId(propertyId) },
        {
          $pull: {
            blockDates: pullQuery,
          },
        },
      );

      // C. Sync Channel Manager
      // Generate individual dates for the range
      const individualDates = dates.map((d) => d.toISOString().split('T')[0]);

      const formattedDateRanges = await this.generateFormattedDateRanges(
        individualDates,
        propertyId,
        0, // 0 for unblock/available
      );

      if (formattedDateRanges?.values?.length > 0) {
        try {
          await lastValueFrom(
            this.channelManagerXClient.send('hhAvailability', { values: formattedDateRanges.values }),
          );
          await lastValueFrom(
            this.channelManagerXClient.send('createAvailabilityLog', {
              propertyId: formattedDateRanges.values[0]?.property_id,
              date: formattedDateRanges.values[0]?.date,
              data: formattedDateRanges
            }));
        } catch (error) {
          await lastValueFrom(
            this.channelManagerXClient.send('createAvailabilityLog', {
              propertyId: formattedDateRanges.values[0]?.property_id,
              date: formattedDateRanges.values[0]?.date,
              error: error
            }));
        }
      }
    });

    await Promise.all(unblockPromises);

    return { message: 'Other OTA Booking Unblocked successfully' };
  }

  // Remove OTA booking block from local DB only (no Channex sync)
  async removeOtaBookingBlock(data: { propertyId: string; bookingId: string }) {
    console.log('[REMOVE_OTA_BLOCK] Removing block', data);

    const clusterMappings = await this.propertyClusterMappingService.getClusterAndMapping(
      new Types.ObjectId(data.propertyId),
    );

    const propertiesToRemove: { propertyId: string; isTrigger: boolean }[] = [];

    if (typeof clusterMappings === 'object' && clusterMappings?.affectProperty?.length > 0) {
      const triggerPropertyId = clusterMappings?.triggerProperty?.hhPropertyId?.toString();
      const affectedProperties = clusterMappings?.affectProperty?.map((affect) =>
        affect?.hhPropertyId?.toString(),
      );

      if (triggerPropertyId) {
        propertiesToRemove.push({ propertyId: triggerPropertyId, isTrigger: true });
      }

      affectedProperties?.forEach((propertyId) => {
        if (!propertyId || propertyId === triggerPropertyId) return;
        propertiesToRemove.push({ propertyId, isTrigger: false });
      });
    } else {
      propertiesToRemove.push({ propertyId: data.propertyId, isTrigger: true });
    }

    await Promise.all(
      propertiesToRemove.map(async ({ propertyId, isTrigger }) => {
        const query = isTrigger
          ? {
              propertyId: new Types.ObjectId(propertyId),
              bookingId: new Types.ObjectId(data.bookingId),
            }
          : {
              propertyId: new Types.ObjectId(propertyId),
              blockId: data.bookingId,
            };

        await this.propertyBlockDateRepository.softDeleteMany(query);

        const pullQuery = isTrigger
          ? { bookingId: new Types.ObjectId(data.bookingId) }
          : { blockId: data.bookingId };

        await this.propertyRepository.findOneAndUpdate(
          { _id: new Types.ObjectId(propertyId) },
          {
            $pull: {
              blockDates: pullQuery,
            },
          },
        );
      }),
    );

    console.log('[REMOVE_OTA_BLOCK] Block removed successfully');
    return { success: true, propertiesUpdated: propertiesToRemove.length };
  }

  // Reopen inventory on specific channels (with channel exclusion)
  async reopenChannelInventory(data: {
    propertyId: string;
    dates: string[];
    excludeChannels?: string[];
    availability: number;
  }) {
    console.log('[REOPEN_INVENTORY] Reopening channels', {
      propertyId: data.propertyId,
      dateCount: data.dates.length,
      excludeChannels: data.excludeChannels,
    });

    // Get cluster mappings
    const clusterMappings = await this.propertyClusterMappingService.getClusterAndMapping(
      new Types.ObjectId(data.propertyId)
    );

    const propertiesToUpdate = [];

    if (typeof clusterMappings === 'object' && clusterMappings?.affectProperty?.length > 0) {
      // Include trigger + affected properties
      propertiesToUpdate.push(clusterMappings.triggerProperty.hhPropertyId.toString());
      propertiesToUpdate.push(
        ...clusterMappings.affectProperty.map(p => p.hhPropertyId.toString())
      );
    } else {
      // No cluster - just this property
      propertiesToUpdate.push(data.propertyId);
    }

    console.log('[REOPEN_INVENTORY] Properties to update:', propertiesToUpdate);

    // Generate formatted date ranges for ALL properties
    const allFormattedRanges = await Promise.all(
      propertiesToUpdate.map(async (propertyId) => {
        return await this.generateFormattedDateRanges(
          data.dates,
          propertyId,
          data.availability // 1 = open, 0 = closed
        );
      })
    );

    const flattenedRanges = allFormattedRanges.flatMap(range =>
      Array.isArray(range.values) ? range.values : []
    );

    console.log(`[REOPEN_INVENTORY] Generated ${flattenedRanges.length} date ranges`);

    // Send to Channex with channel exclusion (e.g., exclude BOOKING_COM)
    try {
      await lastValueFrom(
        this.channelManagerXClient.send('hhAvailability', {
          values: flattenedRanges,
          excludeChannels: data.excludeChannels || [], // Exclude specified channels
        })
      );
      console.log('[REOPEN_INVENTORY] Channex sync successful');
    } catch (error) {
      console.error('[REOPEN_INVENTORY] Channex sync error:', error);
      throw error;
    }

    return { success: true, propertiesUpdated: propertiesToUpdate.length };
  }

  // Update global inventory (all channels)
  async updateInventory(data: {
    propertyId: string;
    dates: string[];
    availability: number;
  }) {
    console.log('[UPDATE_INVENTORY] Updating global inventory', {
      propertyId: data.propertyId,
      dateCount: data.dates.length,
      availability: data.availability,
    });

    // Get cluster mappings
    const clusterMappings = await this.propertyClusterMappingService.getClusterAndMapping(
      new Types.ObjectId(data.propertyId)
    );

    const propertiesToUpdate = [];

    if (typeof clusterMappings === 'object' && clusterMappings?.affectProperty?.length > 0) {
      propertiesToUpdate.push(clusterMappings.triggerProperty.hhPropertyId.toString());
      propertiesToUpdate.push(
        ...clusterMappings.affectProperty.map(p => p.hhPropertyId.toString())
      );
    } else {
      propertiesToUpdate.push(data.propertyId);
    }

    // Generate formatted date ranges for ALL properties
    const allFormattedRanges = await Promise.all(
      propertiesToUpdate.map(async (propertyId) => {
        return await this.generateFormattedDateRanges(
          data.dates,
          propertyId,
          data.availability
        );
      })
    );

    const flattenedRanges = allFormattedRanges.flatMap(range =>
      Array.isArray(range.values) ? range.values : []
    );

    console.log(`[UPDATE_INVENTORY] Sending ${flattenedRanges.length} updates to Channex`);

    // Send to Channex WITHOUT filtering (all channels get the update)
    try {
      await lastValueFrom(
        this.channelManagerXClient.send('hhAvailability', {
          values: flattenedRanges,
        })
      );
      console.log('[UPDATE_INVENTORY] Successfully updated inventory');
    } catch (error) {
      console.error('[UPDATE_INVENTORY] Error:', error);
      throw error;
    }

    return { success: true, propertiesUpdated: propertiesToUpdate.length };
  }

  // Apply stop sell to specific channel (by rate_plan_id)
  async applyStopSell(data: {
    propertyId: string;
    dates: string[];
    channel: string;
  }) {
    console.log('[APPLY_STOP_SELL] Applying stop sell', {
      propertyId: data.propertyId,
      dateCount: data.dates.length,
      channel: data.channel,
    });

    // Get cluster mappings
    const clusterMappings = await this.propertyClusterMappingService.getClusterAndMapping(
      new Types.ObjectId(data.propertyId)
    );

    const propertiesToUpdate = [];

    if (typeof clusterMappings === 'object' && clusterMappings?.affectProperty?.length > 0) {
      propertiesToUpdate.push(clusterMappings.triggerProperty.hhPropertyId.toString());
      propertiesToUpdate.push(
        ...clusterMappings.affectProperty.map(p => p.hhPropertyId.toString())
      );
    } else {
      propertiesToUpdate.push(data.propertyId);
    }

    console.log(`[APPLY_STOP_SELL] Applying to ${propertiesToUpdate.length} properties`);

    // Apply stop sell for each property
    try {
      await Promise.all(
        propertiesToUpdate.map(async (propertyId) => {
          return await lastValueFrom(
            this.channelManagerXClient.send('applyChannelStopSell', {
              propertyId,
              dates: data.dates,
              channel: data.channel, // e.g., 'BOOKING_COM'
            })
          );
        })
      );
      console.log('[APPLY_STOP_SELL] Successfully applied stop sell');
    } catch (error) {
      console.error('[APPLY_STOP_SELL] Error:', error);
      throw error;
    }

    return { success: true, propertiesUpdated: propertiesToUpdate.length };
  }

  // Remove stop sell from specific channel (set stop_sell = false)
  async removeChannelStopSell(data: {
    propertyId: string;
    dates: string[];
    channel: string;
  }) {
    console.log('[REMOVE_CHANNEL_STOP_SELL] Removing stop sell', {
      propertyId: data.propertyId,
      dateCount: data.dates.length,
      channel: data.channel,
    });

    // Get cluster mappings
    const clusterMappings = await this.propertyClusterMappingService.getClusterAndMapping(
      new Types.ObjectId(data.propertyId)
    );

    const propertiesToUpdate = [];

    if (typeof clusterMappings === 'object' && clusterMappings?.affectProperty?.length > 0) {
      propertiesToUpdate.push(clusterMappings.triggerProperty.hhPropertyId.toString());
      propertiesToUpdate.push(
        ...clusterMappings.affectProperty.map(p => p.hhPropertyId.toString())
      );
    } else {
      propertiesToUpdate.push(data.propertyId);
    }

    console.log(`[REMOVE_CHANNEL_STOP_SELL] Removing from ${propertiesToUpdate.length} properties`);

    // Remove stop sell for each property
    try {
      await Promise.all(
        propertiesToUpdate.map(async (propertyId) => {
          return await lastValueFrom(
            this.channelManagerXClient.send('removeChannelStopSellChannex', {
              propertyId,
              dates: data.dates,
              channel: data.channel,
            })
          );
        })
      );
      console.log('[REMOVE_CHANNEL_STOP_SELL] Successfully removed stop sell');
    } catch (error) {
      console.error('[REMOVE_CHANNEL_STOP_SELL] Error:', error);
      throw error;
    }

    return { success: true, propertiesUpdated: propertiesToUpdate.length };
  }
}
