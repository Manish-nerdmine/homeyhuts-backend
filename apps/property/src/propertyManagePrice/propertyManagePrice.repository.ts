import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyManagingPriceDocument, UserDocument } from '@app/common';

import { CreateManagingPriceDto, GetAllPropertyPriceDto } from './dto/createManagePrice.dto';
import { ObjectId } from 'mongodb';
import dayjs from 'dayjs';

@Injectable()
export class PropertyManagePriceRespository extends AbstractRepository<PropertyManagingPriceDocument> {
  protected readonly logger = new Logger(PropertyManagePriceRespository.name);

  constructor(
    @InjectModel(PropertyManagingPriceDocument.name)
    propertyManagePriceModel: Model<PropertyManagingPriceDocument>,
  ) {
    super(propertyManagePriceModel);
  }

  async getManagePrice(propertyId: Types.ObjectId, from?: string, to?: string) {
    return await this.model
      .find({
        propertyId: propertyId,
        status: true,
        deleted: false,
        ...(!!from && !!to
          ? {
            startDate: {
              $gte: new Date(from),
              $lte: new Date(to),
            },
          }
          : {}),
      })
      .lean()
      .exec();
  }
  async createManagingPrice(createManagePriceDto: CreateManagingPriceDto) {
    return await this.model.create(createManagePriceDto);
  }

  // New UI Changes
  async createManagePrice(
    startDate: Date,
    endDate: Date,
    price: Types.Decimal128,
    propertyId: Types.ObjectId,
  ) {
    const formattedDto = {
      startDate: startDate,
      endDate: endDate,
      price: price,
      propertyId: propertyId,
    };

    const createdValue = await this.model.create(formattedDto);
    return createdValue;
  }

  async getPropertyPriceForCM(propertyId: Types.ObjectId) {
    const currentDate = new Date(Date.now());
    currentDate.setUTCHours(0, 0, 0, 0);
    const formattedDate = currentDate.toISOString();

    const findCondition = {
      propertyId,
      status: true,
      deleted: false,
      $or: [{ startDate: { $gte: formattedDate } }, { endDate: { $gt: formattedDate } }],
    };

    const getPropertyBlockDates = await this.model.find(findCondition).exec();
    return getPropertyBlockDates;
  }

