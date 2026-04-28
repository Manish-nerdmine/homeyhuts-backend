import {
  AbstractRepository,
  BlockType,
  PropertyBlockDateDocument,
  generateRandomString,
} from '@app/common';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { convertTo24Hour } from 'apps/booking/src/utils';
import dayjs from 'dayjs';
import { ObjectId } from 'mongodb';
import { ClientSession, Model, Types } from 'mongoose';
import { DeleteBookedBlockDateDto } from './dto/deleteBookedBlockDate.dto';
import { CreatePropertyBlockDateDto, UpdateBlockDateReasonsByIdDto, UpdateBlockDateReasonsDto } from './dto/propertyBlockDate.dto';
@Injectable()
export class PropertyBlockDateRepository extends AbstractRepository<PropertyBlockDateDocument> {
  protected readonly logger = new Logger(PropertyBlockDateRepository.name);

  constructor(
    @InjectModel(PropertyBlockDateDocument.name)
    PropertyBlockDateModel: Model<PropertyBlockDateDocument>,
  ) {
    super(PropertyBlockDateModel);
  }

  async findDuplicateBlockDates() {
    return await this.model.aggregate([
      {
        $match: {
          status: true,
          deleted: false,
          createdAt: {
            $gte: new Date('2025-10-01'),
          },
        },
      },
      {
        $sort: { _id: 1 }, // Sort by _id to ensure consistent ordering (oldest first)
      },
      {
        $addFields: {
          dateKey: {
            $concat: [
              { $dateToString: { format: '%Y-%m-%d', date: '$startDate' } },
              '_',
              { $dateToString: { format: '%Y-%m-%d', date: '$endDate' } },
            ],
          },
        },
      },
      {
        $group: {
          _id: {
            propertyId: '$propertyId',
            dateKey: '$dateKey',
          },
          count: { $sum: 1 },
          firstId: { $first: '$_id' }, // Keep the first (oldest) ID
          allIds: { $push: '$_id' },
        },
      },
      {
        $match: { count: { $gt: 1 } },
      },
      {
        $project: {
          firstId: 1,
          idsToDelete: {
            $filter: {
              input: '$allIds',
              as: 'id',
              cond: { $ne: ['$$id', '$firstId'] }, // Exclude the first ID
            },
          },
        },
      },
      {
        $unwind: '$idsToDelete',
      },
      {
        $group: {
          _id: null,
          allDuplicateIdsToDelete: { $push: '$idsToDelete' },
          totalCount: { $sum: 1 },
        },
      },
    ]);
  }

  async softDeleteBlockDates(ids: Types.ObjectId[]) {
    return await this.model.updateMany(
      { _id: { $in: ids } },
      { $set: { status: false, deleted: true } },
    );
  }

  async createBlockdates(blockDates, opts?: any) {
    return await this.model.insertMany(blockDates, opts);
  }

