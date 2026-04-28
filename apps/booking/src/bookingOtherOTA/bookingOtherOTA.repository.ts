import { Model, PipelineStage, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository, BookingStatus, sendResponse, UserDocument } from '@app/common';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { BookingOtherOTADocument, CancellationPriceDetails } from '@app/common/models';
import {
  CreateOtherOTABookingDto,
  MarkAsOtherOTAPaidBodyDto,
  UpdateBookingFromCMDto,
} from './dto/createBookingOtherOTA.dto';
import { ObjectId } from 'mongodb';
import { GetOtherOTABookingDetailsDto } from './dto/getOtherOTABookingDetails.dto';
import {
  getBookingStatus,
  getBookingStatusForAggragtion,
  getSalesStatusForAggregation,
} from '../utils';
import { UpdatePayoutAmountDto } from './dto/updatePayoutAmount.dto';
import { OtherOTALogRepository } from './otherOTALog.repository';

@Injectable()
export class BookingOtherOTARespository extends AbstractRepository<BookingOtherOTADocument> {
  protected readonly logger = new Logger(BookingOtherOTADocument.name);

  constructor(
    @InjectModel(BookingOtherOTADocument.name)
    bookingOtherOTAModel: Model<BookingOtherOTADocument>,
    private readonly otherOTALogRepo: OtherOTALogRepository,
  ) {
    super(bookingOtherOTAModel);
  }

  async createBookingOtherOTA(
    createBookingOtherOTADto: CreateOtherOTABookingDto,
    propertyOwnerId: ObjectId,
  ) {
    const data = {
      ...createBookingOtherOTADto,
      bookingStatus: BookingStatus.SUCCESS,
      paidAmount: createBookingOtherOTADto.priceDetails.totalAmount,
      balanceAmount: 0,
      checkInDate: new Date(createBookingOtherOTADto.checkInDate),
      checkOutDate: new Date(createBookingOtherOTADto.checkOutDate),
      channelManagerBookingId: createBookingOtherOTADto?.channelManagerBookingId,
      userPayouts: [
        {
          userType: 'property_owner',
          amount: createBookingOtherOTADto.priceDetails.ownerPayout,
          percentage: 0,
          isPaid: false,
          status: true,
          userId: propertyOwnerId,
        },
      ],
    };

    return await this.model.create(data);
  }

  async cancelBookingOtherOTA(_id: string, cancelOTABookingDto: CancellationPriceDetails) {
    const data = await this.findOne({ _id: new ObjectId(_id) });

    if (!data) {
      throw new BadRequestException('Booking not found');
    }

    const userPayouts = (data?.userPayouts ?? []).map((el) => ({
      ...el,
      ...(el.userType === 'property_owner' ? { status: false } : {}),
    }));

    const propertyOwnerId = userPayouts.find((f) => f.userType === 'property_owner')?.userId;

    userPayouts.push({
      userType: 'property_owner',
      amount: Number(cancelOTABookingDto?.ownerPayout) || 0,
      percentage: null,
      isPaid: false,
      status: true,
      paidOn: null,
      userId: propertyOwnerId,
    });

    return await this.findOneAndUpdate(
      { _id: new ObjectId(_id) },
      {
        bookingStatus: BookingStatus.CANCELLED,
        cancellationPriceDetails: cancelOTABookingDto,
        userPayouts,
      },
    );
  }

