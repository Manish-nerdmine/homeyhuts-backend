import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  DirectOfflineBookingModel,
  ContactDetails,
  GuestDetails,
  GSTDetails,
  BookingStatus,
  BookingLog,
} from '@app/common';
import { AttachmentFile } from 'apps/booking/src/dto/createBooking.dto';

@Injectable()
export class DirectOfflineBookingRepository {
  constructor(private readonly directOfflineBookingModel: DirectOfflineBookingModel) {}

  async createDirectOfflineBooking(
    checkInDate: Date,
    checkOutDate: Date,
    bookingContactDetail: ContactDetails,
    bookingAgentName: string | undefined,
    guestDetails: GuestDetails,
    propertyId: string,
    totalAmount: number,
    userId: Types.ObjectId,
    gstDetails?: GSTDetails,
    advanceAmount?: number,
    balanceAmount?: number,
    internalNotes?: string,
    notesForGuest?: string,
    attachments?: AttachmentFile[],
    tax?: number,
    bookingLogs?: any,
  ) {
    return this.directOfflineBookingModel.create({
      checkInDate,
      checkOutDate,
      bookingContactDetail,
      bookingAgentName,
      guestDetails,
      propertyId,
      gstDetails,
      totalAmount,
      userId,
      advanceAmount,
      balanceAmount,
      internalNotes,
      notesForGuest,
      bookingStatus: BookingStatus.CREATED,
      attachments,
      tax,
      bookingLogs: [bookingLogs],
    });
  }

  async getDirectOfflineBookingByUserId(userId: Types.ObjectId) {
    return this.directOfflineBookingModel.find({ userId });
  }
  async getDirectOfflineBookingByPropertyId(
    propertyId: Types.ObjectId,
    checkInDate: Date,
    checkOutDate: Date,
  ) {
    return this.directOfflineBookingModel.findOne({
      propertyId,
      checkInDate,
      checkOutDate,
      status: true,
      deleted: false,
      bookingStatus: BookingStatus.SUCCESS,
    });
  }

  async getDirectOfflineBookingByBookingUserId(
    userId: Types.ObjectId,
    page: number,
    pageSize: number,
  ) {
    const result = await this.directOfflineBookingModel
      .aggregate([
        {
          $facet: {
            data: [
              {
                $match: { userId: new Types.ObjectId(userId), status: true, deleted: false },
              },
              {
                $skip: (page - 1) * pageSize,
              },
              {
                $limit: +pageSize,
              },
              {
                $project: {
                  _id: 1,
                  checkInDate: 1,
                  checkOutDate: 1,
                  bookingContactDetail: 1,
                  bookingAgentName: 1,
                  guestDetails: 1,
                  propertyId: 1,
                  gstDetails: 1,
                  totalAmount: 1,
                  userId: 1,
                  advanceAmount: 1,
                  balanceAmount: 1,
                  internalNotes: 1,
                  notesForGuest: 1,
                },
              },
            ],
            total: [
              {
                $match: { userId: new Types.ObjectId(userId) },
              },
              {
                $count: 'count',
              },
            ],
          },
        },
      ])
      .exec();

    return {
      data: result[0].data,
      total: result[0].total[0]?.count || 0,
    };
  }

  async updateDirectOfflineBooking(id: Types.ObjectId, data: any) {
    return this.directOfflineBookingModel.findOneAndUpdate({ _id: id }, data, { new: true });
  }

  async getDirectOfflineBookingById(id: Types.ObjectId) {
    return this.directOfflineBookingModel.findOne({ _id: id });
  }

  async deleteDirectOfflineBooking(id: Types.ObjectId) {
    return this.directOfflineBookingModel.findOneAndUpdate(
      { _id: id },
      { bookingStatus: BookingStatus.CANCELLED, deletedAt: new Date() },
    );
  }

  async getBookingDetailsByBookingNumber(
    page: number,
    pageSize: number,
    search: string,
    sort: string,
    sortBy: string,
    checkIn: string,
    checkOut: string,
    propertyIds?: string[],
    propertyId?: string,
  ) {
    let searchQuery: any = {
      status: true,
      deleted: false,
    };

    // Build search conditions
    const conditions: any[] = [];

    if (search) {
      conditions.push({
        $or: [
          { 'bookingContactDetail.firstName': { $regex: search, $options: 'i' } },
          { 'bookingContactDetail.lastName': { $regex: search, $options: 'i' } },
          { 'bookingContactDetail.email': { $regex: search, $options: 'i' } },
          { 'bookingContactDetail.phone': { $regex: search, $options: 'i' } },
          { bookingAgentName: { $regex: search, $options: 'i' } },
          { formattedBookingId: { $regex: search, $options: 'i' } },
        ],
      });
    }

    if (checkIn && checkOut) {
      conditions.push({
        $expr: {
          $and: [
            { $gte: [{ $toDate: '$checkInDate' }, { $toDate: checkIn }] },
            { $lte: [{ $toDate: '$checkOutDate' }, { $toDate: checkOut }] },
          ],
        },
      });
    }

    if (propertyIds && propertyIds.length > 0) {
      const propertyIdsArray = propertyIds.map((id) => new Types.ObjectId(id));
      conditions.push({ propertyId: { $in: propertyIdsArray } });
    }

    if (propertyId) {
      conditions.push({ propertyId: new Types.ObjectId(propertyId) });
    }

    // Combine all conditions with $and if there are multiple conditions
    if (conditions.length > 0) {
      searchQuery = {
        $and: [searchQuery, ...conditions],
      };
    }

    const result = await this.directOfflineBookingModel.aggregate([
      { $match: searchQuery },
      {
        $sort: sortBy && sort ? { [sortBy]: sort === 'asc' ? 1 : -1 } : { bookingId: -1 },
      },
      {
        $facet: {
          data: [
            {
              $project: {
                _id: 1,
                checkInDate: 1,
                checkOutDate: 1,
                bookingContactDetail: 1,
                bookingAgentName: 1,
                formattedBookingId: 1,
                guestDetails: 1,
                bookingId: 1,
                propertyId: 1,
                gstDetails: 1,
                totalAmount: 1,
                advanceAmount: 1,
                balanceAmount: 1,
                notesForGuest: 1,
                bookingStatus: 1,
                bookingLogs: 1,
                attachments: 1,
              },
            },
            { $skip: (page - 1) * pageSize },
            { $limit: +pageSize },
          ],
          total: [{ $count: 'count' }],
        },
      },
    ]);
    return {
      data: result[0].data,
      total: result[0].total[0]?.count || 0,
      page: +page,
      pageSize: +pageSize,
    };
  }

  async getBookingById(_id: string) {
    return this.directOfflineBookingModel.findOne({ _id: new Types.ObjectId(_id) });
  }

  async find(filter: any) {
    return this.directOfflineBookingModel.find(filter);
  }

  async getBookingByBookingId(bookingId: number) {
    return this.directOfflineBookingModel.findOne({ bookingId });
  }
}