  async deleteBlockDates(dateObjects: Date[], propertyId: Types.ObjectId, session?: ClientSession) {
    try {
      dateObjects.sort((a, b) => a.getTime() - b.getTime());
      const deleteStartDate = new Date(dateObjects[0].setUTCHours(0, 0, 0, 0));
      const deleteEndDate = new Date(dateObjects[dateObjects?.length - 1]);
      deleteEndDate.setUTCHours(0, 0, 0, 0);

      console.log(`\n========== DELETE BLOCK DATES START ==========`);
      console.log(`Deleting from ${deleteStartDate.toISOString()} to ${deleteEndDate.toISOString()}`);
      console.log(`Property ID: ${propertyId}`);

      const delStart = deleteStartDate.getTime();
      const delEnd = deleteEndDate.getTime() + 86400000; // Make it exclusive (next day)

      // Find all overlapping blocks
      const overlappingBlocks = await this.model.find({
        propertyId,
        status: true,
        deleted: false,
        startDate: { $lt: new Date(delEnd).toISOString() },
        endDate: { $gt: deleteStartDate.toISOString() }
      }).exec();

      console.log(`\nFound ${overlappingBlocks.length} overlapping blocks:`);
      overlappingBlocks.forEach((block, index) => {
        console.log(`  [${index}] ID: ${block._id}, Start: ${block.startDate}, End: ${block.endDate}`);
      });

      const results = [];
      if (overlappingBlocks?.length === 0) {
        console.log(`No overlapping blocks found, returning empty results`);
        console.log(`========== DELETE BLOCK DATES END ==========\n`);
        return results;
      }

      for (let i = 0; i < overlappingBlocks.length; i++) {
        const block = overlappingBlocks[i];

        console.log(`\n--- Processing Block ${i + 1}/${overlappingBlocks.length} ---`);
        console.log(`Block ID: ${block._id}`);

        const blockStart = new Date(new Date(block.startDate).setUTCHours(0, 0, 0, 0)).getTime();
        const blockEnd = new Date(new Date(block.endDate).setUTCHours(0, 0, 0, 0)).getTime();

        console.log(`Block range: ${new Date(blockStart).toISOString()} to ${new Date(blockEnd).toISOString()}`);
        console.log(`Delete range: ${new Date(delStart).toISOString()} to ${new Date(delEnd).toISOString()}`);

        // Case 1: Deletion covers entire block or extends beyond it
        if (delStart <= blockStart && delEnd >= blockEnd) {
          console.log(`✓ Case 1: Deletion covers entire block`);
          block.status = false;
          block.deleted = true;
          await block.save({ session });
          results.push({ action: 'deleted', block: block._id });
          console.log(`Block ${block._id} deleted`);
        }
        // Case 2: Deletion at the start - keep the end portion
        else if (delStart <= blockStart && delEnd < blockEnd) {
          console.log(`✓ Case 2: Deletion at start, keep end portion`);
          const newStartDate = delEnd;

          if (newStartDate < blockEnd) {
            console.log(`Updating block start from ${new Date(blockStart).toISOString()} to ${new Date(newStartDate).toISOString()}`);
            block.startDate = new Date(newStartDate);
            await block.save({ session });
            results.push({ action: 'updated_start', block: block._id });
            console.log(`Block ${block._id} start date updated`);
          } else {
            console.log(`No days remaining after deletion, deleting block`);
            block.status = false;
            block.deleted = true;
            await block.save({ session });
            results.push({ action: 'deleted', block: block._id });
            console.log(`Block ${block._id} deleted (no days remaining)`);
          }
        }
        // Case 3: Deletion at the end - keep the start portion
        else if (delStart > blockStart && delEnd >= blockEnd) {
          console.log(`✓ Case 3: Deletion at end, keep start portion`);
          const newEndDate = delStart;

          if (newEndDate > blockStart) {
            console.log(`Updating block end from ${new Date(blockEnd).toISOString()} to ${new Date(newEndDate).toISOString()}`);
            block.endDate = new Date(newEndDate);
            await block.save({ session });
            results.push({ action: 'updated_end', block: block._id });
            console.log(`Block ${block._id} end date updated`);
          } else {
            console.log(`No days remaining after deletion, deleting block`);
            block.status = false;
            block.deleted = true;
            await block.save({ session });
            results.push({ action: 'deleted', block: block._id });
            console.log(`Block ${block._id} deleted (no days remaining)`);
          }
        }
        // Case 4: Deletion in the middle - split into two blocks
        else if (delStart > blockStart && delEnd < blockEnd) {
          console.log(`✓ Case 4: Deletion in middle, need to split`);

          const firstPortionEnd = delStart;
          const secondPortionStart = delEnd;

          console.log(`First portion: ${new Date(blockStart).toISOString()} to ${new Date(firstPortionEnd).toISOString()}`);
          console.log(`Second portion: ${new Date(secondPortionStart).toISOString()} to ${new Date(blockEnd).toISOString()}`);

          // Verify that both portions have at least one day
          if (firstPortionEnd <= blockStart) {
            console.log(`ERROR: First portion has no days (firstPortionEnd <= blockStart)`);
            continue;
          }

          if (secondPortionStart >= blockEnd) {
            console.log(`ERROR: Second portion has no days (secondPortionStart >= blockEnd)`);
            continue;
          }

          // CRITICAL: Check if the second portion block already exists
          console.log(`Checking for existing block with start=${new Date(secondPortionStart).toISOString()} and end=${new Date(blockEnd).toISOString()}`);

          const existingBlock = await this.model.findOne({
            propertyId,
            status: true,
            deleted: false,
            startDate: new Date(secondPortionStart).toISOString(),
            endDate: new Date(blockEnd).toISOString(),
            _id: { $ne: block._id } // Exclude current block
          }).exec();

          if (existingBlock) {
            console.log(`⚠️  WARNING: Block already exists with same dates!`);
            console.log(`Existing block ID: ${existingBlock._id}`);
            console.log(`Skipping new block creation, only updating current block end date`);

            // Just update the current block's end date
            block.endDate = new Date(firstPortionEnd);
            await block.save({ session });
            results.push({
              action: 'updated_end',
              block: block._id,
              note: 'Second portion already exists'
            });
            continue;
          }

          console.log(`No existing block found, proceeding with split`);

          // Update existing block to cover the first portion
          console.log(`Updating original block ${block._id} end date to ${new Date(firstPortionEnd).toISOString()}`);
          block.endDate = new Date(firstPortionEnd);
          await block.save({ session });

          console.log(`Creating new block for second portion`);


          const newBlock = await this.model.create({
            propertyId: block.propertyId,
            startDate: new Date(secondPortionStart),
            endDate: new Date(blockEnd),
            blockType: BlockType.BLOCK,
            reason: block?.reason,
            blockId: Math.random().toString(36).substring(2, 7),
            status: true,
            deleted: false,
          });

          console.log(`✓ New block created with ID: ${newBlock._id}`);
          console.log("New block created:::", newBlock);

          results.push({
            action: 'split',
            originalBlock: block._id,
            newBlock: newBlock._id
          });
        } else {
          console.log(`⚠️  No case matched for this block!`);
        }
      }

      console.log(`\n========== DELETE BLOCK DATES END ==========`);
      console.log(`Total results: ${results.length}`);
      console.log(JSON.stringify(results, null, 2));
      console.log(`==========================================\n`);

      return results;
    } catch (error) {
      console.error('❌ Error in deleteBlockDates:', error);
      throw new BadRequestException(error);
    }
  }