  async getOtherOTABooking(getOtherOTABookingDetailsDto: GetOtherOTABookingDetailsDto) {
    const {
      page: pageReq,
      pageSize: pageSizeReq,
      search,
      status,
      checkIn,
      checkOut,
      source,
      salesStatus,
    } = getOtherOTABookingDetailsDto;
    console.log(getOtherOTABookingDetailsDto, 'getOtherOTABookingDetailsDto');

    const filter = {
      $and: [
        ...(search
          ? [
            {
              sourceBookingId: {
                $regex: search || '',
                $options: 'i',
              },
            },
          ]
          : []),
        ...(checkIn && checkOut
          ? [
            {
              $expr: {
                $and: [
                  {
                    $gte: [{ $toDate: '$checkOutDate' }, { $toDate: checkIn }],
                  },
                  {
                    $lte: [{ $toDate: '$checkOutDate' }, { $toDate: checkOut }],
                  },
                ],
              },
            },
          ]
          : []),

        ...(source ? [{ source }] : []),
        ...(getOtherOTABookingDetailsDto.propertyIds?.length
          ? [
            {
              propertyId: {
                $in: getOtherOTABookingDetailsDto.propertyIds.map((id) => new Types.ObjectId(id)),
              },
            },
          ]
          : []),
        { status: true },
      ],
    };

    const page = Number(pageReq) || 1;
    const pageSize = Number(pageSizeReq) || 10;

    const pipeline: PipelineStage[] = [{ $match: filter }];

    const currentUTCDate = new Date(new Date().toISOString());

    pipeline.push(...getBookingStatusForAggragtion());
    if (status) {
      pipeline.push({
        $match: {
          tripStatus: status,
        },
      });
    }
    pipeline.push(...getSalesStatusForAggregation(currentUTCDate));

    if (salesStatus) {
      pipeline.push({
        $match: {
          salesStatus,
        },
      });
    }

    const data = await this.model
      .aggregate(pipeline)
      .sort({ createdAt: 'desc' })
      .project({
        _id: 1,
        sourceBookingId: 1,
        source: 1,
        checkInDate: 1,
        checkOutDate: 1,
        bookingContactDetail: 1,
        priceDetails: 1,
        userPayouts: 1,
        tripStatus: 1,
        salesStatus: 1,
        propertyId: 1,
        bookingStatus: 1,
        cancellationPriceDetails: 1,
        createdAt: 1,
      })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .exec();
    const count = await this.model.countDocuments(filter);

    return {
      data,
      totalCount: count,
      totalPage: +Math.floor((count - 1) / pageSize) + 1 || 0,
      pageSize: +pageSize,
    };
  }

  async markPayoutAsPaid(markAsPaidBodyDto: MarkAsOtherOTAPaidBodyDto) {
    const { id, userType } = markAsPaidBodyDto;

    const bookingDetails = await this.findOne({ _id: id });
    const userPayouts = bookingDetails?.userPayouts;

    const updateIndex = userPayouts.findIndex(
      (el) => el.userType === userType && el.status === true,
    );
    if (updateIndex === -1) {
      throw new BadRequestException('userPayout Not found');
    }

    userPayouts[updateIndex].isPaid = true;
    userPayouts[updateIndex].paidOn = new Date();

    await this.findOneAndUpdate({ _id: id }, { userPayouts });

    return {
      userPayouts,
      bookingDetails,
    };
  }

  async getPayoutSummary(payoutFilter) {
    const pipeline: PipelineStage[] = [];

    const filter = {
      $and: [
        {
          bookingStatus: { $in: ['success', 'cancelled'] },
        },
        payoutFilter,
      ],
    };
    pipeline.push({
      $match: filter,
    });

    pipeline.push({
      $addFields: {
        ownerPayout: {
          $cond: {
            if: {
              $eq: ['$bookingStatus', 'success'],
            },
            then: '$priceDetails.ownerPayout',
            else: '$cancellationPriceDetails.ownerPayout',
          },
        },
      },
    });

    pipeline.push({
      $project: {
        checkInDate: 1,
        checkOutDate: 1,
        bookingStatus: 1,
        ownerPayout: 1,
        userPayouts: 1,
      },
    });

    pipeline.push(...getBookingStatusForAggragtion());
    pipeline.push(...getSalesStatusForAggregation(new Date(new Date().toISOString())));

    pipeline.push({
      $group: {
        _id: '$salesStatus',
        totalValue: { $sum: '$ownerPayout' },
        count: { $sum: 1 },
      },
    });

    pipeline.push({
      $group: {
        _id: null,
        pendingPayout: {
          $sum: {
            $cond: [{ $eq: ['$_id', 'Pending Payout'] }, '$totalValue', 0],
          },
        },
        upcomingPayout: {
          $sum: {
            $cond: [{ $eq: ['$_id', 'Upcoming Pay'] }, '$totalValue', 0],
          },
        },
        pendingPayoutCount: {
          $sum: {
            $cond: [{ $eq: ['$_id', 'Pending Payout'] }, '$count', 0],
          },
        },
        upcomingPayoutCount: {
          $sum: {
            $cond: [{ $eq: ['$_id', 'Upcoming Pay'] }, '$count', 0],
          },
        },
      },
    });

    const data = await this.model.aggregate(pipeline);

    return { ...data?.[0], _id: undefined };
    // return data;
  }

