import { Types, Connection, Model } from 'mongoose';
import { addDays } from 'date-fns';
import { BadRequestException, Inject, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { PropertyDocument } from '@app/common/models/property.schema';
import { PropertyManagingPriceDocument } from '@app/common/models/propertyManagingPrice.schema';

import { PropertyRepository } from '../property/property.repository';

import { CreateManagingPriceDto } from './dto/createManagePrice.dto';
import { GetPropertyManagePriceDto, GetPropertyOccupancyDto } from './dto/getPropertyManagePrice.dto';
import {
  CreatePropertyManagePriceDto,
  UpdatePriceByPercentageDto,
} from './dto/createPropertyManagePrice.dto';
import { PropertyManagePriceRespository } from './propertyManagePrice.repository';
import { PropertyBlockDateService } from '../propertyBlockDate/propertyBlockDate.service';
import dayjs from 'dayjs';
import { ObjectId } from 'mongodb';
import { CHANNEL_MANAGER_SERVICE_X, UserDocument } from '@app/common';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PropertyActivityEventType, PropertyActivitySource } from '@app/common';

@Injectable()
export class PropertyManagePriceService {
  constructor(
    private readonly propertyManagePriceRespository: PropertyManagePriceRespository,
    private readonly propertyRepository: PropertyRepository,
    private readonly propertyBlockDateService: PropertyBlockDateService,
    @Inject(CHANNEL_MANAGER_SERVICE_X)
    private readonly channelManagerXClient: ClientProxy,
    @InjectConnection()
    private readonly connection: Connection,
    @InjectModel(PropertyManagingPriceDocument.name)
    private readonly propertyManagePriceModel: Model<PropertyManagingPriceDocument>,
    @InjectModel(PropertyDocument.name)
    private readonly propertyModel: Model<PropertyDocument>,
    private readonly eventEmitter: EventEmitter2,
  ) { }

  // Helper function to normalize date to UTC midnight
  private toUtcMidnight(date: string | Date): Date {
    const d = new Date(date);
    d.setUTCHours(0, 0, 0, 0);
    return d;
  }

  private mergeConsecutiveSamePriceRanges(prices: any[]) {
    if (!Array.isArray(prices) || prices.length === 0) return [];

    const items = prices
      .map((p) => {
        const startDate = new Date(p.startDate);
        startDate.setUTCHours(0, 0, 0, 0);
        const endDate = new Date(p.endDate);
        endDate.setUTCHours(0, 0, 0, 0);
        return {
          ...p,
          startDate,
          endDate,
        };
      })
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

    const merged: any[] = [];
    for (const item of items) {
      const last = merged[merged.length - 1];
      if (
        last &&
        last.price?.toString() === item.price?.toString()
      ) {
        const lastEnd = new Date(last.endDate);
        lastEnd.setUTCHours(0, 0, 0, 0);
        const itemStart = new Date(item.startDate);
        itemStart.setUTCHours(0, 0, 0, 0);

        const nextDay = addDays(lastEnd, 1);
        nextDay.setUTCHours(0, 0, 0, 0);

        const contiguous =
          lastEnd.getTime() === itemStart.getTime() || nextDay.getTime() === itemStart.getTime();
        console.log('contiguous', contiguous);

        if (contiguous) {
          const mergedEndDateSource =
            last.endDate.getTime() >= item.endDate.getTime() ? last.endDate : item.endDate;
          const mergedEndDate = new Date(mergedEndDateSource);
          mergedEndDate.setUTCHours(0, 0, 0, 0);
          last.endDate = mergedEndDate;
          last.updatedAt = item.updatedAt ?? last.updatedAt ?? new Date();
          continue;
        }
      }
      merged.push({ ...item });
    }

    return merged.map((m) => ({
      ...m,
      formattedPrice: m.price ? m.price.toString() : null,
    }));
  }

  private getInstantDiscountInfo(settings: any[]): { discountPercent: number; startDate: string | null; endDate: string | null } | null {
    if (!Array.isArray(settings)) return null;
    const discountSetting = settings.find(
      (s) =>
        s?.propertyMasterSettingsCode === 'instantDiscount' &&
        s?.status === true &&
        s?.deleted === false,
    );
    if (!discountSetting?.value) return null;
    const { value, startDate, endDate } = discountSetting.value;
    if (!value || value === '') return null;
    const discount = parseFloat(value);
    if (isNaN(discount) || discount <= 0) return null;
    return {
      discountPercent: Math.min(Math.max(discount, 0), 100),
      startDate: startDate || null,
      endDate: endDate || null,
    };
  }

  private applyDiscount(price: number, discountPercent: number): number {
    if (!price || !discountPercent) return price;
    return Math.round(price - (price * discountPercent) / 100);
  }

  async getPropertyManagePrice(getPropertyManagePriceDto: GetPropertyManagePriceDto) {
    const getDefaultPriceValue = await this.propertyRepository.getPropertyBySerialId({
      propertySerialId: getPropertyManagePriceDto?.propertySerialId,
    });
    // if (getDefaultPriceValue) {
    //   const managePricesFromProperty = (getDefaultPriceValue?.managingPrices || []).filter(
    //     (mp: any) => mp?.status === true && mp?.deleted === false,
    //   );
    //   if (managePricesFromProperty.length > 0) {
    //     const merged = this.mergeConsecutiveSamePriceRanges(managePricesFromProperty);
    //     return {
    //       data: merged ,
    //       defaultPrice: getDefaultPriceValue?.defaultPrice
    //         ? getDefaultPriceValue?.defaultPrice
    //         : null,
    //     };
    const getManagePriceValue = await this.propertyManagePriceRespository.getManagePrice(
      getDefaultPriceValue?._id,
    );
    const merged = this.mergeConsecutiveSamePriceRanges(getManagePriceValue || []);

    const discountInfo = this.getInstantDiscountInfo(getDefaultPriceValue?.settings || []);

    const defaultPrice = getDefaultPriceValue?.defaultPrice ?? null;
    const discountedDefaultPrice =
      defaultPrice !== null && discountInfo
        ? this.applyDiscount(defaultPrice, discountInfo.discountPercent)
        : defaultPrice;

    // Apply discount per item, splitting the period at the discount boundary when needed
    const dataWithDiscount: any[] = [];
    for (const item of merged) {
      const originalPrice = item.price ?? null;

      if (!discountInfo || originalPrice === null) {
        dataWithDiscount.push({ ...item, originalPrice, price: { "$numberDecimal": originalPrice?.toString() ?? null }, finalPrice: originalPrice });
        continue;
      }

      const itemStart = new Date(item.startDate).toISOString().slice(0, 10);
      const itemEnd = new Date(item.endDate).toISOString().slice(0, 10);
      const discStart = discountInfo.startDate ? new Date(discountInfo.startDate).toISOString().slice(0, 10) : null;
      const discEnd = discountInfo.endDate ? new Date(discountInfo.endDate).toISOString().slice(0, 10) : null;

      const overlaps = (!discStart || itemEnd >= discStart) && (!discEnd || itemStart <= discEnd);
      if (!overlaps) {
        dataWithDiscount.push({ ...item, originalPrice, price: { "$numberDecimal": originalPrice?.toString() ?? null }, finalPrice: originalPrice });
        continue;
      }

      const extendsBeforeDiscount = discStart && itemStart < discStart;
      const extendsAfterDiscount = discEnd && itemEnd > discEnd;

      if (!extendsBeforeDiscount && !extendsAfterDiscount) {
        // Fully within discount window
        const finalPrice = this.applyDiscount(Number(originalPrice), discountInfo.discountPercent);
        dataWithDiscount.push({ ...item, originalPrice, price: { "$numberDecimal": finalPrice?.toString() ?? null }, finalPrice });
        continue;
      }

      // Item partially overlaps — split at the discount boundary
      if (extendsBeforeDiscount) {
        const beforeEnd = new Date(discStart!);
        beforeEnd.setDate(beforeEnd.getDate() - 1);
        beforeEnd.setUTCHours(0, 0, 0, 0);
        dataWithDiscount.push({ ...item, startDate: item.startDate, endDate: beforeEnd, originalPrice, price: { "$numberDecimal": originalPrice?.toString() ?? null }, finalPrice: originalPrice, formattedPrice: originalPrice?.toString() });
      }

      const discountedStart = extendsBeforeDiscount ? (() => { const d = new Date(discStart!); d.setUTCHours(0, 0, 0, 0); return d; })() : new Date(item.startDate);
      const discountedEnd = extendsAfterDiscount ? (() => { const d = new Date(discEnd!); d.setUTCHours(0, 0, 0, 0); return d; })() : new Date(item.endDate);
      const discountedFinalPrice = this.applyDiscount(Number(originalPrice), discountInfo.discountPercent);
      dataWithDiscount.push({ ...item, startDate: discountedStart, endDate: discountedEnd, originalPrice, price: { "$numberDecimal": discountedFinalPrice?.toString() ?? null }, finalPrice: discountedFinalPrice, formattedPrice: originalPrice?.toString() });

      if (extendsAfterDiscount) {
        const afterStart = new Date(discEnd!);
        afterStart.setDate(afterStart.getDate() + 1);
        afterStart.setUTCHours(0, 0, 0, 0);
        dataWithDiscount.push({ ...item, startDate: afterStart, endDate: item.endDate, originalPrice, price: { "$numberDecimal": originalPrice?.toString() ?? null }, finalPrice: originalPrice, formattedPrice: originalPrice?.toString() });
      }
    }

    return {
      data: dataWithDiscount,
      defaultPrice,
      discountedDefaultPrice,
      instantDiscount: discountInfo
        ? { discountPercent: discountInfo.discountPercent, setting: discountInfo }
        : null,
    };
  }