  // async deleteBlockDates(dateObjects: Date[], propertyId: Types.ObjectId, session?: ClientSession) {
  //   try {
  //     dateObjects.sort((a, b) => a.getTime() - b.getTime());
  //     const deleteStartDate = new Date(dateObjects[0].setUTCHours(0, 0, 0, 0));
  //     const deleteEndDate = new Date(dateObjects[dateObjects?.length - 1]);
  //     deleteEndDate.setUTCHours(0, 0, 0, 0);
  //     console.log(`IN BLOCKDATE Deleting block dates from ${deleteStartDate.toISOString()} to ${deleteEndDate.toISOString()} for property ${propertyId}`);

  //     // Find all overlapping blocks
  //     const overlappingBlocks = await this.model.find({
  //       propertyId,
  //       status: true,
  //       deleted: false,
  //       // Find blocks that overlap with the deletion range
  //       $or: [
  //         // Block starts before or at deletion range and ends within or after it
  //         { startDate: { $lte: new Date(deleteEndDate.getTime() + 86400000).toISOString() }, endDate: { $gte: deleteStartDate.toISOString() } }
  //       ]
  //     }).exec();

  //     const results = [];
  //     if (overlappingBlocks?.length === 0) {
  //       return results;
  //     }
  //     for (const block of overlappingBlocks) {
  //       const blockStart = new Date(new Date(block.startDate).setUTCHours(0, 0, 0, 0)).getTime();
  //       const blockEnd = new Date(new Date(block.endDate).setUTCHours(0, 0, 0, 0)).getTime();

  //       const delStart = deleteStartDate.getTime();
  //       const delEnd = deleteEndDate.getTime();


  //       // Case 1: Exact match - delete entire block
  //       if (blockStart === delStart && blockEnd === delEnd + 86400000) {
  //         block.status = false;
  //         block.deleted = true;
  //         await block.save({ session });
  //         results.push({ action: 'deleted', block: block._id });
  //       }
  //       // Case 2: Deletion covers entire block
  //       else if (delStart <= blockStart && delEnd >= blockEnd) {
  //         block.status = false;
  //         block.deleted = true;
  //         await block.save({ session });
  //         results.push({ action: 'deleted', block: block._id });
  //       }
  //       // Case 3: Deletion at the start - keep the end portion
  //       else if (delStart <= blockStart && delEnd < blockEnd) {
  //         block.startDate = new Date(delEnd + 86400000); // Next day after deletion end
  //         await block.save({ session });
  //         results.push({ action: 'updated_start', block: block._id });
  //       }
  //       // Case 4: Deletion at the end - keep the start portion
  //       else if (delStart > blockStart && delEnd >= blockEnd) {
  //         block.endDate = new Date(delStart);
  //         await block.save({ session });
  //         results.push({ action: 'updated_end', block: block._id });
  //       }
  //       // Case 5: Deletion in the middle - split into two blocks
  //       else if (delStart > blockStart && delEnd < blockEnd) {
  //         // Update existing block to cover the first portion
  //         block.endDate = new Date(delStart);
  //         await block.save({ session });