  async createCMBooking(createBookingOtherOTADto: CreateOtherOTABookingDto) {
    const data = {
      ...createBookingOtherOTADto,
      paidAmount: createBookingOtherOTADto.priceDetails.totalAmount,
      balanceAmount: 0,
      checkInDate: new Date(createBookingOtherOTADto.checkInDate),
      checkOutDate: new Date(createBookingOtherOTADto.checkOutDate),
    };

    this.otherOTALogRepo.log({
      method: 'createCMBooking',
      step: 'DB_INSERT',
      message: 'Inserting new CM booking document',
      sourceBookingId: createBookingOtherOTADto?.sourceBookingId,
      propertyId: createBookingOtherOTADto?.propertyId?.toString(),
      data,
    });

    const createBooking = await this.model.create(data);

    this.otherOTALogRepo.log({
      method: 'createCMBooking',
      step: 'DB_INSERT_DONE',
      message: 'CM booking inserted successfully',
      sourceBookingId: createBooking?.sourceBookingId,
      propertyId: createBookingOtherOTADto?.propertyId?.toString(),
      data: { _id: createBooking?._id },
    });

    return createBooking;
  }

  async getOtherOtaBookingInfo(_id: Types.ObjectId) {
    return await this.model.findById({ _id }, {}, { lean: true });
  }

  async getBookingDetail(_id: Types.ObjectId[]) {
    const bookingDetail = await this.model.find({ _id: { $in: _id } });

    if (!bookingDetail) {
      throw new BadRequestException('Booking not found');
    }

    return bookingDetail;
  }

  async updateUserPayoutDetails(updatePayoutAmountDto: UpdatePayoutAmountDto) {
    const getBookingDetail = await this.model
      .findOne({
        _id: new ObjectId(updatePayoutAmountDto?.bookingId),
        status: true,
        deleted: false,
      })
      .exec();
    console.log(getBookingDetail, 'getBookingDetail');

    if (!getBookingDetail) {
      throw new BadRequestException('Booking Detail Not Found');
    }

    if (getBookingDetail?.bookingStatus === 'success') {
      await this.model.updateOne(
        { _id: new ObjectId(updatePayoutAmountDto?.bookingId), status: true, deleted: false },
        {
          $set: {
            'priceDetails.homeyhutsFees': updatePayoutAmountDto?.homeyhutsFees,
            'priceDetails.ownerPayout': updatePayoutAmountDto?.ownerPayout,
            'priceDetails.totalAmount': updatePayoutAmountDto?.totalAmount,
            paidAmount: updatePayoutAmountDto?.totalAmount,
            balanceAmount: 0,
          },
        },
      );
    }

    if (getBookingDetail?.bookingStatus === 'cancelled') {
      await this.model.updateOne(
        { _id: new ObjectId(updatePayoutAmountDto?.bookingId), status: true, deleted: false },
        {
          $set: {
            'cancellationPriceDetails.homeyhutsFees': updatePayoutAmountDto?.homeyhutsFees,
            'cancellationPriceDetails.ownerPayout': updatePayoutAmountDto?.ownerPayout,
          },
        },
      );
    }

    if (updatePayoutAmountDto?.ownerPayout) {
      const updatedUserPayouts = getBookingDetail.userPayouts.map((payout) => ({
        ...payout,
        status: false,
      }));

      updatedUserPayouts.push({
        userType: 'property_owner',
        amount: updatePayoutAmountDto.ownerPayout,
        percentage: null,
        isPaid: false,
        status: true,
        paidOn: null,
        userId: updatedUserPayouts.find((payout) => payout.userType === 'property_owner')?.userId,
      });

      await this.model.updateOne(
        { _id: new ObjectId(updatePayoutAmountDto?.bookingId), status: true, deleted: false },
        {
          $set: {
            userPayouts: updatedUserPayouts,
          },
        },
      );
    }

    return sendResponse('User Payout Updated Successfully');
  }