  async getPropertyPriceInfo(propertyId: Types.ObjectId) {
    const getDefaultPriceValue = await this.propertyRepository.findOne({
      _id: propertyId,
      status: true,
      deleted: false,
    });
    if (getDefaultPriceValue) {
      const getManagePriceValue =
        await this.propertyManagePriceRespository.getManagePrice(propertyId);
      return {
        data: getManagePriceValue,
        defaultPrice: getDefaultPriceValue?.defaultPrice
          ? getDefaultPriceValue?.defaultPrice
          : null,
      };
    }
    throw new BadRequestException('Property Not Found');
  }

  async createManagingPrice(createManagePriceDto: CreateManagingPriceDto) {
    const { startDate, endDate } = createManagePriceDto;


    const getPropertyId = await this.propertyRepository.getPropertyIdForCM(
      createManagePriceDto?.propertyId,
    );

    if (getPropertyId?._id) {
      const parsedStartDate = new Date(startDate);
      const parsedEndDate = new Date(endDate);

      parsedStartDate.setUTCHours(0, 0, 0, 0);
      parsedEndDate.setUTCHours(0, 0, 0, 0);

      const sortedDates: Date[] = [];
      let currentDate = new Date(parsedStartDate);
      while (currentDate <= parsedEndDate) {
        sortedDates.push(new Date(currentDate));
        currentDate = addDays(currentDate, 1);
        currentDate.setUTCHours(0, 0, 0, 0);
      }

      if (!sortedDates.length) {
        return [];
      }

      const normalizedPrice =
        typeof createManagePriceDto.price === 'number' || typeof createManagePriceDto.price === 'string'
          ? Types.Decimal128.fromString(String(createManagePriceDto.price))
          : createManagePriceDto.price;

      // Group dates into consecutive segments
      const segments: { start: Date; endExclusive: Date; dates: Date[] }[] = [];
      let currentSegment: { start: Date; endExclusive: Date; dates: Date[] } | null = null;

      for (const date of sortedDates) {
        const d = new Date(date);
        d.setUTCHours(0, 0, 0, 0);

        if (!currentSegment) {
          const next = new Date(d);
          next.setDate(next.getDate() + 1);
          next.setUTCHours(0, 0, 0, 0);
          currentSegment = { start: d, endExclusive: next, dates: [d] };
          continue;
        }

        const expectedNext = new Date(currentSegment.endExclusive);
        expectedNext.setUTCHours(0, 0, 0, 0);

        if (d.getTime() === expectedNext.getTime()) {
          currentSegment.dates.push(d);
          const newEnd = new Date(d);
          newEnd.setDate(newEnd.getDate() + 1);
          newEnd.setUTCHours(0, 0, 0, 0);
          currentSegment.endExclusive = newEnd;
        } else {
          segments.push(currentSegment);
          const next = new Date(d);
          next.setDate(next.getDate() + 1);
          next.setUTCHours(0, 0, 0, 0);
          currentSegment = { start: d, endExclusive: next, dates: [d] };
        }
      }
      if (currentSegment) {
        segments.push(currentSegment);
      }

      const segmentToNewPriceMap = new Map<string, any>();

      for (const seg of segments) {
        const segmentEndInclusive = new Date(seg.endExclusive);
        segmentEndInclusive.setDate(segmentEndInclusive.getDate() - 1);
        segmentEndInclusive.setUTCHours(0, 0, 0, 0);
        const blockEndDate = new Date(segmentEndInclusive);
        blockEndDate.setUTCHours(23, 59, 59, 999);

        await this.propertyBlockDateService.checkBlockDateForManagePrice({
          startDate: seg.start,
          endDate: blockEndDate,
          propertyId: getPropertyId._id,
        });

        // Handle overlaps in PropertyManagingPriceDocument
        const existingPrices = await this.propertyManagePriceRespository.find({
          propertyId: getPropertyId._id,
          status: true,
          deleted: false,
          startDate: { $lte: segmentEndInclusive },
          endDate: { $gte: seg.start },
        });

        const rangesToAdd: { startDate: Date; endDate: Date; price: any }[] = [];
        if (existingPrices && existingPrices.length > 0) {
          for (const existingPrice of existingPrices) {
            const existingStart = new Date(existingPrice.startDate);
            existingStart.setUTCHours(0, 0, 0, 0);
            const existingEnd = new Date(existingPrice.endDate);
            existingEnd.setUTCHours(0, 0, 0, 0);

            if (existingStart < seg.start) {
              const preRangeEnd = new Date(seg.start);
              preRangeEnd.setDate(preRangeEnd.getDate() - 1);
              preRangeEnd.setUTCHours(0, 0, 0, 0);
              if (preRangeEnd >= existingStart) {
                rangesToAdd.push({
                  startDate: existingStart,
                  endDate: preRangeEnd,
                  price: existingPrice.price,
                });
              }
            }
            if (existingEnd > segmentEndInclusive) {
              const postRangeStart = new Date(segmentEndInclusive);
              postRangeStart.setDate(postRangeStart.getDate() + 1);
              postRangeStart.setUTCHours(0, 0, 0, 0);
              if (postRangeStart <= existingEnd) {
                rangesToAdd.push({
                  startDate: postRangeStart,
                  endDate: existingEnd,
                  price: existingPrice.price,
                });
              }
            }

            await this.propertyManagePriceRespository.findOneAndUpdate(
              { _id: existingPrice._id },
              { status: false, deleted: true },
            );
          }
        }

        const propertyDoc = await this.propertyRepository.findOne({ _id: getPropertyId._id });
        const existingPropertyPrices = (propertyDoc?.managingPrices || []).filter(
          (mp: any) =>
            mp.status === true &&
            mp.deleted === false &&
            new Date(mp.startDate as any) <= segmentEndInclusive &&
            new Date(mp.endDate as any) >= seg.start,
        );

        const propertyRangesToAdd: any[] = [];
        for (const existingPrice of existingPropertyPrices) {
          const existingStart = new Date(existingPrice.startDate as any);
          existingStart.setUTCHours(0, 0, 0, 0);
          const existingEnd = new Date(existingPrice.endDate as any);
          existingEnd.setUTCHours(0, 0, 0, 0);

          if (existingStart < seg.start) {
            const preRangeEnd = new Date(seg.start);
            preRangeEnd.setDate(preRangeEnd.getDate() - 1);
            preRangeEnd.setUTCHours(0, 0, 0, 0);
            if (preRangeEnd >= existingStart) {
              propertyRangesToAdd.push({
                _id: new ObjectId(),
                status: true,
                deleted: false,
                startDate: existingStart,
                endDate: preRangeEnd,
                price: existingPrice.price,
                propertyId: getPropertyId._id,
                createdAt: new Date(),
                updatedAt: new Date(),
              });
            }
          }
          if (existingEnd > segmentEndInclusive) {
            const postRangeStart = new Date(segmentEndInclusive);
            postRangeStart.setDate(postRangeStart.getDate() + 1);
            postRangeStart.setUTCHours(0, 0, 0, 0);
            if (postRangeStart <= existingEnd) {
              propertyRangesToAdd.push({
                _id: new ObjectId(),
                status: true,
                deleted: false,
                startDate: postRangeStart,
                endDate: existingEnd,
                price: existingPrice.price,
                propertyId: getPropertyId._id,
                createdAt: new Date(),
                updatedAt: new Date(),
              });
            }
          }
        }

        await this.propertyRepository.findOneAndUpdate(
          { _id: getPropertyId._id },
          {
            $pull: {
              managingPrices: {
                status: true,
                deleted: false,
                startDate: { $lte: segmentEndInclusive },
                endDate: { $gte: seg.start },
              },
            },
          },
        );

        const overlappingManager = await this.propertyManagePriceRespository.find({
          propertyId: getPropertyId._id,
          status: true,
          deleted: false,
          startDate: { $lte: segmentEndInclusive },
          endDate: { $gte: seg.start },
        });

        const managerRemainders: { startDate: Date; endDate: Date; price: any }[] = [];
        if (overlappingManager && overlappingManager.length > 0) {
          for (const mp of overlappingManager) {
            const eStart = new Date(mp.startDate);
            eStart.setUTCHours(0, 0, 0, 0);
            const eEnd = new Date(mp.endDate);
            eEnd.setUTCHours(0, 0, 0, 0);

            if (eStart < seg.start) {
              const preRangeEnd = new Date(seg.start);
              preRangeEnd.setDate(preRangeEnd.getDate() - 1);
              preRangeEnd.setUTCHours(0, 0, 0, 0);
              if (preRangeEnd >= eStart) {
                managerRemainders.push({
                  startDate: eStart,
                  endDate: preRangeEnd,
                  price: mp.price,
                });
              }
            }
            if (eEnd > segmentEndInclusive) {
              const postRangeStart = new Date(segmentEndInclusive);
              postRangeStart.setDate(postRangeStart.getDate() + 1);
              postRangeStart.setUTCHours(0, 0, 0, 0);
              if (postRangeStart <= eEnd) {
                managerRemainders.push({
                  startDate: postRangeStart,
                  endDate: eEnd,
                  price: mp.price,
                });
              }
            }

            await this.propertyManagePriceRespository.findOneAndUpdate(
              { _id: mp._id },
              { status: false, deleted: true },
            );
          }
        }

        const newPrice = await this.propertyManagePriceRespository.createManagePrice(
          seg.start,
          segmentEndInclusive,
          normalizedPrice,
          getPropertyId._id,
        );

        for (const rangeToAdd of rangesToAdd) {
          const priceForCreate =
            typeof rangeToAdd.price === 'number' || typeof rangeToAdd.price === 'string'
              ? Types.Decimal128.fromString(String(rangeToAdd.price))
              : rangeToAdd.price;
          await this.propertyManagePriceRespository.createManagePrice(
            rangeToAdd.startDate,
            rangeToAdd.endDate,
            priceForCreate,
            getPropertyId._id,
          );
        }

        for (const rem of managerRemainders) {
          const remPrice =
            typeof rem.price === 'number' || typeof rem.price === 'string'
              ? Types.Decimal128.fromString(String(rem.price))
              : rem.price;
          await this.propertyManagePriceRespository.createManagePrice(
            rem.startDate,
            rem.endDate,
            remPrice,
            getPropertyId._id,
          );
        }

        const allPropertyRanges = [
          {
            _id: new ObjectId(),
            status: true,
            deleted: false,
            price: normalizedPrice,
            startDate: new Date(seg.start),
            endDate: new Date(segmentEndInclusive),
            propertyId: getPropertyId._id,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          ...propertyRangesToAdd,
        ];

        if (allPropertyRanges.length > 0) {
          await this.propertyRepository.findOneAndUpdate(
            { _id: getPropertyId._id },
            { $push: { managingPrices: { $each: allPropertyRanges } } },
          );
        }

        segmentToNewPriceMap.set(`${seg.start.getTime()}_${seg.endExclusive.getTime()}`, newPrice);
      }

      const aggregatedResponse: any[] = [];
      for (const seg of segments) {
        const segmentEndInclusive = new Date(seg.endExclusive);
        segmentEndInclusive.setDate(segmentEndInclusive.getDate() - 1);
        segmentEndInclusive.setUTCHours(0, 0, 0, 0);

        const np = segmentToNewPriceMap.get(`${seg.start.getTime()}_${seg.endExclusive.getTime()}`);

        aggregatedResponse.push({
          _id: np?._id,
          propertyId: np?.propertyId ?? getPropertyId._id,
          price: np?.price ?? normalizedPrice,
          startDate: np?.startDate ?? seg.start,
          endDate: np?.endDate ?? segmentEndInclusive,
          status: np?.status ?? true,
          deleted: np?.deleted ?? false,
          createdAt: np?.createdAt ?? new Date(),
          updatedAt: np?.updatedAt ?? new Date(),
          formattedPrice:
            np?.price != null
              ? (typeof np.price === 'number'
                ? np.price.toString()
                : np.price?.toString?.() ?? null)
              : normalizedPrice
                ? normalizedPrice.toString()
                : null,
        });
      }

      await this.syncPriceWithChannex(getPropertyId._id, normalizedPrice, sortedDates);

      // Async Activity Logging
      this.eventEmitter.emit('property.activity', {
        propertyId: getPropertyId._id,
        eventType: PropertyActivityEventType.PRICING_UPDATED,
        source: PropertyActivitySource.HOST, // Usually host driven
        changes: {
          startDate: createManagePriceDto.startDate,
          endDate: createManagePriceDto.endDate,
          price: normalizedPrice,
          formattedPrice: normalizedPrice?.toString()
        },
        description: `Price updated to ${normalizedPrice?.toString()} for range`
      });

      return aggregatedResponse;

      // const createdPrices = await Promise.all(
      //   dates.map(async (date) => {
      //     const dateUTC = new Date(date);
      //     dateUTC.setUTCHours(0, 0, 0, 0);

      //     const existingPrice = await this.propertyManagePriceRespository.findOne({
      //       startDate: { $gte: dateUTC, $lt: addDays(dateUTC, 1) },
      //       propertyId: createManagePriceDto?.propertyId,
      //       status: true,s
      //       deleted: false,
      //     });

      //     if (existingPrice) {
      //       const managePriceUpdate = await this.propertyManagePriceRespository.findOneAndUpdate(
      //         {
      //           _id: existingPrice?._id,
      //         },
      //         {
      //           price: createManagePriceDto.price,
      //           startDate: dateUTC,
      //           endDate: dateUTC,
      //         },
      //       );
      //       return {
      //         ...managePriceUpdate,
      //         formattedPrice: createManagePriceDto.price
      //           ? createManagePriceDto.price.toString()
      //           : null,
      //       };
      //     } else {
      //       return await this.propertyManagePriceRespository.createManagingPrice({
      //         startDate: dateUTC,
      //         endDate: dateUTC,
      //         price: createManagePriceDto.price,
      //         propertyId: createManagePriceDto?.propertyId,
      //       });
      //     }

      //     return await this.propertyManagePriceRespository.createManagingPrice({
      //       startDate: dateUTC,
      //       endDate: dateUTC,
      //       price: createManagePriceDto.price,
      //       propertyId: createManagePriceDto?.propertyId,
      //     });
      //   }),
      // );

      // return createdPrices;
    }
    throw new BadRequestException('Property not found so price not updated');
  }

  async createManagingPriceChannex(createManagePriceDto: CreateManagingPriceDto) {
    const session = await this.connection.startSession();
    session.startTransaction();

    try {
      const propertyId = new Types.ObjectId(createManagePriceDto.propertyId);

      // 1. Normalize Input Dates
      const newStart = this.toUtcMidnight(createManagePriceDto.startDate);
      const newEnd = this.toUtcMidnight(createManagePriceDto.endDate);

      // Normalize Price
      const priceValue = createManagePriceDto.price;
      const normalizedPrice =
        typeof priceValue === 'number' || typeof priceValue === 'string'
          ? Types.Decimal128.fromString(String(priceValue))
          : priceValue;

      // 2. Validate Blocked Dates
      // We check the specific end of the block (23:59:59) as per original logic
      const blockCheckEnd = new Date(newEnd);
      blockCheckEnd.setUTCHours(23, 59, 59, 999);

      await this.propertyBlockDateService.checkBlockDateForManagePrice({
        startDate: newStart,
        endDate: blockCheckEnd,
        propertyId: propertyId,
      });

      // 3. Find Overlapping Prices (The "Soft Delete" Candidates)
      // We look for any price that starts before our end AND ends after our start
      const overlapQuery = {
        propertyId: propertyId,
        status: true,
        deleted: false,
        startDate: { $lte: newEnd },
        endDate: { $gte: newStart },
      };

      const overlappingPrices = await this.propertyManagePriceModel
        .find(overlapQuery)
        .session(session)
        .exec();

      // 4. Calculate Remainders
      // If an existing price is wider than our new range, we need to re-create the parts we cut off.
      const priceWrites: any[] = []; // For propertyManagePriceRespository
      const embeddedWrites: any[] = []; // For propertyRepository.managingPrices

      // A. Logic to soft-delete ALL overlaps
      if (overlappingPrices.length > 0) {
        const idsToDelete = overlappingPrices.map((p) => p._id);

        // Add delete operation to bulk
        priceWrites.push({
          updateMany: {
            filter: { _id: { $in: idsToDelete } },
            update: { $set: { status: false, deleted: true } },
          },
        });

        // B. Logic to create remainders
        for (const oldPrice of overlappingPrices) {
          const oldStart = this.toUtcMidnight(oldPrice.startDate);
          const oldEnd = this.toUtcMidnight(oldPrice.endDate);

          // Left Remainder: Old range started before new range
          if (oldStart < newStart) {
            const leftEnd = new Date(newStart);
            leftEnd.setDate(leftEnd.getDate() - 1);

            const remainderDoc = {
              propertyId,
              price: oldPrice.price,
              startDate: oldStart,
              endDate: leftEnd,
              status: true,
              deleted: false,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            priceWrites.push({ insertOne: { document: remainderDoc } });
            embeddedWrites.push(remainderDoc); // Save for embedded array later
          }

          // Right Remainder: Old range ends after new range
          if (oldEnd > newEnd) {
            const rightStart = new Date(newEnd);
            rightStart.setDate(rightStart.getDate() + 1);

            const remainderDoc = {
              propertyId,
              price: oldPrice.price,
              startDate: rightStart,
              endDate: oldEnd,
              status: true,
              deleted: false,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            priceWrites.push({ insertOne: { document: remainderDoc } });
            embeddedWrites.push(remainderDoc);
          }
        }
      }

      // 5. Insert The New Price
      const newPriceDoc = {
        propertyId,
        price: normalizedPrice,
        startDate: newStart,
        endDate: newEnd,
        status: true,
        deleted: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      priceWrites.push({ insertOne: { document: newPriceDoc } });
      embeddedWrites.push(newPriceDoc);

      // 6. Execute Bulk Writes for ManagePrice Collection
      if (priceWrites.length > 0) {
        await this.propertyManagePriceModel.bulkWrite(priceWrites, { session });
      }

      // 7. Handle the Embedded Array in Property Document
      // Strategy: Pull ALL overlaps from the array, then Push the calculated remainders + new price.

      await this.propertyModel.updateOne(
        { _id: propertyId },
        {
          $pull: {
            managingPrices: {
              status: true,
              deleted: false,
              startDate: { $lte: newEnd },
              endDate: { $gte: newStart },
            } as any,
          },
        },
        { session },
      );

      if (embeddedWrites.length > 0) {
        // Add _id to embedded docs before pushing
        const docsWithIds = embeddedWrites.map(d => ({ ...d, _id: new ObjectId() }));

        await this.propertyModel.updateOne(
          { _id: propertyId },
          {
            $push: {
              managingPrices: { $each: docsWithIds },
            },
          },
          { session },
        );
      }

      await session.commitTransaction();

      // Async Activity Logging (after commit)
      this.eventEmitter.emit('property.activity', {
        propertyId: propertyId,
        eventType: PropertyActivityEventType.PRICING_UPDATED,
        source: PropertyActivitySource.CHANNEL_MANAGER,
        changes: {
          startDate: newStart,
          endDate: newEnd,
          price: normalizedPrice,
          formattedPrice: normalizedPrice?.toString()
        },
        description: `Price updated by Channel Manager to ${normalizedPrice?.toString()}`
      });

      return [newPriceDoc];

    } catch (error) {
      await session.abortTransaction();
      console.error('Transaction aborted:', error);
      throw new InternalServerErrorException('Failed to manage price: ' + error.message);
    } finally {
      session.endSession();
    }
  }


  // New UI Changes API
  //   async createManagePricing(createPropertyManagePriceDto: CreatePropertyManagePriceDto) {
  //   const { price, dates, propertySerialId } = createPropertyManagePriceDto;


  //   const property = await this.propertyRepository.getPropertyId({
  //     propertySerialId: propertySerialId,
  //   });

  //   if (!property?._id) {
  //     throw new BadRequestException('Property not found so price not updated');
  //   }

  //   const sortedDates = dates
  //     .map((date) => {
  //       const d = new Date(date);
  //       d.setUTCHours(0, 0, 0, 0);
  //       return d;
  //     })
  //     .sort((a, b) => a.getTime() - b.getTime());

  //   const normalizedDates: Date[] = [];
  //   for (const date of sortedDates) {
  //     if (normalizedDates.length === 0) {
  //       normalizedDates.push(new Date(date));
  //       continue;
  //     }
  //     console.log("Date",date);

  //     const prev = normalizedDates[normalizedDates.length - 1];
  //     const prevTime = prev.getTime();
  //     const currTime = date.getTime();

  //     if (currTime === prevTime) {
  //       continue; // skip duplicates
  //     }

  //     let nextTime = prevTime + 24 * 60 * 60 * 1000;
  //     while (nextTime < currTime) {
  //       const filler = new Date(nextTime);
  //       filler.setUTCHours(0, 0, 0, 0);
  //       normalizedDates.push(filler);
  //       nextTime += 24 * 60 * 60 * 1000;
  //     }

  //     normalizedDates.push(new Date(currTime));
  //   }

  //   const createdPrices = [];

  //   // Group dates into consecutive segments: e.g., [11,12,13] and [15,16,17]
  //   const segments: { start: Date; endExclusive: Date; dates: Date[] }[] = [];
  //   let currentSegment: { start: Date; endExclusive: Date; dates: Date[] } | null = null;

  //   for (let i = 0; i < normalizedDates.length; i++) {
  //     const d = normalizedDates[i];
  //     if (!currentSegment) {
  //       const next = new Date(d);
  //       next.setDate(next.getDate() + 1);
  //       next.setUTCHours(0, 0, 0, 0);
  //       currentSegment = { start: d, endExclusive: next, dates: [d] };
  //       continue;
  //     }
  //     const prevDay = new Date(currentSegment.endExclusive);
  //     prevDay.setDate(prevDay.getDate() - 1);
  //     prevDay.setUTCHours(0, 0, 0, 0);

  //     const expectedNext = new Date(prevDay);
  //     expectedNext.setDate(expectedNext.getDate() + 1);
  //     expectedNext.setUTCHours(0, 0, 0, 0);

  //     if (d.getTime() === expectedNext.getTime()) {
  //       // extend current segment
  //       currentSegment.dates.push(d);
  //       const newEnd = new Date(d);
  //       newEnd.setDate(newEnd.getDate() + 1);
  //       newEnd.setUTCHours(0, 0, 0, 0);
  //       currentSegment.endExclusive = newEnd;
  //     } else {
  //       segments.push(currentSegment);
  //       const next = new Date(d);
  //       next.setDate(next.getDate() + 1);
  //       next.setUTCHours(0, 0, 0, 0);
  //       currentSegment = { start: d, endExclusive: next, dates: [d] };
  //     }
  //   }
  //   if (currentSegment) segments.push(currentSegment);

  //   // For each segment, apply overlap handling and create records
  //   const segmentToNewPriceMap = new Map<string, any>();

  //   for (const seg of segments) {
  //     const segmentEndInclusive = new Date(seg.endExclusive);
  //     segmentEndInclusive.setDate(segmentEndInclusive.getDate() - 1);
  //     segmentEndInclusive.setUTCHours(0, 0, 0, 0);
  //     const blockEndDate = new Date(segmentEndInclusive);
  //     blockEndDate.setUTCHours(23, 59, 59, 999);

  //     // Block-date check per segment
  //     await this.propertyBlockDateService.checkBlockDateForManagePrice({
  //       startDate: seg.start,
  //       endDate: blockEndDate,
  //       propertyId: property?._id,
  //     });

  //     // Overlaps in PropertyManagingPriceDocument
  //     const existingPrices = await this.propertyManagePriceRespository.find({
  //       propertyId: property._id,
  //       status: true,
  //       deleted: false,
  //       startDate: { $lte: segmentEndInclusive },
  //       endDate: { $gte: seg.start },
  //     });

  //     const rangesToAdd = [] as { startDate: Date; endDate: Date; price: any }[];
  //     if (existingPrices && existingPrices.length > 0) {
  //       for (const existingPrice of existingPrices) {
  //         const existingStart = new Date(existingPrice.startDate);
  //         existingStart.setUTCHours(0, 0, 0, 0);
  //         const existingEnd = new Date(existingPrice.endDate);
  //         existingEnd.setUTCHours(0, 0, 0, 0);

  //         if (existingStart < seg.start) {
  //           const preRangeEnd = new Date(seg.start);
  //           preRangeEnd.setDate(preRangeEnd.getDate() - 1);
  //           preRangeEnd.setUTCHours(0, 0, 0, 0);
  //           if (preRangeEnd >= existingStart) {
  //             rangesToAdd.push({
  //               startDate: existingStart,
  //               endDate: preRangeEnd,
  //               price: existingPrice.price,
  //             });
  //           }
  //         }
  //         if (existingEnd > segmentEndInclusive) {
  //           const postRangeStart = new Date(segmentEndInclusive);
  //           postRangeStart.setDate(postRangeStart.getDate() + 1);
  //           postRangeStart.setUTCHours(0, 0, 0, 0);
  //           if (postRangeStart <= existingEnd) {
  //             rangesToAdd.push({
  //               startDate: postRangeStart,
  //               endDate: existingEnd,
  //               price: existingPrice.price,
  //             });
  //           }
  //         }

  //         await this.propertyManagePriceRespository.findOneAndUpdate(
  //           { _id: existingPrice._id },
  //           { deleted: true },
  //         );
  //       }
  //     }

  //     // Overlaps in property.managingPrices
  //     const propertyDoc = await this.propertyRepository.findOne({ _id: property._id });
  //     const existingPropertyPrices = (propertyDoc?.managingPrices || []).filter(
  //       (mp: any) =>
  //         mp.status === true &&
  //         mp.deleted === false &&
  //         new Date(mp.startDate as any) <= segmentEndInclusive &&
  //         new Date(mp.endDate as any) >= seg.start,
  //     );

  //     const propertyRangesToAdd = [] as any[];
  //     for (const existingPrice of existingPropertyPrices) {
  //       const existingStart = new Date(existingPrice.startDate as any);
  //       existingStart.setUTCHours(0, 0, 0, 0);
  //       const existingEnd = new Date(existingPrice.endDate as any);
  //       existingEnd.setUTCHours(0, 0, 0, 0);

  //       if (existingStart < seg.start) {
  //         const preRangeEnd = new Date(seg.start);
  //         preRangeEnd.setDate(preRangeEnd.getDate() - 1);
  //         preRangeEnd.setUTCHours(0, 0, 0, 0);
  //         if (preRangeEnd >= existingStart) {
  //           propertyRangesToAdd.push({
  //             _id: new ObjectId(),
  //             status: true,
  //             deleted: false,
  //             startDate: existingStart,
  //             endDate: preRangeEnd,
  //             price: existingPrice.price,
  //             propertyId: property._id,
  //             createdAt: new Date(),
  //             updatedAt: new Date(),
  //           });
  //         }
  //       }
  //       if (existingEnd > segmentEndInclusive) {
  //         const postRangeStart = new Date(segmentEndInclusive);
  //         postRangeStart.setDate(postRangeStart.getDate() + 1);
  //         postRangeStart.setUTCHours(0, 0, 0, 0);
  //         if (postRangeStart <= existingEnd) {
  //           propertyRangesToAdd.push({
  //             _id: new ObjectId(),
  //             status: true,
  //             deleted: false,
  //             startDate: postRangeStart,
  //             endDate: existingEnd,
  //             price: existingPrice.price,
  //             propertyId: property._id,
  //             createdAt: new Date(),
  //             updatedAt: new Date(),
  //           });
  //         }
  //       }
  //     }
  //     await this.propertyRepository.findOneAndUpdate(
  //       { _id: property._id },
  //       {
  //         $pull: {
  //           managingPrices: {
  //             status: true,
  //             deleted: false,
  //             startDate: { $lte: segmentEndInclusive },
  //             endDate: { $gte: seg.start },
  //           },
  //         },
  //       },
  //     );

  //     // Create new segment price, and reinsert split remainders
  //     const newPrice = await this.propertyManagePriceRespository.createManagePrice(
  //       seg.start,
  //       segmentEndInclusive,
  //       price,
  //       property._id,
  //     );

  //     for (const rangeToAdd of rangesToAdd) {
  //       const priceForCreate =
  //         typeof rangeToAdd.price === 'number'
  //           ? Types.Decimal128.fromString(String(rangeToAdd.price))
  //           : rangeToAdd.price;
  //       await this.propertyManagePriceRespository.createManagePrice(
  //         rangeToAdd.startDate,
  //         rangeToAdd.endDate,
  //         priceForCreate,
  //         property._id,
  //       );

  //     }

  //     const allPropertyRanges = [
  //       {
  //         _id: new ObjectId(),
  //         status: true,
  //         deleted: false,
  //         price: price,
  //         startDate: seg.start,
  //         endDate: segmentEndInclusive,
  //         propertyId: property._id,
  //         createdAt: new Date(),
  //         updatedAt: new Date(),
  //       },
  //       ...propertyRangesToAdd,
  //     ];

  //     if (allPropertyRanges.length > 0) {
  //       await this.propertyRepository.findOneAndUpdate(
  //         { _id: property._id },
  //         { $push: { managingPrices: { $each: allPropertyRanges } } },
  //       );
  //     }

  //     // Keep mapping for response assembly
  //     segmentToNewPriceMap.set(`${seg.start.getTime()}_${seg.endExclusive.getTime()}`, newPrice);
  //   }

  //   // Build response per segment so contiguous ranges are represented as single records
  //   for (const seg of segments) {
  //     const segmentEndInclusive = new Date(seg.endExclusive);
  //     segmentEndInclusive.setDate(segmentEndInclusive.getDate() - 1);
  //     segmentEndInclusive.setUTCHours(0, 0, 0, 0);

  //     const np = segmentToNewPriceMap.get(`${seg.start.getTime()}_${seg.endExclusive.getTime()}`);

  //     createdPrices.push({
  //       _id: np?._id,
  //       propertyId: np?.propertyId ?? property._id,
  //       price: np?.price ?? price,
  //       startDate: np?.startDate ?? seg.start,
  //       endDate: np?.endDate ?? segmentEndInclusive,
  //       status: np?.status ?? true,
  //       deleted: np?.deleted ?? false,
  //       createdAt: np?.createdAt ?? new Date(),
  //       updatedAt: np?.updatedAt ?? new Date(),
  //       formattedPrice:
  //         np?.price != null
  //           ? (typeof np.price === 'number' ? np.price.toString() : np.price?.toString?.() ?? null)
  //           : price
  //           ? price.toString()
  //           : null,
  //     });
  //   }

  //   const mergedCreatedPrices: any[] = [];
  //   for (const entry of createdPrices.sort(
  //     (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
  //   )) {
  //     if (!mergedCreatedPrices.length) {
  //       mergedCreatedPrices.push(entry);
  //       continue;
  //     }

  //     const last = mergedCreatedPrices[mergedCreatedPrices.length - 1];
  //     const lastEnd = new Date(last.endDate);
  //     lastEnd.setUTCHours(0, 0, 0, 0);
  //     const expectedNextDay = new Date(lastEnd);
  //     expectedNextDay.setDate(expectedNextDay.getDate() + 1);
  //     expectedNextDay.setUTCHours(0, 0, 0, 0);

  //     const currentStart = new Date(entry.startDate);
  //     currentStart.setUTCHours(0, 0, 0, 0);

  //     if (
  //       currentStart.getTime() === expectedNextDay.getTime() &&
  //       String(last.price) === String(entry.price) &&
  //       String(last.propertyId) === String(entry.propertyId)
  //     ) {
  //       last.endDate = new Date(entry.endDate);
  //       last.updatedAt = entry.updatedAt;
  //       last.formattedPrice = entry.formattedPrice;
  //     } else {
  //       mergedCreatedPrices.push(entry);
  //     }
  //   }

  //   await this.syncPriceWithChannex(property._id, price, sortedDates);

  //   return mergedCreatedPrices;
  // }

  async createManagePricing(createPropertyManagePriceDto: CreatePropertyManagePriceDto, user?: UserDocument) {
    const { price, dates, propertySerialId } = createPropertyManagePriceDto;

    const property = await this.propertyRepository.getPropertyId({
      propertySerialId: propertySerialId,
    });

    if (!property?._id) {
      throw new BadRequestException('Property not found so price not updated');
    }

    const sortedDates = dates
      .map((date) => {
        const d = new Date(date);
        d.setUTCHours(0, 0, 0, 0);
        return d;
      })
      .sort((a, b) => a.getTime() - b.getTime());

    // Remove duplicates only - NO gap filling
    const normalizedDates: Date[] = [];
    const seen = new Set<number>();

    for (const date of sortedDates) {
      const timestamp = date.getTime();
      if (!seen.has(timestamp)) {
        seen.add(timestamp);
        normalizedDates.push(new Date(date));
      }
    }

    const createdPrices = [];

    // Group dates into consecutive segments: e.g., [11,12,13] and [15,16,17]
    const segments: { start: Date; endExclusive: Date; dates: Date[] }[] = [];
    let currentSegment: { start: Date; endExclusive: Date; dates: Date[] } | null = null;

    for (let i = 0; i < normalizedDates.length; i++) {
      const d = normalizedDates[i];
      if (!currentSegment) {
        const next = new Date(d);
        next.setDate(next.getDate() + 1);
        next.setUTCHours(0, 0, 0, 0);
        currentSegment = { start: d, endExclusive: next, dates: [d] };
        continue;
      }
      const prevDay = new Date(currentSegment.endExclusive);
      prevDay.setDate(prevDay.getDate() - 1);
      prevDay.setUTCHours(0, 0, 0, 0);

      const expectedNext = new Date(prevDay);
      expectedNext.setDate(expectedNext.getDate() + 1);
      expectedNext.setUTCHours(0, 0, 0, 0);

      if (d.getTime() === expectedNext.getTime()) {
        // extend current segment
        currentSegment.dates.push(d);
        const newEnd = new Date(d);
        newEnd.setDate(newEnd.getDate() + 1);
        newEnd.setUTCHours(0, 0, 0, 0);
        currentSegment.endExclusive = newEnd;
      } else {
        segments.push(currentSegment);
        const next = new Date(d);
        next.setDate(next.getDate() + 1);
        next.setUTCHours(0, 0, 0, 0);
        currentSegment = { start: d, endExclusive: next, dates: [d] };
      }
    }
    if (currentSegment) segments.push(currentSegment);

    // For each segment, apply overlap handling and create records
    const segmentToNewPriceMap = new Map<string, any>();

    for (const seg of segments) {
      const segmentEndInclusive = new Date(seg.endExclusive);
      segmentEndInclusive.setDate(segmentEndInclusive.getDate() - 1);
      segmentEndInclusive.setUTCHours(0, 0, 0, 0);
      const blockEndDate = new Date(segmentEndInclusive);
      blockEndDate.setUTCHours(23, 59, 59, 999);

      // Block-date check per segment
      await this.propertyBlockDateService.checkBlockDateForManagePrice({
        startDate: seg.start,
        endDate: blockEndDate,
        propertyId: property?._id,
      });

      // Overlaps in PropertyManagingPriceDocument
      const existingPrices = await this.propertyManagePriceRespository.find({
        propertyId: property._id,
        status: true,
        deleted: false,
        startDate: { $lte: segmentEndInclusive },
        endDate: { $gte: seg.start },
      });

      const rangesToAdd = [] as { startDate: Date; endDate: Date; price: any }[];
      if (existingPrices && existingPrices.length > 0) {
        for (const existingPrice of existingPrices) {
          const existingStart = new Date(existingPrice.startDate);
          existingStart.setUTCHours(0, 0, 0, 0);
          const existingEnd = new Date(existingPrice.endDate);
          existingEnd.setUTCHours(0, 0, 0, 0);

          if (existingStart < seg.start) {
            const preRangeEnd = new Date(seg.start);
            preRangeEnd.setDate(preRangeEnd.getDate() - 1);
            preRangeEnd.setUTCHours(0, 0, 0, 0);
            if (preRangeEnd >= existingStart) {
              rangesToAdd.push({
                startDate: existingStart,
                endDate: preRangeEnd,
                price: existingPrice.price,
              });
            }
          }
          if (existingEnd > segmentEndInclusive) {
            const postRangeStart = new Date(segmentEndInclusive);
            postRangeStart.setDate(postRangeStart.getDate() + 1);
            postRangeStart.setUTCHours(0, 0, 0, 0);
            if (postRangeStart <= existingEnd) {
              rangesToAdd.push({
                startDate: postRangeStart,
                endDate: existingEnd,
                price: existingPrice.price,
              });
            }
          }

          await this.propertyManagePriceRespository.findOneAndUpdate(
            { _id: existingPrice._id },
            { deleted: true },
          );
        }
      }

      // Overlaps in property.managingPrices
      const propertyDoc = await this.propertyRepository.findOne({ _id: property._id });
      const existingPropertyPrices = (propertyDoc?.managingPrices || []).filter(
        (mp: any) =>
          mp.status === true &&
          mp.deleted === false &&
          new Date(mp.startDate as any) <= segmentEndInclusive &&
          new Date(mp.endDate as any) >= seg.start,
      );

      const propertyRangesToAdd = [] as any[];
      for (const existingPrice of existingPropertyPrices) {
        const existingStart = new Date(existingPrice.startDate as any);
        existingStart.setUTCHours(0, 0, 0, 0);
        const existingEnd = new Date(existingPrice.endDate as any);
        existingEnd.setUTCHours(0, 0, 0, 0);

        if (existingStart < seg.start) {
          const preRangeEnd = new Date(seg.start);
          preRangeEnd.setDate(preRangeEnd.getDate() - 1);
          preRangeEnd.setUTCHours(0, 0, 0, 0);
          if (preRangeEnd >= existingStart) {
            propertyRangesToAdd.push({
              _id: new ObjectId(),
              status: true,
              deleted: false,
              startDate: existingStart,
              endDate: preRangeEnd,
              price: existingPrice.price,
              propertyId: property._id,
              createdAt: new Date(),
              updatedAt: new Date(),
            });
          }
        }
        if (existingEnd > segmentEndInclusive) {
          const postRangeStart = new Date(segmentEndInclusive);
          postRangeStart.setDate(postRangeStart.getDate() + 1);
          postRangeStart.setUTCHours(0, 0, 0, 0);
          if (postRangeStart <= existingEnd) {
            propertyRangesToAdd.push({
              _id: new ObjectId(),
              status: true,
              deleted: false,
              startDate: postRangeStart,
              endDate: existingEnd,
              price: existingPrice.price,
              propertyId: property._id,
              createdAt: new Date(),
              updatedAt: new Date(),
            });
          }
        }
      }
      await this.propertyRepository.findOneAndUpdate(
        { _id: property._id },
        {
          $pull: {
            managingPrices: {
              status: true,
              deleted: false,
              startDate: { $lte: segmentEndInclusive },
              endDate: { $gte: seg.start },
            },
          },
        },
      );

      // Create new segment price, and reinsert split remainders
      const newPrice = await this.propertyManagePriceRespository.createManagePrice(
        seg.start,
        segmentEndInclusive,
        price,
        property._id,
      );

      for (const rangeToAdd of rangesToAdd) {
        const priceForCreate =
          typeof rangeToAdd.price === 'number'
            ? Types.Decimal128.fromString(String(rangeToAdd.price))
            : rangeToAdd.price;
        await this.propertyManagePriceRespository.createManagePrice(
          rangeToAdd.startDate,
          rangeToAdd.endDate,
          priceForCreate,
          property._id,
        );
      }

      const allPropertyRanges = [
        {
          _id: new ObjectId(),
          status: true,
          deleted: false,
          price: price,
          startDate: seg.start,
          endDate: segmentEndInclusive,
          propertyId: property._id,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        ...propertyRangesToAdd,
      ];

      if (allPropertyRanges.length > 0) {
        await this.propertyRepository.findOneAndUpdate(
          { _id: property._id },
          { $push: { managingPrices: { $each: allPropertyRanges } } },
        );
      }

      // Keep mapping for response assembly
      segmentToNewPriceMap.set(`${seg.start.getTime()}_${seg.endExclusive.getTime()}`, newPrice);
    }

    // Build response per segment so contiguous ranges are represented as single records
    for (const seg of segments) {
      const segmentEndInclusive = new Date(seg.endExclusive);
      segmentEndInclusive.setDate(segmentEndInclusive.getDate() - 1);
      segmentEndInclusive.setUTCHours(0, 0, 0, 0);

      const np = segmentToNewPriceMap.get(`${seg.start.getTime()}_${seg.endExclusive.getTime()}`);

      createdPrices.push({
        _id: np?._id,
        propertyId: np?.propertyId ?? property._id,
        price: np?.price ?? price,
        startDate: np?.startDate ?? seg.start,
        endDate: np?.endDate ?? segmentEndInclusive,
        status: np?.status ?? true,
        deleted: np?.deleted ?? false,
        createdAt: np?.createdAt ?? new Date(),
        updatedAt: np?.updatedAt ?? new Date(),
        formattedPrice:
          np?.price != null
            ? (typeof np.price === 'number' ? np.price.toString() : np.price?.toString?.() ?? null)
            : price
              ? price.toString()
              : null,
      });
    }

    const mergedCreatedPrices: any[] = [];
    for (const entry of createdPrices.sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
    )) {
      if (!mergedCreatedPrices.length) {
        mergedCreatedPrices.push(entry);
        continue;
      }

      const last = mergedCreatedPrices[mergedCreatedPrices.length - 1];
      const lastEnd = new Date(last.endDate);
      lastEnd.setUTCHours(0, 0, 0, 0);
      const expectedNextDay = new Date(lastEnd);
      expectedNextDay.setDate(expectedNextDay.getDate() + 1);
      expectedNextDay.setUTCHours(0, 0, 0, 0);

      const currentStart = new Date(entry.startDate);
      currentStart.setUTCHours(0, 0, 0, 0);

      if (
        currentStart.getTime() === expectedNextDay.getTime() &&
        String(last.price) === String(entry.price) &&
        String(last.propertyId) === String(entry.propertyId)
      ) {
        last.endDate = new Date(entry.endDate);
        last.updatedAt = entry.updatedAt;
        last.formattedPrice = entry.formattedPrice;
      } else {
        mergedCreatedPrices.push(entry);
      }
    }

    // Async Activity Logging
    let logUser = undefined;
    let source = PropertyActivitySource.HOST;

    if (user) {
      logUser = {
        userId: user._id,
        name: user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : undefined,
        email: user.email,
        phone: user.phone,
        role: user.userSubType
      };
      source = user.isAdmin ? PropertyActivitySource.ADMIN : PropertyActivitySource.HOST;
    }

    this.eventEmitter.emit('property.activity', {
      propertyId: property._id,
      user: logUser,
      eventType: PropertyActivityEventType.PRICING_UPDATED,
      source: source,
      changes: {
        lastPrice: property.price,
        dates: dates,
        price: price,
        formattedPrice: price?.toString()
      },
      description: `Price updated to ${price?.toString()} for ${dates.length} dates`
    });

    await this.syncPriceWithChannex(property._id, price, sortedDates);

    return mergedCreatedPrices;
  }

  async getPropertyPriceForCM(propertyId: Types.ObjectId) {
    return await this.propertyManagePriceRespository.getPropertyPriceForCM(propertyId);
  }

  async updatePriceByPercentage(updatePriceByPercentageDto: UpdatePriceByPercentageDto, user?: UserDocument) {
    const { fromDate, toDate, selectedDays, type, value, propertyIds } = updatePriceByPercentageDto;
    let propertyIdsList = propertyIds;



    if (propertyIds.length === 0 || propertyIds.length < 0) {
      const data = await this.propertyRepository.getPropertyOccupancyList(
        updatePriceByPercentageDto.filter as GetPropertyOccupancyDto,
        user
      );
      propertyIdsList = data.data.map((el: any) => el._id);
    }

    const datesList = [];
    let currentDate = dayjs(fromDate);
    const endDate = dayjs(toDate);

    while (currentDate.isSame(endDate) || currentDate.isBefore(endDate)) {
      if (selectedDays.includes(currentDate.format('dddd').toLowerCase())) {
        datesList.push(currentDate.format('YYYY-MM-DD'));
      }
      currentDate = currentDate.add(1, 'day');
    }

    const getPropertyPrices = async (id: string) => {
      const { hasNullPrice, price } =
        await this.propertyManagePriceRespository.getPropertyPriceList(
          id,
          typeof fromDate === 'string' ? fromDate : fromDate.toISOString().split('T')[0],
          typeof toDate === 'string' ? toDate : toDate.toISOString().split('T')[0]
        );

      const data = {
        propertyId: id,
        priceList: [],
      };

      let basePrice = 0;

      if (hasNullPrice) {
        basePrice = await this.propertyRepository.getPropertyBasePrice(new ObjectId(id));
      }

      // CRITICAL: Only process dates that are in datesList (selected days)
      // This ensures only Monday-Thursday (or whatever days selected) get updated
      datesList.forEach((selectedDate) => {
        // Get the price for this specific date
        let priceForDate = price[selectedDate];

        // If no price exists for this date, use base price
        if (priceForDate === null || priceForDate === undefined) {
          priceForDate = basePrice;
        }

        // Apply percentage change
        if (type === 'increaseBy') {
          priceForDate = Math.max(priceForDate + priceForDate * (value / 100), 0);
        }

        if (type === 'decreaseBy') {
          priceForDate = Math.max(priceForDate - priceForDate * (value / 100), 0);
        }

        // Add to price list
        data.priceList.push({
          date: selectedDate,
          price: Math.floor(priceForDate || 0) || priceForDate,
        });
      });

      return data;
    };

    const propertyPrices = await Promise.all(
      propertyIdsList.map(async (id) => {
        return await getPropertyPrices(id);
      }),
    );

    // Store calculated prices for Channex sync
    const calculatedPricesMap = new Map<string, Array<{ date: string, price: number }>>();

    await Promise.all(
      propertyPrices.map(async (el) => {
        if (!el?.priceList?.length) {
          return;
        }

        // Store the calculated prices for this property
        calculatedPricesMap.set(el.propertyId, el.priceList);

        const propertyObjectId = new ObjectId(el.propertyId);
        const now = new Date();

        const normalizeDate = (value: any) => {
          const date = new Date(value as any);
          date.setUTCHours(0, 0, 0, 0);
          return date;
        };

        const normalizePriceValue = (value: any) => {
          if (value === null || value === undefined) {
            return value;
          }
          if (typeof value === 'number' || typeof value === 'string') {
            return Types.Decimal128.fromString(String(value));
          }
          return value;
        };

        // Get current property document
        const propertyDoc = await this.propertyRepository.findOne({ _id: propertyObjectId });

        // Process each price in the list - DON'T group into ranges yet
        // We need to handle each individual date to support non-consecutive days
        const propertyRangesToInsert = [];
        const recordsToMarkDeleted = new Set<string>();
        const remainderRanges = [];

        // First, collect all dates we're updating
        const datesToUpdate = new Set<number>();
        const dateToPrice = new Map<number, any>();

        for (const priceItem of el.priceList) {
          const itemDate = normalizeDate(priceItem.date);
          const timestamp = itemDate.getTime();
          datesToUpdate.add(timestamp);
          dateToPrice.set(timestamp, normalizePriceValue(priceItem.price));
        }

        // Find ALL unique overlapping records across all dates
        const processedRecords = new Set<string>();
        const overlappingRecordsMap = new Map<string, any>();

        for (const priceItem of el.priceList) {
          const itemDate = normalizeDate(priceItem.date);

          // Find overlapping records for THIS SPECIFIC DATE
          const overlappingRecords = (propertyDoc?.managingPrices || []).filter(
            (mp: any) =>
              mp?.status === true &&
              mp?.deleted === false &&
              normalizeDate(mp.startDate) <= itemDate &&
              normalizeDate(mp.endDate) >= itemDate
          );

          // Add to map (deduplicate by _id)
          for (const record of overlappingRecords) {
            const recordId = record._id.toString();
            if (!overlappingRecordsMap.has(recordId)) {
              overlappingRecordsMap.set(recordId, record);
            }
          }
        }

        // Now process each unique overlapping record ONCE
        for (const [recordId, record] of overlappingRecordsMap) {
          const recordStart = normalizeDate(record.startDate);
          const recordEnd = normalizeDate(record.endDate);

          // Mark for deletion
          recordsToMarkDeleted.add(recordId);

          // Calculate remainder dates by excluding ALL dates we're updating
          const remainderDates = [];
          let currentDate = new Date(recordStart);

          while (currentDate <= recordEnd) {
            const timestamp = currentDate.getTime();

            // If this date is NOT being updated, it's a remainder
            if (!datesToUpdate.has(timestamp)) {
              remainderDates.push(new Date(currentDate));
            }

            currentDate.setDate(currentDate.getDate() + 1);
          }

          // Group consecutive remainder dates into ranges
          if (remainderDates.length > 0) {
            let rangeStart = remainderDates[0];
            let rangeEnd = remainderDates[0];

            for (let i = 1; i < remainderDates.length; i++) {
              const prevDate = remainderDates[i - 1];
              const currDate = remainderDates[i];

              const expectedNext = new Date(prevDate);
              expectedNext.setDate(expectedNext.getDate() + 1);

              if (currDate.getTime() === expectedNext.getTime()) {
                // Consecutive, extend range
                rangeEnd = currDate;
              } else {
                // Gap found, save current range and start new one
                remainderRanges.push({
                  _id: new ObjectId(),
                  status: true,
                  deleted: false,
                  price: record.price,
                  startDate: rangeStart,
                  endDate: rangeEnd,
                  propertyId: propertyObjectId,
                  createdAt: record.createdAt || now,
                  updatedAt: now,
                });
                rangeStart = currDate;
                rangeEnd = currDate;
              }
            }

            // Don't forget the last range
            remainderRanges.push({
              _id: new ObjectId(),
              status: true,
              deleted: false,
              price: record.price,
              startDate: rangeStart,
              endDate: rangeEnd,
              propertyId: propertyObjectId,
              createdAt: record.createdAt || now,
              updatedAt: now,
            });
          }
        }

        // Create new single-day records for each updated date
        for (const [timestamp, priceValue] of dateToPrice) {
          const itemDate = new Date(timestamp);

          propertyRangesToInsert.push({
            _id: new ObjectId(),
            status: true,
            deleted: false,
            price: priceValue,
            startDate: itemDate,
            endDate: itemDate,
            propertyId: propertyObjectId,
            createdAt: now,
            updatedAt: now,
          });
        }

        // ===== SYNC 1: PropertyManagePrice Repository =====
        // This handles its own overlap logic internally
        await this.propertyManagePriceRespository.updatePropertyPrice(
          el.propertyId,
          el.priceList,
        );

        // ===== SYNC 2: PropertyRepository managingPrices =====

        // Mark overlapping records as deleted
        if (recordsToMarkDeleted.size > 0) {
          const idsToDelete = Array.from(recordsToMarkDeleted).map(id => new ObjectId(id));

          await this.propertyModel.findOneAndUpdate(
            { _id: propertyObjectId },
            {
              $set: {
                'managingPrices.$[elem].deleted': true,
                'managingPrices.$[elem].status': false,
                'managingPrices.$[elem].updatedAt': now,
              },
            },
            {
              arrayFilters: [
                { 'elem._id': { $in: idsToDelete } }
              ],
            }
          );
        }

        // Insert remainder ranges + new records
        const allRangesToInsert = [...remainderRanges, ...propertyRangesToInsert];

        if (allRangesToInsert.length > 0) {
          await this.propertyRepository.findOneAndUpdate(
            { _id: propertyObjectId },
            {
              $push: {
                managingPrices: { $each: allRangesToInsert },
              },
            }
          );
        }
      }),
    );


    const channexData = propertyIdsList.map((propertyId) => {
      const priceList = calculatedPricesMap.get(propertyId) || [];

      return {
        propertyId,
        priceList, // Actual calculated prices
        datesList, // Date list for reference
      };
    });

    await lastValueFrom(
      this.channelManagerXClient.send('updateRateByPercentage', channexData)
    );

    // Async Activity Logging
    if (propertyIdsList.length > 0) {
      let logUser = undefined;
      let source = PropertyActivitySource.HOST;

      if (user) {
        logUser = {
          userId: user._id,
          name: user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : undefined,
          email: user.email,
          phone: user.phone,
          role: user.userSubType
        };
        source = user.isAdmin ? PropertyActivitySource.ADMIN : PropertyActivitySource.HOST;
      }

      for (const propId of propertyIdsList) {
        this.eventEmitter.emit('property.activity', {
          propertyId: propId,
          user: logUser,
          eventType: PropertyActivityEventType.PRICING_UPDATED,
          source: source,
          changes: {
            fromDate,
            toDate,
            selectedDays,
            type,
            value
          },
          description: `Price updated by ${value}% (${type})`
        });
      }
    }

    return {
      message: 'Price updated successfully',
    };
  }

  // Update Base Price
  async updateBasePrice(propertyId: string, price: number) {
    await this.propertyRepository.updatePropertyBasePrice(propertyId, price);

    return await this.propertyManagePriceRespository.updateBasePrice(propertyId, price);;
  }

  /**
   * Checks if our calendar prices are in sync with Channex for a property.
   * If out of sync, pushes our prices to Channex.
   */
  async checkAndSyncPriceWithChannex(
    propertySerialId: number,
    fromDate?: string,
    toDate?: string,
  ) {
    const property = await this.propertyRepository.getPropertyBySerialId({
      propertySerialId,
    });

    if (!property?._id) {
      throw new BadRequestException('Property not found');
    }

    const from = fromDate ?? dayjs().format('YYYY-MM-DD');
    const to = toDate ?? dayjs().add(90, 'day').format('YYYY-MM-DD');

    // 1. Get our internal prices for the date range
    const ourPrices = await this.propertyManagePriceRespository.getManagePrice(
      property._id,
      from,
      to,
    );

    const defaultPrice = property?.defaultPrice
      ? Number(property.defaultPrice?.toString?.() ?? property.defaultPrice)
      : 0;

    // Build date → our price map
    const ourPriceMap = new Map<string, number>();
    const start = new Date(from);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(to);
    end.setUTCHours(0, 0, 0, 0);

    // Fill all dates with default price first
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      ourPriceMap.set(dayjs(d).format('YYYY-MM-DD'), defaultPrice);
    }

    // Override with specific manage prices
    for (const priceEntry of ourPrices) {
      const priceVal = Number(
        priceEntry.price?.toString?.() ?? priceEntry.price ?? defaultPrice,
      );
      const pStart = new Date(priceEntry.startDate);
      pStart.setUTCHours(0, 0, 0, 0);
      const pEnd = new Date(priceEntry.endDate);
      pEnd.setUTCHours(0, 0, 0, 0);

      for (let d = new Date(pStart); d <= pEnd; d.setDate(d.getDate() + 1)) {
        const dateStr = dayjs(d).format('YYYY-MM-DD');
        if (ourPriceMap.has(dateStr)) {
          ourPriceMap.set(dateStr, priceVal);
        }
      }
    }

    // 2. Fetch Channex rates via TCP
    let channexRates: Record<string, number> = {};
    let channexPropertyId: string | null = null;
    let channexError: string | null = null;

    try {
      const result = await lastValueFrom(
        this.channelManagerXClient.send('getChannexRatesForSync', {
          hhPropertyId: property._id.toString(),
          fromDate: from,
          toDate: to,
        }),
      );
      channexRates = result?.rates ?? {};
      channexPropertyId = result?.channexPropertyId ?? null;
    } catch (err) {
      channexError = err?.message ?? 'Failed to fetch Channex rates';
    }

    if (!channexPropertyId) {
      return {
        message: 'Property is not connected to Channex',
        propertyId: property._id,
        propertySerialId,
        synced: false,
        error: channexError ?? 'No Channex mapping found',
      };
    }

    // 3. Compare and find mismatched dates
    const mismatchedDates: { date: string; ourPrice: number; channexPrice: number | null }[] = [];

    for (const [date, ourPrice] of ourPriceMap.entries()) {
      const channexPrice = channexRates[date] !== undefined ? channexRates[date] : null;
      const isMismatch =
        channexPrice === null || Math.round(channexPrice) !== Math.round(ourPrice);
      if (isMismatch) {
        mismatchedDates.push({ date, ourPrice, channexPrice });
      }
    }

    if (mismatchedDates.length === 0) {
      return {
        message: 'Prices are already in sync with Channex',
        propertyId: property._id,
        propertySerialId,
        synced: true,
        totalDatesChecked: ourPriceMap.size,
        mismatchedDates: 0,
      };
    }

    // 4. Build a sorted list of (date, channexPrice) entries with a valid price,
    //    then group consecutive same-price dates into ranges.
    //    Each range is applied via createManagingPriceChannex which updates:
    //      - PropertyManagingPrice collection (separate collection)
    //      - Property.managingPrices embedded array (property repo)
    const skippedDates: { date: string; reason: string }[] = [];

    // Sort mismatched dates chronologically
    const validEntries = mismatchedDates
      .filter(({ date, channexPrice }) => {
        if (channexPrice === null || channexPrice <= 0) {
          skippedDates.push({ date, reason: 'No valid Channex price available' });
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Group into consecutive same-price ranges
    const ranges: { startDate: Date; endDate: Date; price: number }[] = [];
    for (const { date, channexPrice } of validEntries) {
      const curr = new Date(date);
      curr.setUTCHours(0, 0, 0, 0);
      const last = ranges[ranges.length - 1];

      if (last && last.price === channexPrice) {
        const expectedNext = new Date(last.endDate);
        expectedNext.setDate(expectedNext.getDate() + 1);
        expectedNext.setUTCHours(0, 0, 0, 0);
        if (curr.getTime() === expectedNext.getTime()) {
          last.endDate = curr;
          continue;
        }
      }
      ranges.push({ startDate: curr, endDate: curr, price: channexPrice });
    }

    let syncedCount = 0;
    const syncErrors: string[] = [];

    for (const range of ranges) {
      try {
        // createManagingPriceChannex updates BOTH:
        //   1. PropertyManagingPrice collection
        //   2. Property.managingPrices embedded array (property repo)
        await this.createManagingPriceChannex({
          propertyId: property._id.toString(),
          startDate: range.startDate,
          endDate: range.endDate,
          price: Types.Decimal128.fromString(String(range.price)),
        });

        // Count number of days in this range
        const msPerDay = 24 * 60 * 60 * 1000;
        syncedCount +=
          Math.round((range.endDate.getTime() - range.startDate.getTime()) / msPerDay) + 1;
      } catch (err) {
        syncErrors.push(
          `Range ${dayjs(range.startDate).format('YYYY-MM-DD')} → ${dayjs(range.endDate).format('YYYY-MM-DD')} (₹${range.price}): ${err?.message ?? 'sync failed'}`,
        );
      }
    }

    return {
      message: syncErrors.length
        ? 'Sync completed with some errors'
        : 'Channex prices successfully applied to HomeyHuts calendar',
      propertyId: property._id,
      propertySerialId,
      synced: true,
      totalDatesChecked: ourPriceMap.size,
      mismatchedDates: mismatchedDates.length,
      syncedDates: syncedCount,
      skippedDates: skippedDates.length ? skippedDates : undefined,
      errors: syncErrors.length ? syncErrors : undefined,
      details: mismatchedDates,
    };
  }

  private async syncPriceWithChannex(propertyId: Types.ObjectId, price: Types.Decimal128 | number, dates: Date[]) {
    const numericPrice =
      typeof price === 'number'
        ? price
        : Number(price?.toString?.() ?? price);


    if (Number.isNaN(numericPrice)) {
      return;
    }

    const formattedDates = Array.from(
      new Set(
        dates
          ?.map((date) => dayjs(date).format('YYYY-MM-DD'))
          ?.filter((dateString) => dayjs(dateString, 'YYYY-MM-DD', true).isValid()),
      ),
    );

    if (!formattedDates.length) {
      return;
    }

      try {
      await lastValueFrom(
        this.channelManagerXClient.send('updateManagePriceRates', {
          hhPropertyId: propertyId.toString(),
          dates: formattedDates,
          price: numericPrice,
        }),
      );
    } catch (err) {
      console.error('Failed to sync price with Channex:', err?.message ?? err);
    }

   
  }

}