  //         if (delEnd + 86400000 === blockEnd) {
  //           continue;
  //         }
  //         // Create new block for the second portion
  //         const newBlock = new this.model({
  //           propertyId: block.propertyId,
  //           startDate: new Date(delEnd + 86400000),
  //           endDate: new Date(blockEnd),
  //           blockType: BlockType.BLOCK,
  //           reason: block?.reason,
  //           blockId: block?.blockId || Math.random().toString(36).substring(2, 7),
  //           status: true,
  //           deleted: false,
  //           // Copy any other relevant fields from the original block
  //         });
  //         await newBlock.save({ session });

  //         results.push({
  //           action: 'split',
  //           originalBlock: block._id,
  //           newBlock: newBlock._id
  //         });
  //       }
  //     }
  //     return results;
  //   } catch (error) {
  //     throw new BadRequestException(error);
  //   }
  // }

  async findChildPropertiesBlockedDatesInRange(childPropertyIds: Types.ObjectId[], startDate: Date, endDate: Date) {
    return await this.model.find({
      propertyId: { $in: childPropertyIds },
      status: true,
      deleted: false,
      startDate: { $lte: endDate },
      endDate: { $gte: startDate },
    }).exec();
  }

  async findPropertyBlockDates(propertyId: Types.ObjectId) {
    return await this.model
      .find({
        propertyId: propertyId,
        status: true,
        deleted: false,
      })
      .exec();
  }

  async updatePropertyBlockDate(
    propertyId: Types.ObjectId,
    blockDates: any[],
    pullBlockIds: Types.ObjectId[],
    session?: ClientSession,
  ) {
    // Insert with smaller batches to prevent memory issues
    if (blockDates?.length > 0) {
      const insertBatchSize = 50;
      const totalInsertBatches = Math.ceil(blockDates?.length / insertBatchSize);
      console.log(
        `Starting insert batching: ${blockDates?.length} records in ${totalInsertBatches} batches`,
      );

      for (let i = 0; i < blockDates?.length; i += insertBatchSize) {
        const batch = blockDates.slice(i, i + insertBatchSize);
        const currentBatch = Math.floor(i / insertBatchSize) + 1;

        console.log(
          `Processing insert batch ${currentBatch} of ${totalInsertBatches} (${batch.length} records)`,
        );

        await this.model.insertMany(batch, {
          session,
          ordered: false, // Continue on duplicates, don't accumulate errors
        });

        console.log(`Memory usage: ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)}MB`);

        // Release memory between batches
        if (i + insertBatchSize < blockDates?.length) {
          await new Promise((resolve) => setImmediate(resolve));
        }
      }

      console.log(`Completed all insert batches for property ${propertyId}`);
    }

    if (pullBlockIds?.length > 0) {
      // Smaller batches with retry logic for shared MongoDB
      const batchSize = 20;
      const totalDeleteBatches = Math.ceil(pullBlockIds?.length / batchSize);
      console.log(
        `Starting delete batching: ${pullBlockIds?.length} records in ${totalDeleteBatches} batches`,
      );

      for (let i = 0; i < pullBlockIds?.length; i += batchSize) {
        const batch = pullBlockIds.slice(i, i + batchSize);
        const currentBatch = Math.floor(i / batchSize) + 1;

        console.log(
          `Processing delete batch ${currentBatch} of ${totalDeleteBatches} (${batch.length} records)`,
        );

        const filter = {
          _id: { $in: batch },
          propertyId: propertyId,
          status: true,
          deleted: false,
        };
        console.log('Delete batch filter:', filter);
        const update = {
          $set: { status: false, deleted: true },
        };

        // Simple retry for write conflicts (max 3 attempts)
        let attempts = 0;
        const maxAttempts = 3;

        while (attempts < maxAttempts) {
          try {
            if (session) {
              await this.model.updateMany(filter, update, { session });
            } else {
              await this.model.updateMany(filter, update);
            }
            console.log(`Delete batch ${currentBatch} successful on attempt ${attempts + 1}`);
            break; // Success
          } catch (error) {
            attempts++;
            console.warn(
              `Retry attempt ${attempts} for delete batch ${currentBatch}: ${error.message}`,
            );
            if (attempts >= maxAttempts || !error.message?.includes('Write conflict')) {
              throw error;
            }
            // Short delay before retry
            await new Promise((resolve) => setTimeout(resolve, 50 * attempts));
          }
        }

        console.log(`Memory usage: ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)}MB`);

        // Release memory between batches
        if (i + batchSize < pullBlockIds?.length) {
          await new Promise((resolve) => setImmediate(resolve));
        }
      }

      console.log(`Completed all delete batches for property ${propertyId}`);
    }
  }