  async getOtaBookingHost(propertyIds?: Types.ObjectId[], user?: UserDocument) {
    let result;
    if ((user?.userType as any)?.code !== 'admin') {
      result = await this.model.distinct('source', { propertyId: { $in: propertyIds } });
    } else {
      result = await this.model.distinct('source', {});
    }

    // Remove 'otherotabooking' if present
    result = result.filter((source) => source !== 'otherotabooking');

    // Replace 'makemytrip' and 'goibibo' with 'MakeMyTrip / Goibibo'
    const hasMakeMyTrip = result.includes('makemytrip');
    const hasGoibibo = result.includes('goibibo');
    
    if (hasMakeMyTrip || hasGoibibo) {
      result = result.filter((source) => source !== 'makemytrip' && source !== 'goibibo');
      result.push('MMT/Goibibo');
    }

    // Add homeyhuts as a source option if not already present
    if (!result.includes('homeyhuts')) {
      result.push('homeyhuts');
    }

    return result;
  }

  async getHomeyhutsBookings(propertyIds?: Types.ObjectId[], user?: UserDocument) {
    let filter = {};
    if ((user?.userType as any)?.code !== 'admin') {
      filter = { propertyId: { $in: propertyIds } };
    }

    const homeyhutsBookings = await this.model.find({
      ...filter,
      source: 'homeyhuts',
      status: true,
      deleted: false,
    }).countDocuments();

    return homeyhutsBookings;
  }

  async updateBookingFromCM(updateBookingFromCMDto: UpdateBookingFromCMDto) {
    const filter = {
      sourceBookingId: updateBookingFromCMDto?.sourceBookingId,
      status: true,
      deleted: false,
    };
    const update = { $set: { ...updateBookingFromCMDto } };

    this.otherOTALogRepo.log({
      method: 'updateBookingFromCM',
      step: 'DB_FIND_AND_UPDATE',
      message: 'Running findOneAndUpdate on booking',
      sourceBookingId: updateBookingFromCMDto?.sourceBookingId,
      propertyId: updateBookingFromCMDto?.propertyId?.toString(),
      data: { filter, update },
    });

    const result = await this.model.findOneAndUpdate(filter, update);

    if (!result) {
      this.otherOTALogRepo.log({
        method: 'updateBookingFromCM',
        step: 'DB_NO_MATCH',
        message: 'findOneAndUpdate returned null — no document matched the filter',
        sourceBookingId: updateBookingFromCMDto?.sourceBookingId,
        propertyId: updateBookingFromCMDto?.propertyId?.toString(),
        level: 'warn',
      });
    } else {
      this.otherOTALogRepo.log({
        method: 'updateBookingFromCM',
        step: 'DB_UPDATE_RESULT',
        message: 'Document updated — returning pre-update snapshot',
        sourceBookingId: updateBookingFromCMDto?.sourceBookingId,
        propertyId: updateBookingFromCMDto?.propertyId?.toString(),
        data: { _id: result?._id, oldCheckInDate: result?.checkInDate, oldCheckOutDate: result?.checkOutDate },
      });
    }

    return result;
  }

  async addNotes(id: Types.ObjectId, notes: string) {
    const booking = await this.model.findById(id);
    if (!booking) {
      throw new BadRequestException('Booking not found');
    }
    await this.model.findOneAndUpdate({ _id: id }, { notes });
    return { message: 'Notes added successfully!' };
  }
}