  async getPropertyPriceList(propertyId: string, fromDate: string, toDate: string) {
    if (!fromDate || !toDate) {
      return { hasNullPrice: true, price: {} };
    }

    const minDate = new Date(fromDate);
    minDate.setUTCHours(0, 0, 0, 0);

    const maxDate = new Date(toDate);
    maxDate.setUTCHours(23, 59, 59, 999);

    const data = await this.model
      .find({
        propertyId: new ObjectId(propertyId),
        status: true,
        deleted: false,
        startDate: { $lte: maxDate },
        endDate: { $gte: minDate },
      })
      .select({ price: 1, startDate: 1, endDate: 1 })
      .lean()
      .exec();

    // Map each date to its price from the ranges
    const priceMap: Record<string, number> = {};

    for (const priceEntry of data) {
      const rangeStart = new Date(priceEntry.startDate);
      rangeStart.setUTCHours(0, 0, 0, 0);
      const rangeEnd = new Date(priceEntry.endDate);
      rangeEnd.setUTCHours(0, 0, 0, 0);
      const priceValue = Number(priceEntry.price);

      // For each date in the range, map it to the price
      for (let d = new Date(rangeStart); d <= rangeEnd; d.setDate(d.getDate() + 1)) {
        const dateStr = dayjs(d).format('YYYY-MM-DD');
        priceMap[dateStr] = priceValue;
      }
    }

    // Build the result for all dates in the range
    const price: Record<string, number | null> = {};
    let missingCount = 0;

    let currentDate = new Date(minDate);
    while (currentDate <= maxDate) {
      const dateStr = dayjs(currentDate).format('YYYY-MM-DD');
      const priceValue = priceMap[dateStr];
      price[dateStr] = priceValue !== undefined ? priceValue : null;
      if (priceValue === undefined) {
        missingCount++;
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return {
      hasNullPrice: missingCount > 0,
      price,
    };
  }

  async updatePropertyPrice(propertyId: string, priceList: { date: string; price: number }[]) {
    if (!priceList || priceList.length === 0) {
      return [];
    }

    // 1. Collect all dates being updated
    const datesToUpdate = new Set<string>();
    const sortedPriceList = priceList.sort((a, b) =>
      new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    for (const item of sortedPriceList) {
      const d = new Date(item.date);
      d.setUTCHours(0, 0, 0, 0);
      datesToUpdate.add(d.toISOString());
    }
    const minDate = new Date(sortedPriceList[0].date);
    minDate.setUTCHours(0, 0, 0, 0);
    const maxDate = new Date(sortedPriceList[sortedPriceList.length - 1].date);
    maxDate.setUTCHours(0, 0, 0, 0);
    // Add 1 day to maxDate to make it inclusive for the query if needed, or just use logic below

    const overlappingRecords = await this.model.find({
      propertyId: new ObjectId(propertyId),
      status: true,
      deleted: false,
      startDate: { $lte: maxDate },
      endDate: { $gte: minDate },
    }).lean();

    // 3. Calculate remainders and new ranges
    const recordsToDelete = new Set<string>();
    const rangesToInsert: Array<{ startDate: Date; endDate: Date; price: number }> = [];

    // Helper to add range
    const addRange = (start: Date, end: Date, price: number) => {
      rangesToInsert.push({ startDate: start, endDate: end, price });
    };

    // Process overlapping records to generate remainders
    for (const record of overlappingRecords) {
      let isOverlapping = false;
      const recordStart = new Date(record.startDate);
      recordStart.setUTCHours(0, 0, 0, 0);
      const recordEnd = new Date(record.endDate);
      recordEnd.setUTCHours(0, 0, 0, 0);

      // Check if this record actually overlaps with any specific date we are updating
      // (Optimization: The query used min/max, so it might return records that are "in between" gaps but don't overlap specific dates)
      // But actually, if we are updating Fri and Sun, and there is a record for Sat, we don't want to touch Sat.
      // So we only touch records that *actually* contain a date we are updating.

      let containsUpdateDate = false;
      let d = new Date(recordStart);
      while (d <= recordEnd) {
        if (datesToUpdate.has(d.toISOString())) {
          containsUpdateDate = true;
          break;
        }
        d.setDate(d.getDate() + 1);
      }

      if (containsUpdateDate) {
        recordsToDelete.add(record._id.toString());

        // Calculate remainders
        // Iterate through the record's range and collect days that are NOT in datesToUpdate
        const remainderDates: Date[] = [];
        let curr = new Date(recordStart);
        while (curr <= recordEnd) {
          if (!datesToUpdate.has(curr.toISOString())) {
            remainderDates.push(new Date(curr));
          }
          curr.setDate(curr.getDate() + 1);
        }

        // Group remainder dates into ranges
        if (remainderDates.length > 0) {
          let rangeStart = remainderDates[0];
          let rangeEnd = remainderDates[0];
          const price = Number(record.price);

          for (let i = 1; i < remainderDates.length; i++) {
            const prev = remainderDates[i - 1];
            const current = remainderDates[i];
            const expected = new Date(prev);
            expected.setDate(expected.getDate() + 1);

            if (current.getTime() === expected.getTime()) {
              rangeEnd = current;
            } else {
              addRange(rangeStart, rangeEnd, price);
              rangeStart = current;
              rangeEnd = current;
            }
          }
          addRange(rangeStart, rangeEnd, price);
        }
      }
    }

    // 4. Add the NEW updated prices as ranges
    // Group sortedPriceList into ranges
    let currentUpdateRange: { startDate: Date; endDate: Date; price: number } | null = null;

    for (const item of sortedPriceList) {
      const date = new Date(item.date);
      date.setUTCHours(0, 0, 0, 0);

      if (!currentUpdateRange) {
        currentUpdateRange = { startDate: date, endDate: date, price: item.price };
      } else {
        const expectedNext = new Date(currentUpdateRange.endDate);
        expectedNext.setDate(expectedNext.getDate() + 1);

        if (date.getTime() === expectedNext.getTime() && item.price === currentUpdateRange.price) {
          currentUpdateRange.endDate = date;
        } else {
          rangesToInsert.push(currentUpdateRange);
          currentUpdateRange = { startDate: date, endDate: date, price: item.price };
        }
      }
    }
    if (currentUpdateRange) {
      rangesToInsert.push(currentUpdateRange);
    }

    // 5. Execute DB updates
    if (recordsToDelete.size > 0) {
      await this.model.updateMany(
        { _id: { $in: Array.from(recordsToDelete).map(id => new ObjectId(id)) } },
        { $set: { deleted: true } }
      );
    }

    if (rangesToInsert.length > 0) {
      return await this.model.insertMany(
        rangesToInsert.map((range) => ({
          propertyId: new ObjectId(propertyId),
          startDate: range.startDate,
          endDate: range.endDate,
          price: Types.Decimal128.fromString(String(range.price)),
          status: true,
          deleted: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        })),
      );
    }

    return [];
  }

  // Update Base Price
  async updateBasePrice(propertyId: string, price: number) {
    return await this.model.updateMany(
      { propertyId: new ObjectId(propertyId) },
      { $set: { price: price } },
      { new: true },
    );
  }
}