  // async deleteBlockDates(dateObjects: Date[], propertyId: Types.ObjectId, session?: ClientSession) {
  //   try {
  //     dateObjects.sort((a, b) => a.getTime() - b.getTime());
  //     const startDate = new Date(dateObjects[0]).setUTCHours(0, 0, 0, 0);
  //     const endDate = new Date(dateObjects[dateObjects.length - 1]).setUTCHours(0, 0, 0, 0);

  //     let updateResult;
  //     const existingBlockDates = await this.model.findOne({
  //       propertyId,
  //       status: true,
  //       deleted: false,
  //       startDate,
  //       endDate,
  //     }).exec();
  //     if(existingBlockDates) {
  //      existingBlockDates.status = false;
  //      existingBlockDates.deleted = true;
  //      await existingBlockDates.save({session});
  //     }

  //     // updateResult = await this.model.updateMany(
  //     //   {
  //     //     startDate: { $lte: startDate },
  //     //     endDate: { $gte: endDate },
  //     //     propertyId: propertyId,
  //     //     blockType: BlockType.BLOCK,
  //     //     status: true,
  //     //     deleted: false,
  //     //   },
  //     //   {
  //     //     $set: { status: false, deleted: true },
  //     //   },
  //     //   {session},
  //     // );

  //     // for (const date of dateObjects) {
  //     //   // Create a new Date object to avoid mutating the original
  //     //   const dateObj = new Date(date);
  //     //   const startOfDay = new Date(dateObj.setUTCHours(0, 0, 0, 0));
  //     //   const endOfDay = new Date(dateObj.setUTCHours(23, 59, 59, 999));

  //     //   const options = session ? { session } : {};

  //     //   // updateResult = await this.model.updateMany(
  //     //   //   {
  //     //   //     startDate: { $gte: startOfDay, $lte: endOfDay },
  //     //   //     propertyId: propertyId,
  //     //   //     blockType: BlockType.BLOCK,
  //     //   //     status: true,
  //     //   //     deleted: false,
  //     //   //   },
  //     //   //   {
  //     //   //     $set: { status: false, deleted: true },
  //     //   //   },
  //     //   //   options,
  //     //   // );
  //     // }

  //     return updateResult;
  //   } catch (error) {
  //     throw new BadRequestException(error);
  //   }
  // }

  async getPropertyBlockDateList(propertyId: Types.ObjectId, year?: string) {
    const today = new Date();

    const findCondition = {
      propertyId,
      status: true,
      deleted: false,
      // ...(year
      //   ? {
      //     startDate: {
      //       $gte: dayjs(year).startOf('year').toDate(),
      //       $lte: dayjs(year).endOf('year').toDate(),
      //     },
      //   }
      //   : { startDate: { $gte: today.setDate(today.getDate() - 3) } }),
    };
    const getPropertyBlockDates = await this.model.find(findCondition).exec();
    return getPropertyBlockDates;
  }

  async checkPropertyBlockDate(propertyId: Types.ObjectId) {
    const currentDate = new Date(Date.now());
    currentDate.setUTCHours(0, 0, 0, 0);
    const formattedDate = currentDate.toISOString();

    const findCondition = {
      propertyId,
      status: true,
      deleted: false,
      $or: [{ startDate: { $gte: formattedDate } }, { endDate: { $gte: formattedDate } }],
    };

    const getPropertyBlockDates = await this.model.find(findCondition).exec();
    return getPropertyBlockDates;
  }

  async getBlockedProperties(check_in_date: Date, check_out_date: Date) {
    const checkInDate = new Date(check_in_date);
    const checkOutDate = new Date(check_out_date);
    const blockedDates = await this.model.aggregate([
      {
        $match: {
          status: true,
          deleted: false,
          $nor: [
            {
              $or: [
                {
                  $and: [{ startDate: { $lte: checkOutDate } }, { endDate: { $gte: checkInDate } }],
                },
                { startDate: { $gte: checkInDate, $lte: checkOutDate } },
                { endDate: { $gte: checkInDate, $lte: checkOutDate } },
              ],
            },
          ],
        },
      },
    ]);

    return blockedDates?.length > 0 ? blockedDates : [];
  }

  async findOverlappingRecord2(
    startDate: Date,
    endDate: Date,
    propertyId: Types.ObjectId,
    bookingId?: Types.ObjectId,
    currentId?: Types.ObjectId,
  ) {
    // Use a single query instead of looping day by day for better performance
    const query = {
      status: true,
      deleted: false,
      propertyId: propertyId,
      ...(currentId ? { _id: { $ne: currentId } } : {}),
      ...(bookingId ? { bookingId: { $eq: bookingId } } : {}),
      // Find records that actually overlap (not just touch at boundaries)
      // Overlap exists when: blockStart < rangeEnd AND blockEnd > rangeStart
      // But exclude cases where they only touch: blockEnd == rangeStart OR blockStart == rangeEnd
      startDate: { $lt: endDate },
      endDate: { $gt: startDate },
      // Exclude blocks that only touch at boundaries
      $nor: [{ endDate: startDate }, { startDate: endDate }],
    };

    // Limit results to prevent memory issues with duplicate data
    const results = await this.model.find(query).limit(1000).lean().exec();

    // Log warning if we hit the limit (indicates data issues)
    if (results?.length === 1000) {
      console.warn(
        `Found 1000+ overlapping records for property ${propertyId} - possible data duplication issue`,
      );
    }

    return results;
  }

  async findOverlappingRecord(
    startDate: Date,
    endDate: Date,
    propertyId: Types.ObjectId,
    bookingId?: Types.ObjectId,
    currentId?: Types.ObjectId,
  ) {

    const normalizedStartDate = new Date(startDate);
    normalizedStartDate.setUTCHours(0, 0, 0, 0);

    const normalizedEndDate = new Date(endDate);
    normalizedEndDate.setUTCHours(0, 0, 0, 0);
    // Use a single query instead of looping day by day for better performance
    const query = {
      status: true,
      deleted: false,
      propertyId: propertyId,
      ...(currentId ? { _id: { $ne: currentId } } : {}),
      ...(bookingId ? { bookingId: { $eq: bookingId } } : {}),
      // Find records that overlap with the date range
      $or: [
        // Record starts within the range
        { startDate: { $gte: normalizedStartDate, $lt: normalizedEndDate } },
        // Record ends within the range
        { endDate: { $gt: normalizedStartDate, $lte: normalizedEndDate } },
        // Record completely encompasses the range
        { startDate: { $lte: normalizedStartDate }, endDate: { $gte: normalizedEndDate } }
      ]
    };

    // Limit results to prevent memory issues with duplicate data
    const results = await this.model.find(query).limit(1000).lean().exec();

    // Log warning if we hit the limit (indicates data issues)
    if (results?.length === 1000) {
      console.warn(
        `Found 1000+ overlapping records for property ${propertyId} - possible data duplication issue`,
      );
    }

    return results;
  }

  async findOverlappingRecordExcludingBooking(
    startDate: Date,
    endDate: Date,
    propertyId: Types.ObjectId,
    excludeBookingId: Types.ObjectId,
  ) {
    const normalizedStartDate = new Date(startDate);
    normalizedStartDate.setUTCHours(0, 0, 0, 0);

    const normalizedEndDate = new Date(endDate);
    normalizedEndDate.setUTCHours(0, 0, 0, 0);

    const query = {
      status: true,
      deleted: false,
      propertyId: propertyId,
      bookingId: { $ne: excludeBookingId },
      $or: [
        // Record starts within the range
        { startDate: { $gte: normalizedStartDate, $lt: normalizedEndDate } },
        // Record ends within the range
        { endDate: { $gt: normalizedStartDate, $lte: normalizedEndDate } },
        // Record completely encompasses the range
        { startDate: { $lte: normalizedStartDate }, endDate: { $gte: normalizedEndDate } },
      ],
    };

    return await this.model.find(query).limit(1000).lean().exec();
  }

  async deleteBookedBlockDate(deleteBookedBlockDateDto: DeleteBookedBlockDateDto) {
    return await this.model
      .updateMany(
        {
          $and: [
            {
              propertyId: new ObjectId(deleteBookedBlockDateDto?.propertyId),
              startDate: {
                $gte: new Date(deleteBookedBlockDateDto?.checkInDate),
                $lte: new Date(deleteBookedBlockDateDto?.checkOutDate),
              },
              status: true,
              deleted: false,
            },
            {
              $or: [
                { blockType: BlockType.BOOKING },
                { blockType: BlockType.CHANNELMANAGER },
                { blockType: BlockType.BOOKING_REQUEST },
              ],
            },
          ],
        },
        {
          $set: { status: false, deleted: true },
        },
        {
          new: true,
        },
      )
      .exec();
  }

  async deleteCancelledBlockDate(dateObjects: Date[], propertyId: Types.ObjectId) {
    try {
      let updateResult;

      for (const date of dateObjects) {
        const startOfDay = new Date(date.setUTCHours(0, 0, 0, 0));
        const endOfDay = new Date(date.setUTCHours(23, 59, 59, 999));

        updateResult = await this.model.updateMany(
          {
            $and: [
              {
                propertyId: propertyId,
                startDate: { $gte: startOfDay, $lte: endOfDay },
                status: true,
                deleted: false,
              },
              {
                $or: [
                  { blockType: BlockType.BOOKING },
                  { blockType: BlockType.CHANNELMANAGER },
                  { blockType: BlockType.OTHEROTA },
                  { blockType: BlockType.BOOKING_REQUEST },
                  { blockType: BlockType.MANUAL_DIRECT_BOOKING },
                ],
              },
            ],
          },
          {
            $set: { status: false, deleted: true },
          },
        );
      }

      return updateResult;
    } catch (error) {
      throw new BadRequestException(error);
    }
  }

  async findOverLappingRecordTransaction(
    startDate: Date,
    endDate: Date,
    propertyId: Types.ObjectId,
    bookingId?: Types.ObjectId,
    currentId?: Types.ObjectId,
    opts?: any,
  ) {
    return await this.model
      .find({
        status: true,
        deleted: false,
        propertyId: propertyId,
        ...(currentId ? { _id: { $ne: currentId } } : {}),
        ...(bookingId ? { bookingId: { $eq: bookingId } } : {}),
        $and: [
          {
            startDate: {
              $lte: new Date(startDate).setUTCHours(0, 0, 0, 0),
            },
            endDate: {
              $gte: new Date(endDate).setUTCHours(0, 0, 0, 0),
            },
          },
        ],
      })
      .session(opts.session);
  }

  findStartDateAndEndDate(dateRange: Date[]) {
    dateRange.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

    const startDate = new Date(dateRange[0]);
    startDate.setUTCHours(0, 0, 0, 0);

    const endDate = new Date(dateRange[dateRange?.length - 1]);
    endDate.setDate(endDate.getDate() + 1);
    endDate.setUTCHours(0, 0, 0, 0);

    return { startDate, endDate };
  }

  // create Block Date For UI Change Add Transactions

  /**
   * Creates block dates with transaction support
   * Handles overlap checking and date range creation
   */
  async createBlockDateWithTransaction(
    propertyDetail: any,
    dateRanges: Date[][],
    createPropertyBlockDateDto: CreatePropertyBlockDateDto,
  ) {
    // Non-transactional implementation to prevent WiredTiger cache issues
    try {
      const createdBlockDates = [];

      // Generate unique block ID if not provided
      const blockId = createPropertyBlockDateDto?.blockId || generateRandomString(5);

      // Find start and end dates from the provided dates
      const { startDate, endDate } = this.findStartDateAndEndDate(createPropertyBlockDateDto.dates);

      // Check for overlapping records without a transaction
      const existingRecord = await this.findOverlappingRecord2(
        startDate,
        endDate,
        propertyDetail._id,
        createPropertyBlockDateDto.bookingId,
      );

      if (existingRecord?.length > 0) {
        // Mark existing overlapping records as deleted
        const pullIds = existingRecord.map((doc) => doc._id);
        if (pullIds?.length > 0) {
          await this.updatePropertyBlockDate(propertyDetail._id, [], pullIds);
        }
      }

      // Create the consolidated/new block date record
      const newBlockDate = await this.createBlockdates({
        blockType: createPropertyBlockDateDto.blockType,
        reason: createPropertyBlockDateDto.reason,
        startDate,
        endDate,
        propertyId: propertyDetail._id,
        propertySerialId: createPropertyBlockDateDto.propertySerialId,
        blockId,
      });
      createdBlockDates.push(...newBlockDate);

      return createdBlockDates;
    } catch (error) {
      throw new BadRequestException(error.message || 'Failed to create block dates');
    }
  }

  async getBlockDateList(propertyId: Types.ObjectId, from?: string, to?: string) {
    let dateCondition = {};

    if (from && to) {
      const fromDate = new Date(from);
      fromDate.setHours(0, 0, 0, 0);

      const toDate = new Date(to);
      toDate.setHours(23, 59, 59, 999);

      dateCondition = {
        startDate: {
          $lte: toDate,
        },
        endDate: {
          $gte: fromDate,
        },
      };
    }

    const findCondition = {
      propertyId,
      status: true,
      deleted: false,
      ...dateCondition,
    };
    return await this.model.find(findCondition).lean().exec();
  }

  async getMultipleBlockDateList(propertyIds: Types.ObjectId[]) {
    const findCondition = {
      propertyId: { $in: propertyIds }, // Match multiple property IDs
      status: true,
      deleted: false,
    };
    return await this.model.find(findCondition).exec();
  }

  async deleteBlockDateBlockId(blockId: string): Promise<any> {
    return await this.model.deleteMany({ blockId: blockId });
  }

  async createBulkPropertyBlock(
    propertyDetails,
    blockDates,
    createPropertyBlockDateDto: CreatePropertyBlockDateDto,
  ) {
    const session = await this.model.startSession();
    session.startTransaction();

    try {
      const opts = { session };
      const createdBlocks = [];
      const generateBlockId = generateRandomString(5);

      for (const blockDate of (blockDates || [])?.flat()) {
        const checkInTime = convertTo24Hour(propertyDetails?.checkIn);
        const checkOutTime = convertTo24Hour(propertyDetails?.checkOut);

        let startDate = new Date(blockDate);
        startDate = new Date(startDate.toISOString().split('T')[0] + 'T' + checkInTime + 'Z');
        let endDate = new Date(startDate);
        endDate.setDate(endDate.getDate() + 1);
        endDate = new Date(endDate.toISOString().split('T')[0] + 'T' + checkOutTime + 'Z');

        const existingRecord = await this.findOverlappingRecord(
          startDate,
          endDate,
          propertyDetails?._id,
        );

        if (existingRecord?.length === 0) {
          const newBlockDate = await this.createBlockdates(
            {
              blockType: createPropertyBlockDateDto?.blockType,
              reason: createPropertyBlockDateDto?.reason,
              startDate: startDate,
              endDate: endDate,
              propertyId: propertyDetails?._id,
              propertySerialId: createPropertyBlockDateDto?.propertySerialId,
              blockId: generateBlockId,
            },
            opts,
          );
          createdBlocks.push(...newBlockDate);
        }
      }

      await session.commitTransaction();
      session.endSession();
      return createdBlocks;
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      throw new BadRequestException(error.message || 'Transaction failed');
    }
  }

  async getBlockDatesUsingBlockId(blockId: string) {
    return await this.model.find({ blockId: blockId, status: true, deleted: false }).exec();
  }

  async changeblockStatus(bookingId: Types.ObjectId) {
    const result = await this.model
      .updateMany({ bookingId: bookingId }, { blockType: BlockType?.BOOKING })
      .exec();
    return result;
  }

  async updateBlockDateReasonsById(blockDateReasonsDto: UpdateBlockDateReasonsByIdDto) {
    return await this.model
      .updateMany(
        { blockId: blockDateReasonsDto.blockId },
        { reason: blockDateReasonsDto.reason }
      )
      .exec();
  }

  async updateBlockDateReasons(blockDateReasonsDto: UpdateBlockDateReasonsDto) {
    return await this.model
      .updateMany(
        { blockId: { $in: blockDateReasonsDto.blockIds } },
        { reason: blockDateReasonsDto.reason }
      )
      .exec();
  }

  async updateBlockDateBlockType(data: any) {
    return await this.model.updateMany({ bookingId: data.bookingId }, { blockType: data.blockType, reason: data.reason }).exec();
  }

  async unblockOtherOtaBookingByBookingId(propertyId: string, bookingId: string) {
    return await this.model.updateMany({ propertyId: propertyId, bookingId: bookingId }, {
      status: false,
      deleted: true,
    }).exec();
  }

  async softDeleteMany(query: any) {
    return await this.model.updateMany(query, {
      status: false,
      deleted: true,
    }).exec();
  }
}
