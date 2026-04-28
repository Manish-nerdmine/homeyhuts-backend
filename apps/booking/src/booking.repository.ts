import {
  AUTH_SERVICE,
  AbstractRepository,
  BookedVia,
  BookingStatus,
  PROPERTY_SERVICE,
  UserDocument,
  expireTimeIST,
  propertyMasterSettingIDS
} from '@app/common';
import { BookingDocument, BookingDocumentType } from '@app/common/models/booking.schema';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { InjectModel } from '@nestjs/mongoose';
import { ObjectId } from 'mongodb';
import { Model, now, PipelineStage, Types } from 'mongoose';
import { async, filter, lastValueFrom } from 'rxjs';

import dayjs from 'dayjs';
import { CreateEmergencyDetails } from './dto/addEmergencyDetails.dto';
import { CreateGuestDetails } from './dto/createGuestDetails.dto';
import {
  DeclinedBookingRequestDto,
  GetBookingEarningStatementsDto,
  GetBookingRequestDto,
  GetInvoicesDto,
  GetReservationList,
  GetReservationSummaryDto,
  GetTravelAgentBookingList,
} from './dto/earningStatements.dto';
import { ExcelDetailsDto } from './dto/excelDetails.dto';
import { GetBookingDetailsDto } from './dto/getBookingDetails.dto';
import { GetBookingStatusCountDto, GetHostBookingListDto } from './dto/getBookingListDetails.dto';
import { GetTransactionListDto } from './dto/getTransactionList.dto';
import { MarkAsPaidBodyDto, SalesStatementDto } from './dto/salesStatement.dto';
import {
  getBookingStatus,
  getBookingStatusForAggragtion,
  getSalesStatusForAggregation,
  buildArrivingSoonMatchCondition,
  buildBookingRequestMatchCondition,
} from './utils';

@Injectable()
export class BookingRespository extends AbstractRepository<BookingDocument> {
  protected readonly logger = new Logger(BookingDocument.name);

  constructor(
    @InjectModel(BookingDocument.name) bookingModel: Model<BookingDocument>,
    @Inject(PROPERTY_SERVICE)
    private readonly propertyClient: ClientProxy,
    @Inject(AUTH_SERVICE) private readonly authClient: ClientProxy,
    // @Inject(TRAVEL_AGENT_SERVICE)
    // private readonly travelAgentClient: ClientProxy,
  ) {
    super(bookingModel);
  }

  async createBooking(bookingData: {
    bookingDetails: any;
    priceData: any;
    commissionAmount: any;
    earningPayoutDetails: any;
    userPayouts: any;
  }) {
    const { bookingDetails, priceData, commissionAmount, earningPayoutDetails, userPayouts } =
      bookingData;

    const booking = await this.model.create({
      ...bookingDetails,
      bookingAmount: priceData?.totalPrice,
      priceDetails: priceData,
      commissionAmount,
      earningPayoutDetails,
      userPayouts,
      bookingDate: new Date(),
    });

    return booking;
  }

  async getBookingDetails({ bookingNo }) {
    const bookingDetails = await this.model.findOne({ bookingId: bookingNo }).exec();
    if (bookingDetails) {
      return bookingDetails;
    }
    throw new BadRequestException('No Booking Details');
  }

  async updateBooking(_id: Types.ObjectId, data: Partial<BookingDocumentType>) {
    return await this.model.updateOne({ _id: _id }, { $set: data }, { lean: true });
  }

  async getBookingDetailsByBookingId(bookingId) {
    const bookingdetail = await this.model.findOne({ _id: bookingId }).exec();

    if (bookingdetail) {
      return bookingdetail;
    }

    throw new BadRequestException('No Bookings');
  }

  async addGuestDetails(_id: Types.ObjectId, createGuestDetails: CreateGuestDetails) {
    return await this.model.findOneAndUpdate(
      { _id: _id },
      {
        $push: {
          guestInformation: {
            fullName: createGuestDetails?.fullName,
            email: createGuestDetails?.email,
          },
        },
      },
      { new: true },
    );
  }

  async deleteGuestInformationById(bookingId: string, guestId: string) {
    await this.model
      .updateOne({ _id: bookingId }, { $pull: { guestInformation: { _id: guestId } } })
      .exec();
  }

  async addEmergencyDetails(_id: Types.ObjectId, createEmergencyDetails: CreateEmergencyDetails) {
    return await this.model.findOneAndUpdate(
      { _id: _id },
      {
        $push: {
          emergencyContactInformation: {
            fullName: createEmergencyDetails?.fullName,
            phone: createEmergencyDetails?.phone,
            countryCode: createEmergencyDetails?.countryCode,
          },
        },
      },
      { new: true },
    );
  }

  async deleteGuestEmergencyById(bookingId: string, guestId: string) {
    await this.model
      .updateOne({ _id: bookingId }, { $pull: { emergencyContactInformation: { _id: guestId } } })
      .exec();
  }

  async getTripList(user: UserDocument, getBookingDetailsDto: GetBookingDetailsDto) {
    const { page, pageSize, sortId, sortBy, search, status, checkIn, checkOut, bookedVia } =
      getBookingDetailsDto;
    const isAdmin = user?.isAdmin || false;
    let requestCondition = {};
    let bookingRequestStatus = {};

    // for re build

    if (!status && !isAdmin) {
      const data = await this.model.find({ userId: user?._id }).limit(pageSize).lean(); // Use `lean()` for better performance

      return {
        data: data,
        totalCount: data.length,
        totalPage: Math.ceil(data.length / pageSize) || 1,
        pageSize: pageSize,
      };
    }

    if (status === 'bookingRequests') {
      bookingRequestStatus = {
        'ConfirmationPipeline.requestStatus': {
          $in: ['PENDING', 'APPROVED', 'EXPIRED', 'DECLINED', 'CANCELLED'],
        },
        // 'ConfirmationPipeline.requestStatus': {
        //   $exists: true,
        //   $ne: null,
        //   $not: { $size: 0 }
        // }
      };
      requestCondition = {
        'ConfirmationPipeline.requestStatus': {
          $in: ['PENDING', 'APPROVED', 'EXPIRED', 'DECLINED', 'CANCELLED'],
        },
      };
    } else {
      requestCondition = {
        bookingStatus: { $in: ['success', 'cancelled'] },
      };
    }

    let matchCondition: any = {
      ...requestCondition, // No `$match`, just conditions
      $and: [
        {
          $or: [
            { bookingId: parseInt(search) || '' },
            { formattedBookingId: { $regex: search || '', $options: 'i' } },
            { 'bookingContactDetail.firstName': { $regex: search || '', $options: 'i' } },
            { 'bookingContactDetail.phone': { $regex: search || '', $options: 'i' } },
          ],
        },
        ...(checkIn && checkOut
          ? [
            { $expr: { $gte: [{ $toDate: '$checkInDate' }, { $toDate: checkIn }] } },
            { $expr: { $lte: [{ $toDate: '$checkInDate' }, { $toDate: checkOut }] } },
          ]
          : []),
      ],
      ...(status && status !== 'bookingRequests' ? { tripStatus: status } : {}),
      ...(bookedVia ? { bookedVia } : {}),
    };

    if (!isAdmin) {
      matchCondition = {
        $and: [
          { ...requestCondition },
          { userId: new ObjectId(user?._id) },
          {
            $or: [
              { bookingId: !isNaN(parseInt(search)) ? parseInt(search) : undefined },
              { formattedBookingId: { $regex: search || '', $options: 'i' } },
              { 'bookingContactDetail.firstName': { $regex: search || '', $options: 'i' } },
              { 'bookingContactDetail.phone': { $regex: search || '', $options: 'i' } },
            ].filter(Boolean),
          },
          ...(status && status !== 'bookingRequests' ? [{ tripStatus: status }] : []),
        ],
      };
    }

    const sort: any = sortId ? { [sortId]: sortBy } : { createdAt: -1 };

    const aggregationPipeline = [
      ...getBookingStatusForAggragtion(),
      { $match: matchCondition }, // Now, `matchCondition` is properly structured
      { $sort: sort },
      {
        $facet: {
          data: [{ $skip: (page - 1) * pageSize }, { $limit: Number(pageSize) }],
          metaData: [{ $count: 'total' }],
        },
      },
      {
        $project: {
          data: 1,
          total: { $ifNull: [{ $arrayElemAt: ['$metaData.total', 0] }, 0] },
        },
      },
    ];

    const getBookingDetailsWithStatus = await this.model.aggregate(aggregationPipeline);

    const propertyIds = getBookingDetailsWithStatus?.[0]?.data.map((el) => el.propertyId);
    try {
      const contextDatas = this.propertyClient.send('getPropertySerialIds', propertyIds);
      const propertyDetail = await lastValueFrom(contextDatas);

      getBookingDetailsWithStatus?.[0]?.data.forEach((booking) => {
        const propertyDetailMatch = propertyDetail?.find(
          (detail) => detail.propertyDetail?._id == booking.propertyId,
        );
        if (propertyDetailMatch) {
          booking.propertyDetail = {
            ...propertyDetailMatch.propertyDetail,
            propertyImage: propertyDetailMatch.propertyImage,
            propertyAddress: propertyDetailMatch.propertyAddress,
            hostUserList: propertyDetailMatch.hostUserList,
          };
          booking.expireTime = expireTimeIST(dayjs(booking?.bookingDate).format('hh mm'));
        }
      });
    } catch (error) {
      console.log('error', error);
    }

    return {
      data: getBookingDetailsWithStatus?.[0]?.data,
      totalCount: getBookingDetailsWithStatus?.[0]?.total,
      totalPage: Math.ceil(getBookingDetailsWithStatus?.[0]?.total / pageSize) || 0,
      PageSize: pageSize,
    };
  }

  async getTripListForChatBot(user: UserDocument, getBookingDetailsDto: GetBookingDetailsDto) {
    const { page, pageSize, sortId, sortBy, search, status, checkIn, checkOut } =
      getBookingDetailsDto;
    const isAdmin = user?.isAdmin || false;

    let matchCondition: any = {
      bookingStatus: { $in: ['success', 'cancelled'] },
      $or: [
        {
          bookingId: parseInt(search) || '',
        },
        {
          formattedBookingId: {
            $regex: search || '',
            $options: 'i',
          },
        },
        { 'bookingContactDetail.firstName': { $regex: search || '', $options: 'i' } },
        { 'bookingContactDetail.phone': { $regex: search || '', $options: 'i' } },
      ],
      ...(checkIn && checkOut
        ? {
          $and: [
            {
              $expr: {
                $gte: [{ $dateToString: { format: '%Y-%m-%d', date: '$checkInDate' } }, checkIn],
              },
            },
            {
              $expr: {
                $lte: [
                  { $dateToString: { format: '%Y-%m-%d', date: '$checkOutDate' } },
                  checkOut,
                ],
              },
            },
          ],
        }
        : {}),
      ...(status ? { tripStatus: status } : {}),
    };

    if (!isAdmin) {
      matchCondition = {
        bookingStatus: { $in: ['success', 'cancelled'] },
        userId: new ObjectId(user?._id),
        $or: [
          {
            bookingId: parseInt(search) || '',
          },
          {
            formattedBookingId: {
              $regex: search || '',
              $options: 'i',
            },
          },
          {
            'bookingContactDetail.firstName': {
              $regex: search || '',
              $options: 'i',
            },
          },
          {
            'bookingContactDetail.phone': {
              $regex: search || '',
              $options: 'i',
            },
          },
        ],
        ...(status ? { tripStatus: status } : {}),
      };
    }

    const sort: any = {};

    if (sortId) {
      sort[sortId] = sortBy;
    } else {
      sort['createdAt'] = -1;
    }

    const aggregationPipeline = [];

    aggregationPipeline.push(...getBookingStatusForAggragtion());

    aggregationPipeline.push({ $match: matchCondition });
    // aggregationPipeline.push({ $lookup:{
    //   from: 'propertydocuments',
    //   localField: 'propertyId',
    //   foreignField: '_id',
    //   as: 'propertyDetail',
    // }});

    aggregationPipeline.push({
      $facet: {
        data: [{ $sort: sort }, { $skip: (page - 1) * pageSize }, { $limit: +pageSize }],
        metaData: [
          {
            $count: 'total',
          },
        ],
      },
    });

    aggregationPipeline.push({
      $project: {
        data: { $ifNull: ['$data', []] },
        total: { $ifNull: [{ $arrayElemAt: ['$metaData.total', 0] }, 0] },
      },
    });

    const getBookingDetailsWithStatus = await this.model.aggregate(aggregationPipeline);

    const propertyIds = getBookingDetailsWithStatus?.[0]?.data.map((el) => el.propertyId);

    const propertyDetail = await lastValueFrom(
      this.propertyClient.send('getPropertySerialIds', propertyIds),
    );

    getBookingDetailsWithStatus?.[0]?.data.forEach((booking) => {
      if (Array.isArray(propertyDetail) && propertyDetail.length > 0) {
        const propertyDetailMatch = propertyDetail.find(
          (detail) => detail.propertyDetail?._id == booking.propertyId,
        );
        if (propertyDetailMatch) {
          // console.log('propertyDetailMatch', propertyDetailMatch);
          booking.propertyDetail = {
            ...propertyDetailMatch.propertyDetail,
            propertyImage: propertyDetailMatch.propertyImage,
            // propertyAddress: propertyDetailMatch.propertyAddress,
            hostUserList: propertyDetailMatch.hostUserList,
          };
        }
      }
    });

    const transformedData = getBookingDetailsWithStatus?.[0]?.data.map((booking) => {
      const propertyMatch = propertyDetail.find(
        (detail) => detail.propertyDetail?._id == booking.propertyId,
      );

      return {
        checkIn: booking.checkInDate,
        checkOut: booking.checkOutDate,
        paymentStatus: booking.paymentStatus,
        bookingStatus: booking.bookingStatus,
        bookingId: booking.bookingId.toString(),
        formattedBookingId: booking.formattedBookingId,
        paymentReferenceId: booking.paymentId,
        guestCount: booking?.guestDetails,
        // priceDetail: booking?.priceDetails,
        bookingAmount: booking?.bookingAmount.toString(),
        // remarks: booking.remarks || 'No remarks',
        tripStatus: booking?.tripStatus,
        propertyDetails: {
          propertySerialId: propertyMatch?.propertyDetail?.propertySerialId,
          title: propertyMatch?.propertyDetail?.title || '',
          // propertyAddress: propertyMatch?.propertyAddress,
          guestAllowed: propertyMatch?.guestAllowed,
          bed: propertyMatch?.bed,
          bedRoom: propertyMatch?.bedRoom,
          bathRoom: propertyMatch?.bathRoom,
          propertyImage: propertyMatch?.propertyImage?.fileUrl,
        },
      };
    });

    return {
      data: transformedData,
      totalCount: getBookingDetailsWithStatus?.[0]?.total,
      totalPage: +Math.floor((getBookingDetailsWithStatus?.[0]?.total - 1) / pageSize) + 1 || 0,
      PageSize: +pageSize,
    };
  }

  async createCancellation(cancellationData) {
    const booking = await this.model.findOneAndUpdate(
      { _id: cancellationData?.bookingId },
      {
        $set: {
          cancellationDetail: {
            cancellationType: cancellationData?.cancellationType,
            reason: cancellationData?.reason,
            totalPaidAmount: cancellationData?.totalPaidAmount,
            refundAmount: cancellationData?.refundAmount,
            cancellationPolicy: cancellationData?.cancellationPolicy,
            cancellationPolicyType: cancellationData?.cancellationPolicyType,
            cancellationPriceDetails: cancellationData?.cancellationPriceDetails,
            userId: cancellationData?.userId,
            cancellationDate: cancellationData?.cancellationDate,
            earningPayoutDetails: cancellationData?.earningPayoutDetails,
          },
        },
      },
      { new: true },
    );

    // Update ConfirmationPipeline separately — the `$` positional operator
    // requires the array field to be matched in the query filter.
    if (booking?.ConfirmationPipeline?.length > 0) {
      await this.model.updateOne(
        {
          _id: cancellationData?.bookingId,
          'ConfirmationPipeline.requestStatus': { $in: ['PENDING', 'APPROVED', 'PAYMENT_PENDING', 'CONFIRMED'] },
        },
        {
          $set: {
            'ConfirmationPipeline.$.requestStatus': 'CANCELLED',
            'ConfirmationPipeline.$.paymentStatus': 'cancel',
          },
        },
      );
    }

    return booking;
  }

  async getBookingsByPropertyId(propertyId: string) {
    const getBookingDate = await this.model
      .find({ propertyId: propertyId, bookingStatus: BookingStatus.SUCCESS })
      .lean(true)
      .select(['checkInDate', 'checkOutDate', 'bookingStatus']);
    const bookingsWithTripStatus = getBookingDate.map((booking) => {
      const tripStatus = getBookingStatus(booking);
      return { ...booking, tripStatus };
    });
    return bookingsWithTripStatus;
  }

  async getBookingDetail(bookingId: number) {
    return await this.model.findOne({ bookingId: bookingId });
  }

  async salesStatement(salesStatementDto: SalesStatementDto) {
    const { page, pageSize, sortId, sortBy, search, status } = salesStatementDto;
    let sort: any = { _id: -1 };
    let searchFilter = {};
    const pipeline = [];

    if (sortId) {
      sort[sortId] = sortBy;
    } else {
      sort['createdAt'] = -1;
    }

    if (sortId) sort = { [sortId]: sortBy == 'asc' ? 1 : -1 };

    if (search) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      searchFilter = {
        $and: [
          {
            formattedBookingId: {
              $regex: search || '',
              $options: 'i',
            },
          },
        ],
      };
    }
    // if (checkIn && checkOut) {
    //   // eslint-disable-next-line @typescript-eslint/no-unused-vars
    //   searchFilter = {
    //     $and: [
    //       {
    //         $expr: {
    //           $gte: [{ $dateToString: { format: '%Y-%m-%d', date: '$checkInDate' } }, checkIn],
    //         },
    //       },
    //       {
    //         $expr: {
    //           $lte: [{ $dateToString: { format: '%Y-%m-%d', date: '$checkOutDate' } }, checkOut],
    //         },
    //       },
    //     ],
    //   };
    // }

    pipeline.push(...getBookingStatusForAggragtion());
    if (status) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars

      searchFilter = {
        $and: [
          {
            tripStatus: status,
          },
        ],
      };
    }
    pipeline.push({
      $match: searchFilter,
    });

    pipeline.push(
      {
        $lookup: {
          from: 'promocodedocuments',
          localField: 'promoCodeId',
          foreignField: '_id',
          as: 'promo',
        },
      },
      {
        $unwind: {
          path: '$promo',
          preserveNullAndEmptyArrays: true,
        },
      },
    );

    pipeline.push({
      $facet: {
        metaData: [
          {
            $count: 'total',
          },
        ],
        records: [
          { $sort: sort },
          { $skip: (page - 1) * pageSize },
          { $limit: +pageSize },
          {
            $project: {
              promocode: '$promo',
              bookingId: '$bookingId',
              propertyId: '$propertyId',
              bookingStatus: '$bookingData.status',
              // cleaningFees: '$priceDetails.cleaningFee',
              totalPrice: '$bookingAmount',
              taxes: '$priceDetails.gstAmount',
              hhserviceFess: '$priceDetails.serviceFee',
              // serviceFees: '$priceDetails.serviceFee',
              checkIn: '$checkInDate',
              checkOut: '$checkOutDate',
              refund: '$refundData.amount',
              payoutHHHost: '$commissionAmount',
              formatbookingId: '$formattedBookingId',
              // serviceFeeExclTax: '$priceDetails.serviceFeeExclTax',
              // serviceFeeTax: '$priceDetails.serviceFeeTax',
              _id: 0,
            },
          },
        ],
      },
    });

    pipeline.push({
      $project: {
        records: 1,
        total: {
          $let: {
            vars: {
              totalObj: {
                $arrayElemAt: ['$metaData', 0],
              },
            },
            in: '$$totalObj.total',
          },
        },
      },
    });
    const getsalesList = await this.model.aggregate(pipeline);

    const propertyIds = getsalesList?.[0]?.records.map((el) => el.propertyId);
    const contextDatas = await this.propertyClient.send('getPropertySerialIds', propertyIds);
    const propertyDetail: any = await lastValueFrom(contextDatas);
    const contextDatas2 = await this.propertyClient.send('getSettingsList', propertyIds);
    const propertySettingsValue = await lastValueFrom(contextDatas2);
    getsalesList?.[0]?.records.forEach((booking) => {
      if (Array.isArray(propertyDetail) && propertyDetail.length > 0) {
        const propertyDetailMatch = propertyDetail.find(
          (detail) => detail.propertyDetail?._id == booking.propertyId,
        );
        if (propertyDetailMatch) {
          booking.propertyDetails = {
            ...propertyDetailMatch.propertyDetail,
          };
        }
      }
    });
    getsalesList?.[0]?.records.forEach((booking) => {
      if (Array.isArray(propertySettingsValue) && propertySettingsValue.length > 0) {
        const propertyDetailSettings = propertySettingsValue.find(
          (detail) =>
            detail?.propertyMasterSettingsId == propertyMasterSettingIDS.propertyMasterSettingId,
        );
        if (propertyDetailSettings) {
          booking.propertyServiceType = {
            ...propertyDetailSettings,
          };
        }
      }
    });
    return {
      data: getsalesList?.[0]?.records,
      totalCount: getsalesList?.[0]?.total,
      totalPage: +Math.floor((getsalesList?.[0]?.total - 1) / pageSize) + 1 || 0,
      PageSize: +pageSize,
    };
  }

  // New Sales Statement UI
  async salesStatementv2(salesStatementDto: SalesStatementDto) {
    const pageSize2 = 1000;
    const {
      page: reqPage,
      sortId,
      sortBy,
      search,
      status,
      checkInFrom,
      checkInTo,
      dateFilter,
      dateFilterType,
    } = salesStatementDto;
    let sort: any = {};
    let searchFilter = {};
    const pipeline: PipelineStage[] = [];
    const page = Number(reqPage);
    const pageSize = Number(pageSize2);

    const currentDate = new Date();

    const currentUTCDate = new Date(currentDate.toISOString());

    if (sortId) {
      sort[sortId] = sortBy;
    } else {
      sort['sortOrder'] = 1;
      sort['bookingDetail.checkIn'] = -1;
    }

    if (sortId) sort = { [sortId]: sortBy == 'asc' ? 1 : -1 };

    if (search) {
      searchFilter = {
        $and: [
          {
            formattedBookingId: {
              $regex: search || '',
              $options: 'i',
            },
          },
        ],
      };
    }

    // Optimized date filtering - single implementation for both checkIn and checkOut or bookingDate
    let dateField = dateFilter === 'checkIn' ? 'checkInDate' : 'checkOutDate';
    if (dateFilterType === 'bookingDate') {
      dateField = 'createdAt';
    }

    const baseMatchConditions: any = {
      bookingStatus: { $in: ['success', 'cancelled'] },
      paymentStatus: { $in: ['captured', 'authorized', 'refund'] },
    };

    const dateMatchCondition = checkInTo && checkInFrom ? {
      $expr: {
        $and: [
          { $gte: [{ $toDate: `$${dateField}` }, { $toDate: checkInFrom }] },
          { $lte: [{ $toDate: `$${dateField}` }, { $toDate: checkInTo }] },
        ],
      },
    } : {};

    pipeline.push({
      $match: {
        $and: [baseMatchConditions, dateMatchCondition].filter(condition => Object.keys(condition).length > 0),
      },
    });

    pipeline.push(...getBookingStatusForAggragtion());
    pipeline.push(...getSalesStatusForAggregation(currentUTCDate));

    if (status) {
      searchFilter = {
        $and: [
          {
            salesStatus: status,
          },
        ],
      };
    }
    pipeline.push({
      $match: searchFilter,
    });

    pipeline.push({
      $lookup: {
        from: 'promocodedocuments',
        as: 'promoCodeData',
        foreignField: '_id',
        localField: 'promoCodeId',
      },
    });

    pipeline.push({
      $unwind: {
        path: '$promoCodeData',
        preserveNullAndEmptyArrays: true,
      },
    });

    pipeline.push({
      $facet: {
        metaData: [
          {
            $count: 'total',
          },
        ],
        records: [
          { $sort: sort },
          ...(page && pageSize ? [{ $skip: (page - 1) * pageSize }, { $limit: +pageSize }] : []),
          {
            $project: {
              bookingId: '$bookingId',
              bookingDate: '$bookingDate',
              formattedBookingId: '$formattedBookingId',
              propertyId: '$propertyId',
              bookingStatus: '$bookingStatus',
              totalPrice: '$bookingAmount',
              taxes: '$priceDetails.gstAmount',
              checkIn: '$checkInDate',
              source: 'homeyhuts',
              promoCode: '$promoCodeData.code',
              checkOut: '$checkOutDate',
              formatbookingId: '$formattedBookingId',
              earningPayoutDetails: '$earningPayoutDetails',
              userPayouts: '$userPayouts',
              salesStatus: '$salesStatus',
              priceDetails: '$priceDetails',
              contactDetail: '$bookingContactDetail',
              cancellationDetail: '$cancellationDetail',
              _id: 0,
            },
          },
        ],
      },
    });

    pipeline.push({
      $project: {
        records: 1,
        total: {
          $let: {
            vars: {
              totalObj: {
                $arrayElemAt: ['$metaData', 0],
              },
            },
            in: '$$totalObj.total',
          },
        },
      },
    });

    const getsalesList = await this.model.aggregate(pipeline);

    const propertyIds = getsalesList?.[0]?.records.map((el) => el.propertyId);
    const propertyDetail: any = await lastValueFrom(
      this.propertyClient.send('salesListPropertyInfo', propertyIds),
    );

    getsalesList?.[0]?.records.forEach((booking) => {
      if (Array.isArray(propertyDetail) && propertyDetail.length > 0) {
        const propertyDetailMatch = propertyDetail.find(
          (detail) => detail?._id == booking.propertyId,
        );

        if (propertyDetailMatch) {
          booking.propertyDetails = {
            _id: propertyDetailMatch._id,
            status: propertyDetailMatch.status,
            users: propertyDetailMatch.users,
            propertySerialId: propertyDetailMatch.propertySerialId,
            title: propertyDetailMatch.title,
            manageServiceType: propertyDetailMatch.managedServiceType,
            city: propertyDetailMatch.city,
            state: propertyDetailMatch.state,
            planType: propertyDetailMatch.planType,
          };
          booking.hostUserDetail = propertyDetailMatch.hostUserDetail;
          booking.propertyOwnerDetail = propertyDetailMatch.propertyOwnerDetail;
        }
      }
    });

    return {
      data: getsalesList?.[0]?.records,
      totalCount: getsalesList?.[0]?.total,
      totalPage: +Math.floor((getsalesList?.[0]?.total - 1) / pageSize) + 1 || 0,
      PageSize: +pageSize,
    };
  }

  async hostBookingSalesStatement(salesStatementDto: SalesStatementDto) {
    const pageSize2 = 1000;
    const {
      page: reqPage,
      sortId,
      sortBy,
      search,
      status,
      checkInFrom,
      checkInTo,
      dateFilter,
      propertyIds,
    } = salesStatementDto;
    let sort: any = {};
    let searchFilter = {};
    const pipeline: PipelineStage[] = [];
    const page = Number(reqPage);
    const pageSize = Number(pageSize2);

    const currentDate = new Date();

    const currentUTCDate = new Date(currentDate.toISOString());

    if (sortId) {
      sort[sortId] = sortBy;
    } else {
      sort['sortOrder'] = 1;
      sort['bookingDetail.checkIn'] = -1;
    }

    if (sortId) sort = { [sortId]: sortBy == 'asc' ? 1 : -1 };

    if (search) {
      searchFilter = {
        $and: [
          {
            formattedBookingId: {
              $regex: search || '',
              $options: 'i',
            },
          },
        ],
      };
    }

    const dateField = dateFilter === 'checkIn' ? 'checkInDate' : 'checkOutDate';
    const baseMatchConditions: any = {
      bookingStatus: { $in: ['success', 'cancelled'] },
      paymentStatus: { $in: ['captured', 'authorized', 'refund'] },
    };

    if (propertyIds && propertyIds.length > 0) {
      baseMatchConditions.propertyId = {
        $in: propertyIds.map((id) => new Types.ObjectId(id)),
      };
    }

    const dateMatchCondition = checkInTo && checkInFrom ? {
      $expr: {
        $and: [
          { $gte: [{ $toDate: `$${dateField}` }, { $toDate: checkInFrom }] },
          { $lte: [{ $toDate: `$${dateField}` }, { $toDate: checkInTo }] },
        ],
      },
    } : {};

    pipeline.push({
      $match: {
        $and: [baseMatchConditions, dateMatchCondition].filter(condition => Object.keys(condition).length > 0),
      },
    });

    pipeline.push(...getBookingStatusForAggragtion());
    pipeline.push(...getSalesStatusForAggregation(currentUTCDate));

    pipeline.push({
      $match: searchFilter,
    });

    pipeline.push({
      $lookup: {
        from: 'promocodedocuments',
        as: 'promoCodeData',
        foreignField: '_id',
        localField: 'promoCodeId',
      },
    });

    pipeline.push({
      $unwind: {
        path: '$promoCodeData',
        preserveNullAndEmptyArrays: true,
      },
    });

    pipeline.push({
      $facet: {
        metaData: [
          {
            $count: 'total',
          },
        ],
        records: [
          { $sort: sort },
          ...(page && pageSize ? [{ $skip: (page - 1) * pageSize }, { $limit: +pageSize }] : []),
          {
            $project: {
              bookingId: '$bookingId',
              bookingDate: '$bookingDate',
              formattedBookingId: '$formattedBookingId',
              propertyId: '$propertyId',
              bookingStatus: '$bookingStatus',
              totalPrice: '$bookingAmount',
              taxes: '$priceDetails.gstAmount',
              checkIn: '$checkInDate',
              source: 'homeyhuts',
              promoCode: '$promoCodeData.code',
              createdAt: '$createdAt',
              checkOut: '$checkOutDate',
              formatbookingId: '$formattedBookingId',
              earningPayoutDetails: '$earningPayoutDetails',
              userPayouts: '$userPayouts',
              salesStatus: '$salesStatus',
              priceDetails: '$priceDetails',
              contactDetail: '$bookingContactDetail',
              cancellationDetail: '$cancellationDetail',
              _id: 0,
            },
          },
        ],
      },
    });

    pipeline.push({
      $project: {
        records: 1,
        total: {
          $let: {
            vars: {
              totalObj: {
                $arrayElemAt: ['$metaData', 0],
              },
            },
            in: '$$totalObj.total',
          },
        },
      },
    });

    const getsalesList = await this.model.aggregate(pipeline);

    const propertyIdsList = getsalesList?.[0]?.records.map((el) => el.propertyId);
    let propertyDetail: any = [];
    if (propertyIdsList && propertyIdsList.length > 0) {
      try {
        propertyDetail = await lastValueFrom(
          this.propertyClient.send('salesListPropertyInfo', propertyIdsList),
        );
      } catch (e) { }
    }


    getsalesList?.[0]?.records.forEach((booking) => {
      if (Array.isArray(propertyDetail) && propertyDetail.length > 0) {
        const propertyDetailMatch = propertyDetail.find(
          (detail) => detail?._id == booking.propertyId,
        );

        if (propertyDetailMatch) {
          booking.propertyDetails = {
            _id: propertyDetailMatch._id,
            status: propertyDetailMatch.status,
            users: propertyDetailMatch.users,
            propertySerialId: propertyDetailMatch.propertySerialId,
            title: propertyDetailMatch.title,
            manageServiceType: propertyDetailMatch.managedServiceType,
            city: propertyDetailMatch.city,
            state: propertyDetailMatch.state,
            planType: propertyDetailMatch.planType,
            hostUserDetail: propertyDetailMatch.hostUserDetail,
            propertyOwnerDetail: propertyDetailMatch.propertyOwnerDetail,
          };
        }
      }
    });

    return {
      data: getsalesList[0]?.records,
      totalCount: getsalesList[0]?.total || 0,
      totalPage: Math.ceil(getsalesList[0]?.total / pageSize) || 0,
      PageSize: +pageSize,
    };
  }

  async getBookinglist(user: UserDocument, getBookingListDto: GetHostBookingListDto) {
    const { page, pageSize, search, status, fromDate, toDate } = getBookingListDto;
    const contextProperty = this.propertyClient.send('getUserProperty', user._id);
    const propertyList = await lastValueFrom(contextProperty);
    const propertyIdss = propertyList
      .map((property) => (property?._id ? new ObjectId(property._id) : null))
      .filter((id) => id !== null); // Filter out any null values

    let matchCondition: any = {};
    let searchCondition: any = {};

    const currentDate = new Date();

    const currentUTCDate = new Date(currentDate.toISOString());

    const tomorrowUTCDate = new Date(currentUTCDate.toISOString());
    tomorrowUTCDate.setDate(tomorrowUTCDate.getDate() + 1);
    tomorrowUTCDate.setUTCHours(0, 0, 0, 0);

    const startOfDay = new Date(new Date(currentDate.toISOString()).setHours(0, 0, 0, 0));
    const endOfDay = new Date(new Date(currentDate.toISOString()).setHours(23, 59, 59, 999));

    let dynamicSortField: string = 'createdAt';
    let sortOrder = -1;

    // Helper function to create manual booking match conditions (without bookingStatus)
    const getManualBookingMatchCondition = (status: string, fromDate?: string, toDate?: string) => {
      switch (status) {
        case 'checkingOut':
          if (fromDate && toDate) {
            return {
              $expr: {
                $and: [
                  {
                    $gte: [
                      { $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$checkOutDate' } } },
                      new Date(fromDate).toISOString().slice(0, 10),
                    ],
                  },
                  {
                    $lte: [
                      { $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$checkOutDate' } } },
                      new Date(toDate).toISOString().slice(0, 10),
                    ],
                  },
                  { $ne: ['$bookingStatus', 'cancelled'] },
                ],
              },
            };
          }
          return {
            $expr: {
              $and: [
                { $gte: [{ $toDate: '$checkOutDate' }, startOfDay] },
                { $lte: [{ $toDate: '$checkOutDate' }, endOfDay] },
                { $ne: ['$bookingStatus', 'cancelled'] },
              ],
            },
          };
        case 'checkingIn':
          return {
            $expr: {
              $and: [
                { $ne: ['$bookingStatus', 'cancelled'] },
                { $gte: [{ $toDate: '$checkInDate' }, startOfDay] },
                { $lte: [{ $toDate: '$checkInDate' }, endOfDay] },
              ],
            },
          };
        case 'stayInProgress':
          return {
            $expr: {
              $and: [
                { $ne: ['$bookingStatus', 'cancelled'] },
                { $lte: [{ $toDate: '$checkInDate' }, currentUTCDate] },
                { $gte: [{ $toDate: '$checkOutDate' }, currentUTCDate] },
              ],
            },
          };
        case 'upcomingStays':
          if (fromDate && toDate) {
            return {
              $expr: {
                $and: [
                  { $ne: ['$bookingStatus', 'cancelled'] },
                  {
                    $gt: [{ $toDate: '$checkInDate' }, tomorrowUTCDate],
                  },
                  {
                    $and: [
                      {
                        $gte: [
                          { $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$checkInDate' } } },
                          new Date(fromDate).toISOString().slice(0, 10),
                        ],
                      },
                      {
                        $lte: [
                          { $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$checkInDate' } } },
                          new Date(toDate).toISOString().slice(0, 10),
                        ],
                      },
                    ],
                  },
                ],
              },
            };
          }
          return {
            $expr: {
              $gt: [{ $toDate: '$checkInDate' }, currentUTCDate],
            },
          };
        case 'cancelled':
          if (fromDate && toDate) {
            return {
              $expr: {
                $and: [
                  { $eq: ['$bookingStatus', 'cancelled'] },
                  {
                    $gte: [
                      { $dateToString: { format: '%Y-%m-%d', date: '$deletedAt' } },
                      new Date(fromDate).toISOString().slice(0, 10),
                    ],
                  },
                  {
                    $lte: [
                      { $dateToString: { format: '%Y-%m-%d', date: '$deletedAt' } },
                      new Date(toDate).toISOString().slice(0, 10),
                    ],
                  },
                ],
              },
            };
          }
          return {
            // $or: [
            //   { status: false },
            //   { deleted: true },
            // ],
            bookingStatus: 'cancelled',
          };
        case 'completed':
          if (fromDate && toDate) {
            return {
              $expr: {
                $and: [
                  {
                    $lte: [{ $toDate: '$checkOutDate' }, currentUTCDate],
                  },
                  {
                    $gte: [
                      { $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$checkOutDate' } } },
                      new Date(fromDate).toISOString().slice(0, 10),
                    ],
                  },
                  {
                    $lte: [
                      { $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$checkOutDate' } } },
                      new Date(toDate).toISOString().slice(0, 10),
                    ],
                  },
                ],
              },
            };
          }
          return {
            $expr: {
              $lte: [{ $toDate: '$checkOutDate' }, currentUTCDate],
            },
          };
        case 'arrivingSoon':
          const in48Hours = new Date(currentUTCDate.getTime() + 48 * 60 * 60 * 1000);
          return {
            $expr: {
              $and: [
                { $gte: [{ $toDate: '$checkInDate' }, currentUTCDate] },
                { $lte: [{ $toDate: '$checkInDate' }, in48Hours] },
                { $ne: ['$bookingStatus', 'cancelled'] },
              ],
            },
          };
        case 'today':
          return {
            $expr: {
              $and: [
                {
                  $eq: [
                    { $dateToString: { format: '%Y-%m-%d', date: '$updatedAt' } },
                    { $dateToString: { format: '%Y-%m-%d', date: new Date() } },
                  ],
                },
                { $ne: ['$bookingStatus', 'cancelled'] },
              ],
            },
          };
        default:
          return {
            bookingStatus: {
              $nin: ['created', null, 'failed', status === 'bookingRequest'],
            }
          };
      }
    };

    switch (status) {
      case 'checkingOut':
        matchCondition = {
          bookingStatus: 'success',
          $expr: {
            $and: [
              { $ne: ['$bookingStatus', 'cancelled'] },
              { $gte: [{ $toDate: '$checkOutDate' }, startOfDay] },
              { $lte: [{ $toDate: '$checkOutDate' }, endOfDay] },
            ],
          },
        };
        dynamicSortField = 'checkOutDate';
        break;

      case 'checkingIn':
        matchCondition = {
          bookingStatus: 'success',
          $expr: {
            $and: [
              { $ne: ['$bookingStatus', 'cancelled'] },
              { $gte: [{ $toDate: '$checkInDate' }, startOfDay] },
              { $lte: [{ $toDate: '$checkInDate' }, endOfDay] },
            ],
          },
        };
        dynamicSortField = 'checkInDate';
        break;

      case 'stayInProgress':
        matchCondition = {
          bookingStatus: 'success',
          $expr: {
            $and: [
              { $ne: ['$bookingStatus', 'cancelled'] },
              { $lte: [{ $toDate: '$checkInDate' }, currentUTCDate] },
              { $gte: [{ $toDate: '$checkOutDate' }, currentUTCDate] },
            ],
          },
        };
        dynamicSortField = 'checkInDate';
        break;

      case 'upcomingStays':
        matchCondition = {
          bookingStatus: 'success',
          $expr: {
            $gt: [{ $toDate: '$checkInDate' }, currentUTCDate],
          },
        };
        if (fromDate && toDate) {
          matchCondition = {
            bookingStatus: 'success',
            $expr: {
              $and: [
                // Upcoming stays after current date
                {
                  $gt: [{ $toDate: '$checkInDate' }, currentUTCDate],
                },
                // Stays that fall within the given date range
                {
                  $and: [
                    {
                      $gte: [
                        {
                          $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$checkInDate' } },
                        },
                        new Date(fromDate).toISOString().slice(0, 10), // Extract the date part (YYYY-MM-DD)
                      ],
                    },
                    {
                      $lte: [
                        {
                          $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$checkInDate' } },
                        },
                        new Date(toDate).toISOString().slice(0, 10), // Extract the date part (YYYY-MM-DD)
                      ],
                    },
                  ],
                },
              ],
            },
          };
        }
        dynamicSortField = 'checkInDate';
        sortOrder = 1;

        break;

      case 'cancelled':
        matchCondition = { bookingStatus: 'cancelled' };
        dynamicSortField = 'updatedAt'; // Default sort field if not related to date

        if (fromDate && toDate) {
          // If fromDate or toDate is provided, filter through `checkOutDate`
          matchCondition = {
            bookingStatus: 'cancelled',
            $expr: {
              $and: [
                {
                  $gte: [
                    {
                      $dateToString: {
                        format: '%Y-%m-%d',
                        date: { $toDate: '$cancellationDetail.cancellationDate' },
                      },
                    },
                    new Date(fromDate).toISOString().slice(0, 10), // Extract the date part (YYYY-MM-DD)
                  ],
                },
                {
                  $lte: [
                    {
                      $dateToString: {
                        format: '%Y-%m-%d',
                        date: { $toDate: '$cancellationDetail.cancellationDate' },
                      },
                    },
                    new Date(toDate).toISOString().slice(0, 10), // Extract the date part (YYYY-MM-DD)
                  ],
                },
              ],
            },
          };
          // Sort by `checkOutDate` when date filter is applied
          dynamicSortField = 'checkOutDate';
        }
        break;

      case 'completed':
        matchCondition = {
          bookingStatus: 'success',
          $expr: {
            $lte: [{ $toDate: '$checkOutDate' }, currentUTCDate],
          },
        };
        if (fromDate && toDate) {
          matchCondition = {
            bookingStatus: 'success',
            $expr: {
              $and: [
                {
                  $gte: [
                    {
                      $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$checkOutDate' } },
                    },
                    new Date(fromDate).toISOString().slice(0, 10), // Extract the date part (YYYY-MM-DD)
                  ],
                },
                {
                  $lte: [
                    {
                      $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$checkOutDate' } },
                    },
                    new Date(toDate).toISOString().slice(0, 10), // Extract the date part (YYYY-MM-DD)
                  ],
                },
              ],
            },
          };
        }
        dynamicSortField = 'checkOutDate';

        break;

      case 'pendingReview':
        matchCondition = {
          bookingStatus: 'success',

          // Check if checkOutDate is before yesterday and after 15 days ago
          $expr: {
            $and: [
              { $gt: [new Date(), { $toDate: '$checkOutDate' }] }, // CheckOutDate before yesterday
              {
                $lt: [
                  new Date(),
                  { $add: [{ $toDate: '$checkOutDate' }, 1000 * 60 * 60 * 24 * 15] },
                ],
              },
            ],
          },

          $or: [
            { 'propertyDetail.ratingDetails': { $exists: false } }, // No ratingDetails in propertyDetail
            { 'propertyDetail.ratingDetails': { $size: 0 } }, // ratingDetails in propertyDetail is an empty array
          ],
        };

        dynamicSortField = 'checkOutDate';
        break;

      case 'arrivingSoon':
        const in48Hours = new Date(currentUTCDate.getTime() + 48 * 60 * 60 * 1000);

        matchCondition = buildArrivingSoonMatchCondition(currentUTCDate, in48Hours);
        dynamicSortField = 'checkInDate';
        sortOrder = 1;
        break;

      case 'bookingRequest':
        matchCondition = buildBookingRequestMatchCondition();
        dynamicSortField = 'createdAt';
        sortOrder = 1;
        break;

      case 'today':
        matchCondition = {
          bookingStatus: {
            $ne: 'created',
          },
          $expr: {
            $and: [
              {
                $eq: [
                  { $dateToString: { format: '%Y-%m-%d', date: '$updatedAt' } },
                  { $dateToString: { format: '%Y-%m-%d', date: new Date() } },
                ],
              },
            ],
          },
        };
        dynamicSortField = 'updatedAt';
        break;
      case 'all':
        // For 'all' status, include all booking types without specific status filtering
        matchCondition = {
          bookingStatus: {
            $in: ['success', 'cancelled', 'BDC-Removed'],
          },
        };
        dynamicSortField = 'checkInDate';
        sortOrder = 1;
        break;
      default:
        matchCondition = {
          bookingStatus: {
            $in: ['success', 'cancelled', 'BDC-Removed'],
          },
        };
        dynamicSortField = 'checkInDate';
    }



    if (search) {
      const searchRegex = new RegExp(search, 'i');
      searchCondition = {
        $or: [
          { 'bookingContactDetail.firstName': { $regex: searchRegex } },
          { formattedBookingId: { $regex: search } },
          { 'bookingContactDetail.lastName': { $regex: searchRegex } },
          { 'bookingContactDetail.phone': { $regex: searchRegex } },
          { 'bookingContactDetail.email': { $regex: searchRegex } },
          {
            $expr: {
              $regexMatch: {
                input: {
                  $concat: [
                    '$bookingContactDetail.firstName',
                    ' ',
                    '$bookingContactDetail.lastName',
                  ],
                },
                regex: searchRegex,
              },
            },
          },
        ],
      };
    }

    const sort: any = { [dynamicSortField]: sortOrder || -1 };
    const now = new Date();
    // For manualDirectBooking, we only want manual bookings, not regular bookings
    if (status === 'manualDirectBooking') {
      // Query the directofflinebookings collection directly
      const directBookingsPipeline = [
        {
          $match: {
            propertyId: { $in: propertyIdss },
            bookingStatus: {
              $nin: ['cancelled', 'failed'],
            },
            status: { $ne: false },
            deleted: { $ne: true },
            ...(search && {
              $or: [
                {
                  formattedBookingId: { $regex: search, $options: 'i' },
                },
              ],
            }),
          },
        },
        {
          $addFields: {
            bookingStatus: '$bookingStatus',
            tripStatus: {
              $switch: {
                branches: [
                  { case: { $eq: ['$bookingStatus', BookingStatus.CANCELLED] }, then: 'cancelled' },
                  { case: { $lt: ['$checkOutDate', now] }, then: 'completed' },
                  { case: { $and: [{ $lte: ['$checkInDate', now] }, { $gte: ['$checkOutDate', now] }] }, then: 'ongoing' },
                ],
                default: 'upcoming'
              }
            },
            bookingDate: '$createdAt',
            formattedBookingId: '$formattedBookingId',
            bookingContactDetail: '$bookingContactDetail',
            guestDetails: '$guestDetails',
            priceDetails: {
              totalAmount: '$totalAmount',
              advanceAmount: '$advanceAmount',
              balanceAmount: '$balanceAmount',
            },
            bookedVia: 'manual',
          },
        },
        { $sort: { createdAt: -1 } },
        {
          $facet: {
            data: [{ $skip: (page - 1) * pageSize }, { $limit: +pageSize }],
            metaData: [{ $count: 'total' }],
          },
        },
        {
          $project: {
            data: 1,
            total: { $arrayElemAt: ['$metaData.total', 0] },
          },
        },
      ];

      // Use the directofflinebookings collection instead of the main booking collection
      const getBookingDetailsWithStatus = await this.model.db.collection('directofflinebookings').aggregate(directBookingsPipeline).toArray();
      if (getBookingDetailsWithStatus[0].data.length === 0) {
        return {
          status: status,
          data: getBookingDetailsWithStatus[0].data,
          totalCount: getBookingDetailsWithStatus[0]?.total || 0,
          totalPage: Math.ceil(getBookingDetailsWithStatus[0]?.total / pageSize) || 0,
          PageSize: +pageSize,
        };
      }
      const propertyIds = getBookingDetailsWithStatus?.[0]?.data.map((el) => el.propertyId);
      const contextDatas = await this.propertyClient.send('getHostProperty', propertyIds);
      const propertyDetail = await lastValueFrom(contextDatas);
      const userIds = getBookingDetailsWithStatus[0]?.data.map((booking) => booking.userId);
      const userDetailRequests = this.authClient.send('getUserList', userIds);
      const userDetail = await lastValueFrom(userDetailRequests);
      const userDetailMap = new Map(userDetail.map((user) => [user._id.toString(), user]));
      getBookingDetailsWithStatus[0]?.data
        .map((booking) => {
          const propertyDetailMatch = propertyDetail.find(
            (detail) => String(detail?.propertyId) === String(booking.propertyId),
          );
          if (propertyDetailMatch) {
            booking.propertyDetail = {
              title: propertyDetailMatch?.title,
              _id: propertyDetailMatch?._id,
              propertySerialId: propertyDetailMatch.propertySerialId,
              propertyImage: propertyDetailMatch.propertyImage,
              hostUserList: propertyDetailMatch.hostUserList,
              propertyOwnerList: propertyDetailMatch?.propertyOwner,
              guestDetails: booking.userId
                ? userDetailMap.get(booking.userId.toString())
                : {
                  _id: '',
                  firstName: booking.bookingContactDetail?.firstName,
                  preferredName: '',
                  lastName: booking.bookingContactDetail?.lastName,
                  createdAt: '',
                  description: '',
                  email: booking.bookingContactDetail?.email,
                  phone: booking.bookingContactDetail?.phone,
                  countryCode: booking.bookingContactDetail?.countryCode,
                  IsUserVerified: false
                },
            };
            booking.expireTime = expireTimeIST(dayjs(booking?.bookingDate).format('hh mm'));
            return booking;
          }
          return null;
        })
        .filter((booking) => booking !== null);

      return {
        status: status,
        data: getBookingDetailsWithStatus[0].data,
        totalCount: getBookingDetailsWithStatus[0]?.total || 0,
        totalPage: Math.ceil(getBookingDetailsWithStatus[0]?.total / pageSize) || 0,
        PageSize: +pageSize,
      };
    }

    // For all other statuses, use regular booking pipeline
    const aggregationPipeline = [
      ...getBookingStatusForAggragtion(currentUTCDate),
      //look for ratingDetails in propertyDetail and add it to pipeline if it exists
      {
        $lookup: {
          from: 'propertyratingsdocuments',
          let: {
            propertyId: '$propertyDetail._id',
            // userId: user._id
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $eq: ['$$propertyId', '$propertyId'],
                  // $eq: ['$$userId', '$userId'],
                },
              },
            },
            {
              $limit: 2
            }
          ],
          as: 'ratingDetails',
        },
      },
      {
        $match: {
          $and: [
            { propertyId: { $in: propertyIdss } },
            {
              $and: [matchCondition, searchCondition],
            },
          ],
        },
      },
    ];

    // Add union with directofflinebookings for date-based filters to include manual bookings
    // Include manual bookings for all statuses except pendingReview and bookingRequest
    if (status !== 'pendingReview' && status !== 'bookingRequest') {
      const manualBookingMatchCondition = status === 'all' ? {} : getManualBookingMatchCondition(status, fromDate, toDate);
      aggregationPipeline.push({
        $unionWith: {
          coll: 'directofflinebookings',
          pipeline: [
            {
              $match: {
                propertyId: { $in: propertyIdss },
                ...(status === 'cancelled'
                  ? { bookingStatus: 'cancelled' }
                  : status === 'all'
                    ? { status: { $ne: false }, deleted: { $ne: true } }
                    : { status: { $ne: false }, deleted: { $ne: true }, bookingStatus: { $ne: 'cancelled' } }),
                ...(search && {
                  $or: [
                    {
                      formattedBookingId: { $regex: search, $options: 'i' },
                    },
                  ],
                }),
              },
            },
            {
              $addFields: {
                bookingStatus: { $ifNull: ['$bookingStatus', 'success'] },
                tripStatus: {
                  $switch: {
                    branches: [
                      { case: { $eq: ['$bookingStatus', 'cancelled'] }, then: 'cancelled' },
                      { case: { $lt: ['$checkOutDate', now] }, then: 'completed' },
                      { case: { $and: [{ $lte: ['$checkInDate', now] }, { $gte: ['$checkOutDate', now] }] }, then: 'ongoing' },
                    ],
                    default: 'upcoming'
                  }
                },
                bookingDate: '$createdAt',
                formattedBookingId: '$formattedBookingId',
                bookingContactDetail: '$bookingContactDetail',
                guestDetails: '$guestDetails',
                priceDetails: {
                  totalAmount: '$totalAmount',
                  advanceAmount: '$advanceAmount',
                  balanceAmount: '$balanceAmount',
                },
                bookedVia: 'manual',
              },

            },
            // Apply the adapted match condition for manual bookings (empty for 'all' status)
            {
              $match: manualBookingMatchCondition,
            },
          ],
        },
      });
    }

    // Add union with bookingotherotadocuments to include OTA bookings
    if (status !== 'pendingReview' && status !== 'bookingRequest') {
      aggregationPipeline.push({
        $unionWith: {
          coll: 'bookingotherotadocuments',
          pipeline: [
            {
              $match: {
                propertyId: { $in: propertyIdss },
                bookingStatus:
                  status === 'cancelled'
                    ? 'cancelled'
                    : status === 'all'
                      ? { $in: ['success', 'cancelled', 'BDC-Removed'] }
                      : { $nin: ['created', null, 'failed', 'cancelled'] },
              },
            },
            {
              $addFields: {
                formattedBookingId: {
                  $cond: {
                    if: { $eq: [{ $type: '$sourceBookingId' }, 'string'] },
                    then: {
                      $let: {
                        vars: {
                          splitArr: { $split: ['$sourceBookingId', '-'] }
                        },
                        in: {
                          $cond: {
                            if: { $gte: [{ $size: '$$splitArr' }, 3] },
                            then: {
                              $concat: [
                                { $arrayElemAt: ['$$splitArr', 0] },
                                '-',
                                { $arrayElemAt: ['$$splitArr', 1] }
                              ]
                            },
                            else: '$sourceBookingId'
                          }
                        }
                      }
                    },
                    else: '$sourceBookingId'
                  }
                },
                bookedVia: '$source',
                bookingDate: {
                  $cond: {
                    if: {
                      $eq: ['$bookingStatus', 'success'],
                    },
                    then: '$createdAt',
                    else: '$updatedAt',
                  },
                },
                tripStatus: {
                  $cond: {
                    if: {
                      $eq: ['$bookingStatus', 'cancelled'],
                    },
                    then: 'cancelled',
                    else: {
                      $cond: {
                        if: {
                          $lt: ['$$NOW', '$checkInDate'],
                        },
                        then: 'upcoming',
                        else: {
                          $cond: {
                            if: {
                              $and: [
                                {
                                  $gte: ['$$NOW', '$checkInDate'],
                                },
                                {
                                  $lt: ['$$NOW', '$checkOutDate'],
                                },
                              ],
                            },
                            then: 'ongoing',
                            else: 'completed',
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            ...(search ? [{
              $match: {
                $or: [
                  { 'bookingContactDetail.firstName': { $regex: search, $options: 'i' } },
                  { sourceBookingId: { $regex: search, $options: 'i' } },
                  { 'bookingContactDetail.lastName': { $regex: search, $options: 'i' } },
                  { 'bookingContactDetail.phone': { $regex: search, $options: 'i' } },
                  { 'bookingContactDetail.email': { $regex: search, $options: 'i' } },
                ],
              },
            }] : []),
            // Apply the same match condition to OTA bookings (empty for 'all' status)
            {
              $match: status === 'all' ? {} : matchCondition,
            },
          ],
        },
      });
    }

    aggregationPipeline.push({ $sort: sort });
    aggregationPipeline.push({
      $facet: {
        data: [{ $skip: (page - 1) * pageSize }, { $limit: +pageSize }],
        metaData: [{ $count: 'total' }],
      },
    });
    aggregationPipeline.push({
      $project: {
        data: 1,
        total: { $arrayElemAt: ['$metaData.total', 0] },
      },
    });

    const getBookingDetailsWithStatus = await this.model.aggregate(aggregationPipeline);
    if (getBookingDetailsWithStatus[0].data.length === 0) {
      return {
        status: status,
        data: getBookingDetailsWithStatus[0].data,
        totalCount: getBookingDetailsWithStatus[0]?.total || 0,
        totalPage: Math.ceil(getBookingDetailsWithStatus[0]?.total / pageSize) || 0,
        PageSize: +pageSize,
      };
    }
    const propertyIds = getBookingDetailsWithStatus?.[0]?.data.map((el) => el.propertyId);
    // Calculate the starting index for the current page
    const contextDatas = await this.propertyClient.send('getHostProperty', propertyIds);
    const propertyDetail = await lastValueFrom(contextDatas);
    const userIds = getBookingDetailsWithStatus[0]?.data.map((booking) => booking.userId);
    const userDetailRequests = this.authClient.send('getUserList', userIds);
    const userDetail = await lastValueFrom(userDetailRequests);
    const userDetailMap = new Map(userDetail.map((user) => [user._id.toString(), user]));
    getBookingDetailsWithStatus[0]?.data
      .map((booking) => {
        const propertyDetailMatch = propertyDetail.find(
          (detail) => String(detail?.propertyId) === String(booking.propertyId),
        );
        if (propertyDetailMatch) {
          booking.propertyDetail = {
            title: propertyDetailMatch?.title,
            _id: propertyDetailMatch?._id,
            propertySerialId: propertyDetailMatch.propertySerialId,
            propertyImage: propertyDetailMatch.propertyImage,
            hostUserList: propertyDetailMatch.hostUserList,
            propertyOwnerList: propertyDetailMatch?.propertyOwner,
            guestDetails: booking.userId
              ? userDetailMap.get(booking.userId.toString())
              : {
                _id: '',
                firstName: booking.bookingContactDetail?.firstName,
                preferredName: '',
                lastName: booking.bookingContactDetail?.lastName,
                createdAt: '',
                description: '',
                email: booking.bookingContactDetail?.email,
                phone: booking.bookingContactDetail?.phone,
                countryCode: booking.bookingContactDetail?.countryCode,
                IsUserVerified: false
              },
          };

          // Attach user details to the booking
          booking.expireTime = expireTimeIST(dayjs(booking?.bookingDate).format('hh mm'));
          return booking;
        }
        return null;
      })
      .filter((booking) => booking !== null);

    return {
      status: status,
      data: getBookingDetailsWithStatus[0].data,
      totalCount: getBookingDetailsWithStatus[0]?.total || 0,
      totalPage: Math.ceil(getBookingDetailsWithStatus[0]?.total / pageSize) || 0,
      PageSize: +pageSize,
      //  propertyDetail: propertyDetail
    };
  }

  async getBookingStatusCount(
    user: UserDocument,
    getBookingStatusCountDto: GetBookingStatusCountDto,
  ) {
    // Step 1: Fetch the property list for the user
    const contextProperty = this.propertyClient.send('getUserProperty', user._id);
    const propertyList = await lastValueFrom(contextProperty);
    const propertyIds = propertyList
      .map((property) => (property?._id ? new ObjectId(property._id) : null))
      .filter((id) => id !== null); // Filter out any null values

    const currentDate = new Date();
    const currentUTCDate = new Date(currentDate.toISOString());
    const in48Hours = new Date(currentDate.getTime() + 48 * 60 * 60 * 1000);
    const startOfDay = new Date(new Date(currentDate.toISOString()).setHours(0, 0, 0, 0));
    const endOfDay = new Date(new Date(currentDate.toISOString()).setHours(23, 59, 59, 999));
    const todayDateStr = new Date().toISOString().slice(0, 10);

    // Common base filter for directofflinebookings (active bookings only)
    const manualActiveBaseFilter = {
      propertyId: { $in: propertyIds },
      status: { $ne: false },
      deleted: { $ne: true },
      bookingStatus: { $ne: 'cancelled' },
    };

    // Common base filter for OTA bookings
    const otaSuccessBaseFilter = {
      propertyId: { $in: propertyIds },
      bookingStatus: 'success',
    };

    // Status conditions for main booking collection
    const statusConditions = {
      checkingOut: {
        bookingStatus: 'success',
        $expr: {
          $and: [
            { $ne: ['$bookingStatus', 'cancelled'] },
            { $gte: [{ $toDate: '$checkOutDate' }, startOfDay] },
            { $lte: [{ $toDate: '$checkOutDate' }, endOfDay] },
          ],
        },
      },
      checkingIn: {
        bookingStatus: 'success',
        $expr: {
          $and: [
            { $ne: ['$bookingStatus', 'cancelled'] },
            { $gte: [{ $toDate: '$checkInDate' }, startOfDay] },
            { $lte: [{ $toDate: '$checkInDate' }, endOfDay] },
          ],
        },
      },
      stayInProgress: {
        bookingStatus: 'success',
        $expr: {
          $and: [
            { $ne: ['$bookingStatus', 'cancelled'] },
            { $lte: [{ $toDate: '$checkInDate' }, currentUTCDate] },
            { $gte: [{ $toDate: '$checkOutDate' }, currentUTCDate] },
          ],
        },
      },
      upcomingStays: {
        bookingStatus: 'success',
        $expr: {
          $gt: [{ $toDate: '$checkInDate' }, currentUTCDate],
        },
      },
      cancelled: {
        bookingStatus: 'cancelled',
      },
      completed: {
        bookingStatus: 'success',
        $expr: {
          $lte: [{ $toDate: '$checkOutDate' }, currentDate],
        },
      },
      pendingReview: {
        bookingStatus: 'success',
        $expr: {
          $and: [
            { $gt: [new Date(), { $toDate: '$checkOutDate' }] },
            {
              $lt: [new Date(), { $add: [{ $toDate: '$checkOutDate' }, 1000 * 60 * 60 * 24 * 15] }],
            },
          ],
        },
        $or: [{ ratingDetails: { $exists: false } }, { ratingDetails: { $size: 0 } }],
      },
      arrivingSoon: buildArrivingSoonMatchCondition(currentUTCDate, in48Hours),
      bookingRequest: buildBookingRequestMatchCondition(),
      today: {
        bookingStatus: {
          $ne: 'created',
        },
        $expr: {
          $and: [
            {
              $eq: [
                { $dateToString: { format: '%Y-%m-%d', date: '$updatedAt' } },
                { $dateToString: { format: '%Y-%m-%d', date: new Date() } },
              ],
            },
          ],
        },
      },
      manualDirectBooking: {
        // This will be handled separately in the aggregation pipeline
      },
      all: {
        bookingStatus: {
          $nin: ['created', null, 'failed', 'cancelled'],
        },
      },
    };

    // Exclude manualDirectBooking and "all" from regular bookings since they're handled separately
    const regularBookingStatusConditions = Object.fromEntries(
      Object.entries(statusConditions).filter(([status]) => status !== 'manualDirectBooking' && status !== 'all')
    );

    // Build main booking aggregation pipeline with $facet
    const mainBookingPipeline = [
      ...getBookingStatusForAggragtion(),
      {
        $facet: Object.entries(regularBookingStatusConditions).reduce((facets, [bookingStatus, condition]) => {
          facets[bookingStatus] = [
            {
              $match: {
                $and: [
                  { propertyId: { $in: propertyIds } },
                  {
                    $and: [condition],
                  },
                ],
              },
            },
            {
              $count: 'count',
            },
          ];
          return facets;
        }, {}),
      },
      {
        $project: Object.entries(regularBookingStatusConditions).reduce((project, [status]) => {
          project[status] = {
            $ifNull: [{ $arrayElemAt: [`$${status}.count`, 0] }, 0],
          };
          return project;
        }, {}),
      },
    ];

    // Build directofflinebookings $facet aggregation (consolidates 9 queries into 1)
    const manualBookingFacetPipeline = [
      {
        $match: {
          propertyId: { $in: propertyIds },
          deleted: { $ne: true },
        },
      },
      {
        $facet: {
          manualDirectBooking: [
            { $match: { status: { $ne: false } } },
            { $count: 'count' },
          ],
          checkingOut: [
            { $match: { ...manualActiveBaseFilter, checkOutDate: { $gte: startOfDay, $lte: endOfDay } } },
            { $count: 'count' },
          ],
          checkingIn: [
            { $match: { ...manualActiveBaseFilter, checkInDate: { $gte: startOfDay, $lte: endOfDay } } },
            { $count: 'count' },
          ],
          stayInProgress: [
            { $match: { ...manualActiveBaseFilter, checkInDate: { $lte: currentUTCDate }, checkOutDate: { $gte: currentUTCDate } } },
            { $count: 'count' },
          ],
          upcomingStays: [
            { $match: { ...manualActiveBaseFilter, checkInDate: { $gt: currentUTCDate } } },
            { $count: 'count' },
          ],
          cancelled: [
            { $match: { propertyId: { $in: propertyIds }, bookingStatus: 'cancelled' } },
            { $count: 'count' },
          ],
          completed: [
            { $match: { ...manualActiveBaseFilter, checkOutDate: { $lte: currentDate } } },
            { $count: 'count' },
          ],
          arrivingSoon: [
            { $match: { ...manualActiveBaseFilter, checkInDate: { $gte: currentUTCDate, $lte: in48Hours } } },
            { $count: 'count' },
          ],
          today: [
            { $match: manualActiveBaseFilter },
            { $addFields: { updatedAtStr: { $dateToString: { format: '%Y-%m-%d', date: '$updatedAt' } } } },
            { $match: { updatedAtStr: todayDateStr } },
            { $count: 'count' },
          ],
          all: [
            { $match: { status: { $ne: false } } },
            { $count: 'count' },
          ],
        },
      },
      {
        $project: {
          manualDirectBooking: { $ifNull: [{ $arrayElemAt: ['$manualDirectBooking.count', 0] }, 0] },
          checkingOut: { $ifNull: [{ $arrayElemAt: ['$checkingOut.count', 0] }, 0] },
          checkingIn: { $ifNull: [{ $arrayElemAt: ['$checkingIn.count', 0] }, 0] },
          stayInProgress: { $ifNull: [{ $arrayElemAt: ['$stayInProgress.count', 0] }, 0] },
          upcomingStays: { $ifNull: [{ $arrayElemAt: ['$upcomingStays.count', 0] }, 0] },
          cancelled: { $ifNull: [{ $arrayElemAt: ['$cancelled.count', 0] }, 0] },
          completed: { $ifNull: [{ $arrayElemAt: ['$completed.count', 0] }, 0] },
          arrivingSoon: { $ifNull: [{ $arrayElemAt: ['$arrivingSoon.count', 0] }, 0] },
          today: { $ifNull: [{ $arrayElemAt: ['$today.count', 0] }, 0] },
          all: { $ifNull: [{ $arrayElemAt: ['$all.count', 0] }, 0] },
        },
      },
    ];

    // Build bookingotherotadocuments $facet aggregation (consolidates 9 queries into 1)
    const otaBookingFacetPipeline = [
      {
        $match: { propertyId: { $in: propertyIds } },
      },
      {
        $facet: {
          checkingOut: [
            { $match: { ...otaSuccessBaseFilter, checkOutDate: { $gte: startOfDay, $lte: endOfDay } } },
            { $count: 'count' },
          ],
          checkingIn: [
            { $match: { ...otaSuccessBaseFilter, checkInDate: { $gte: startOfDay, $lte: endOfDay } } },
            { $count: 'count' },
          ],
          stayInProgress: [
            { $match: { ...otaSuccessBaseFilter, checkInDate: { $lte: currentUTCDate }, checkOutDate: { $gte: currentUTCDate } } },
            { $count: 'count' },
          ],
          upcomingStays: [
            { $match: { ...otaSuccessBaseFilter, checkInDate: { $gt: currentUTCDate } } },
            { $count: 'count' },
          ],
          cancelled: [
            { $match: { propertyId: { $in: propertyIds }, bookingStatus: 'cancelled' } },
            { $count: 'count' },
          ],
          completed: [
            { $match: { ...otaSuccessBaseFilter, checkOutDate: { $lte: currentDate } } },
            { $count: 'count' },
          ],
          arrivingSoon: [
            { $match: { ...otaSuccessBaseFilter, checkInDate: { $gte: currentUTCDate, $lte: in48Hours } } },
            { $count: 'count' },
          ],
          today: [
            { $match: { propertyId: { $in: propertyIds }, bookingStatus: { $ne: 'created' } } },
            { $addFields: { updatedAtStr: { $dateToString: { format: '%Y-%m-%d', date: '$updatedAt' } } } },
            { $match: { updatedAtStr: todayDateStr } },
            { $count: 'count' },
          ],
          all: [
            { $match: { propertyId: { $in: propertyIds }, bookingStatus: { $in: ['success', 'cancelled', 'BDC-Removed'] } } },
            { $count: 'count' },
          ],
        },
      },
      {
        $project: {
          checkingOut: { $ifNull: [{ $arrayElemAt: ['$checkingOut.count', 0] }, 0] },
          checkingIn: { $ifNull: [{ $arrayElemAt: ['$checkingIn.count', 0] }, 0] },
          stayInProgress: { $ifNull: [{ $arrayElemAt: ['$stayInProgress.count', 0] }, 0] },
          upcomingStays: { $ifNull: [{ $arrayElemAt: ['$upcomingStays.count', 0] }, 0] },
          cancelled: { $ifNull: [{ $arrayElemAt: ['$cancelled.count', 0] }, 0] },
          completed: { $ifNull: [{ $arrayElemAt: ['$completed.count', 0] }, 0] },
          arrivingSoon: { $ifNull: [{ $arrayElemAt: ['$arrivingSoon.count', 0] }, 0] },
          today: { $ifNull: [{ $arrayElemAt: ['$today.count', 0] }, 0] },
          all: { $ifNull: [{ $arrayElemAt: ['$all.count', 0] }, 0] },
        },
      },
    ];

    // Execute all aggregations in parallel using Promise.all (Phase 1 + Phase 2 optimization)
    const [
      bookingStatusCounts,
      manualBookingCounts,
      otaBookingCounts,
      allRegularBookings,
    ] = await Promise.all([
      // Main booking collection aggregation
      this.model.aggregate(mainBookingPipeline),
      // Manual bookings (directofflinebookings) - single $facet aggregation
      this.model.db.collection('directofflinebookings').aggregate(manualBookingFacetPipeline).toArray(),
      // OTA bookings (bookingotherotadocuments) - single $facet aggregation
      this.model.db.collection('bookingotherotadocuments').aggregate(otaBookingFacetPipeline).toArray(),
      // Regular bookings "all" count
      this.model.countDocuments({
        propertyId: { $in: propertyIds },
        bookingStatus: { $in: ['success', 'cancelled', 'BDC-Removed'] },
      }),
    ]);

    // Initialize all status counts to 0
    const statusCounts: any = {
      checkingOut: 0,
      checkingIn: 0,
      stayInProgress: 0,
      upcomingStays: 0,
      cancelled: 0,
      completed: 0,
      pendingReview: 0,
      arrivingSoon: 0,
      bookingRequest: 0,
      today: 0,
      manualDirectBooking: 0,
      all: 0,
    };

    // Add regular booking counts from main collection
    if (bookingStatusCounts && bookingStatusCounts.length > 0 && bookingStatusCounts[0]) {
      Object.entries(bookingStatusCounts[0]).forEach(([status, count]) => {
        statusCounts[status] = (typeof count === 'number' ? count : 0);
      });
    }

    // Add manual booking counts from directofflinebookings
    if (manualBookingCounts && manualBookingCounts.length > 0 && manualBookingCounts[0]) {
      const manual = manualBookingCounts[0];
      statusCounts.manualDirectBooking = manual.manualDirectBooking || 0;
      statusCounts.checkingOut += manual.checkingOut || 0;
      statusCounts.checkingIn += manual.checkingIn || 0;
      statusCounts.stayInProgress += manual.stayInProgress || 0;
      statusCounts.upcomingStays += manual.upcomingStays || 0;
      statusCounts.cancelled += manual.cancelled || 0;
      statusCounts.completed += manual.completed || 0;
      statusCounts.arrivingSoon += manual.arrivingSoon || 0;
      statusCounts.today += manual.today || 0;
    }

    // Add OTA booking counts from bookingotherotadocuments
    if (otaBookingCounts && otaBookingCounts.length > 0 && otaBookingCounts[0]) {
      const ota = otaBookingCounts[0];
      statusCounts.checkingOut += ota.checkingOut || 0;
      statusCounts.checkingIn += ota.checkingIn || 0;
      statusCounts.stayInProgress += ota.stayInProgress || 0;
      statusCounts.upcomingStays += ota.upcomingStays || 0;
      statusCounts.cancelled += ota.cancelled || 0;
      statusCounts.completed += ota.completed || 0;
      statusCounts.arrivingSoon += ota.arrivingSoon || 0;
      statusCounts.today += ota.today || 0;
    }

    // Ensure all values are numbers
    Object.keys(statusCounts).forEach((key) => {
      statusCounts[key] = Number(statusCounts[key]) || 0;
    });

    // Calculate total "all" count from all collections
    const manualAllCount = manualBookingCounts?.[0]?.all || 0;
    const otaAllCount = otaBookingCounts?.[0]?.all || 0;
    statusCounts.all = allRegularBookings + otaAllCount + manualAllCount;

    return statusCounts;
  }

  async salesStatementExcel(excelDetailsDto: ExcelDetailsDto) {
    const { sortId, sortBy, search, status, checkIn, checkOut } = excelDetailsDto;
    let sort: any = { _id: -1 };
    let searchFilter = {};
    const pipeline = [];

    pipeline.push(...getBookingStatusForAggragtion());
    if (sortId) {
      sort[sortId] = sortBy;
    } else {
      sort['createdAt'] = -1;
    }

    if (sortId) sort = { [sortId]: sortBy == 'asc' ? 1 : -1 };

    if (search) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      searchFilter = {
        $and: [
          {
            formattedBookingId: {
              $regex: search || '',
              $options: 'i',
            },
          },
        ],
      };
    }
    if (checkIn && checkOut) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      searchFilter = {
        $and: [
          {
            $expr: {
              $gte: [{ $dateToString: { format: '%Y-%m-%d', date: '$checkInDate' } }, checkIn],
            },
          },
          {
            $expr: {
              $lte: [{ $dateToString: { format: '%Y-%m-%d', date: '$checkOutDate' } }, checkOut],
            },
          },
        ],
      };
    }
    if (status) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      searchFilter = {
        $and: [
          {
            tripStatus: status,
          },
        ],
      };
    }

    pipeline.push({
      $match: searchFilter,
    });

    pipeline.push(
      {
        $lookup: {
          from: 'promocodedocuments',
          localField: 'promoCodeId',
          foreignField: '_id',
          as: 'promo',
        },
      },
      {
        $unwind: {
          path: '$promo',
          preserveNullAndEmptyArrays: true,
        },
      },
    );

    pipeline.push({
      $facet: {
        metaData: [
          {
            $count: 'total',
          },
        ],
        records: [
          { $sort: sort },
          {
            $project: {
              promocode: '$promo',
              bookingId: '$bookingId',
              propertyId: '$propertyId',
              bookingStatus: '$bookingStatus',
              // cleaningFees: '$priceDetails.cleaningFee',
              totalPrice: '$bookingAmount',
              taxes: '$priceDetails.gstAmount',
              hhserviceFess: '$priceDetails.serviceFee',
              // serviceFees: '$priceDetails.serviceFee',
              checkIn: '$checkInDate',
              checkOut: '$checkOutDate',
              refund: '$refundData.amount',
              payoutHHHost: '$commissionAmount',
              formatbookingId: '$formattedBookingId',
              // serviceFeeExclTax: '$priceDetails.serviceFeeExclTax',
              // serviceFeeTax: '$priceDetails.serviceFeeTax',
              _id: 0,
            },
          },
        ],
      },
    });

    pipeline.push({
      $project: {
        records: 1,
        total: {
          $let: {
            vars: {
              totalObj: {
                $arrayElemAt: ['$metaData', 0],
              },
            },
            in: '$$totalObj.total',
          },
        },
      },
    });
    const getsalesList = await this.model.aggregate(pipeline);

    const propertyIds = getsalesList?.[0]?.records.map((el) => el.propertyId);
    const contextDatas = await this.propertyClient.send('getPropertySerialIds', propertyIds);
    const propertyDetail: any = await lastValueFrom(contextDatas);
    const contextDatas2 = await this.propertyClient.send('getSettingsList', propertyIds);
    const propertySettingsValue = await lastValueFrom(contextDatas2);
    getsalesList?.[0]?.records.forEach((booking) => {
      if (Array.isArray(propertyDetail) && propertyDetail.length > 0) {
        const propertyDetailMatch = propertyDetail.find(
          (detail) => detail.propertyDetail?._id == booking.propertyId,
        );
        if (propertyDetailMatch) {
          booking.propertyDetails = {
            ...propertyDetailMatch.propertyDetail,
          };
        }
      }
    });
    getsalesList?.[0]?.records.forEach((booking) => {
      if (Array.isArray(propertySettingsValue) && propertySettingsValue.length > 0) {
        const propertyDetailSettings = propertySettingsValue.find(
          (detail) =>
            detail?.propertyMasterSettingsId == propertyMasterSettingIDS.propertyMasterSettingId,
        );
        if (propertyDetailSettings) {
          booking.propertyServiceType = {
            ...propertyDetailSettings,
          };
        }
      }
    });
    const data = getsalesList?.[0]?.records.map((booking) => ({
      promocode: booking.promocode || '',
      bookingId: booking.bookingId || '',
      propertyId: booking.propertyId || '',
      bookingStatus: booking.bookingStatus || '',
      // cleaningFees: booking.cleaningFees || '',
      totalPrice: booking.totalPrice || '',
      taxes: booking.taxes || '',
      hhserviceFees: booking.hhserviceFees || '',
      // serviceFees: booking.serviceFees || '',
      checkIn: booking.checkIn || '',
      checkOut: booking.checkOut || '',
      refund: booking.refund || '',
      payoutHHHost: booking.payoutHHHost || '',
      propertyDetails: booking.propertyDetails || {},
      serviceType: booking.propertyServiceType.value,
      // serviceFeeExclTax: booking.serviceFeeExclTax || '',
      // serviceFeeTax: booking.serviceFeeTax || '',
    }));
    return {
      data,
    };
  }

  async getTransactionList(user: UserDocument, getTransactionListDto: GetTransactionListDto) {
    const { page, pageSize, sortId, sortBy, search, status, fromDate, toDate } =
      getTransactionListDto;

    if (user?.isAdmin === false) {
      throw new UnprocessableEntityException(
        'You are not permitted to use this API, please contact customer support',
      );
    }

    let matchCondition: any = {};

    if (fromDate && toDate) {
      const startOfDayCheckIn = new Date(fromDate);
      startOfDayCheckIn.setUTCHours(0, 0, 0, 0);
      const endOfDayCheckOut = new Date(toDate);
      endOfDayCheckOut.setUTCHours(23, 59, 59, 999);

      matchCondition['paymentData.payload.payment.entity.created_at'] = {
        $gte: startOfDayCheckIn.getTime() / 1000,
        $lte: endOfDayCheckOut.getTime() / 1000,
      };
    }

    if (status) {
      matchCondition['paymentData.payload.payment.entity.status'] = status;
    }

    if (search) {
      matchCondition = {
        $or: [
          {
            bookingId: parseInt(search) || '',
          },
          {
            'bookingContactDetail.firstName': {
              $regex: search || '',
              $options: 'i',
            },
          },
          {
            formattedBookingId: {
              $regex: search || '',
              $options: 'i',
            },
          },
          {
            'bookingContactDetail.lastName': {
              $regex: search || '',
              $options: 'i',
            },
          },
        ],
      };
    }

    const sort: any = {};

    if (sortId) {
      sort[sortId] = sortBy;
    } else {
      sort['createdAt'] = -1;
    }

    const aggregationPipeline = [];

    aggregationPipeline.push(
      {
        $match: {
          ...matchCondition,
          bookingStatus: { $nin: ['created', 'failed'] },
        },
      },
      {
        $lookup: {
          from: 'bookingpaymenttimelinedocuments',
          localField: '_id',
          foreignField: 'orderId',
          as: 'paymentTimeline',
          pipeline: [
            {
              $match: {
                'paymentData.event': {
                  $in: ['payment.failed', 'order.paid', 'refund.created', 'refund.processed'],
                },
              },
            },
          ],
        },
      },
      {
        $unwind: {
          path: '$paymentTimeline',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $sort: sort,
      },
      {
        $facet: {
          data: [
            { $skip: (page - 1) * pageSize },
            { $limit: +pageSize },
            {
              $project: {
                bookingId: '$bookingId',
                formattedBookingId: '$formattedBookingId',
                fullName: {
                  $concat: [
                    '$bookingContactDetail.firstName',
                    ' ',
                    '$bookingContactDetail.lastName',
                  ],
                },
                phone: '$bookingContactDetail.phone',
                bookingStatus: '$bookingStatus',
                transactionStatus: '$paymentTimeline.paymentData.payload.payment.entity.status',
                transactionDate: {
                  $toDate: {
                    $multiply: [
                      '$paymentTimeline.paymentData.payload.payment.entity.created_at',
                      1000,
                    ],
                  },
                },
                transactionAmount: {
                  $divide: ['$paymentTimeline.paymentData.payload.payment.entity.amount', 100],
                },
                propertyId: '$propertyId',
                _id: 0,
              },
            },
          ],
          metaData: [
            {
              $count: 'total',
            },
          ],
        },
      },
    );

    aggregationPipeline.push({
      $project: {
        data: 1,
        total: {
          $let: {
            vars: {
              totalObj: {
                $arrayElemAt: ['$metaData', 0],
              },
            },
            in: '$$totalObj.total',
          },
        },
      },
    });

    const getBookingDetailsWithStatus = await this.model.aggregate(aggregationPipeline);
    const propertyIds = getBookingDetailsWithStatus?.[0]?.data.map((el) => el.propertyId);

    const contextDatas = await this.propertyClient.send('getPropertySerialIds', propertyIds);
    const propertyDetail = await lastValueFrom(contextDatas);

    getBookingDetailsWithStatus?.[0]?.data.forEach((booking) => {
      if (Array.isArray(propertyDetail) && propertyDetail.length > 0) {
        const propertyDetailMatch = propertyDetail.find(
          (detail) => detail.propertyDetail?._id == booking.propertyId,
        );
        if (propertyDetailMatch) {
          booking.propertyDetail = {
            ...propertyDetailMatch.propertyDetail,
          };
        }
      }
    });
    return {
      data: getBookingDetailsWithStatus?.[0]?.data,
      totalCount: getBookingDetailsWithStatus?.[0]?.total || 0,
      totalPage: +Math.floor((getBookingDetailsWithStatus?.[0]?.total - 1) / pageSize) + 1 || 0,
      PageSize: +pageSize,
    };
  }

  async getBookingDateList(propertyId) {
    return await this.model
      .find({ propertyId: propertyId, bookingStatus: BookingStatus.SUCCESS })
      .select(['checkInDate', 'checkOutDate', 'bookingStatus']);
  }

  async getBookingsDatas(_id: Types.ObjectId[]) {
    const bookings = await this.model
      .find({ _id: { $in: _id } })
      .select([
        'bookingContactDetail',
        'bookingStatus',
        'bookingAmount',
        'checkInDate',
        'checkOutDate',
        'bookingDate',
        'formattedBookingId',
        'bookingId',
        'userId',
        'guestDetails',
        'emergencyContactInformation',
        'guestInformation',
        'priceDetails',
      ])
      .exec();

    // Add the fullName field to each booking
    const bookingsWithFullName = bookings.map((booking) => ({
      ...booking.toObject(),
      fullName: `${booking.bookingContactDetail.firstName || ''} ${booking.bookingContactDetail.lastName || ''
        }`.trim(),
    }));

    return bookingsWithFullName;
  }

  async markPayoutAsPaid(markAsPaidBodyDto: MarkAsPaidBodyDto) {
    const { bookingId, userType } = markAsPaidBodyDto;

    const bookingDetails = await this.findOne({ bookingId });
    const userPayouts = bookingDetails?.userPayouts;

    const updateIndex = userPayouts.findIndex(
      (el) => el.userType === userType && el.status === true,
    );
    if (updateIndex === -1) {
      throw new BadRequestException('userPayout Not found');
    }

    userPayouts[updateIndex].isPaid = true;
    userPayouts[updateIndex].paidOn = new Date();

    const bookingData = await this.findOneAndUpdate({ bookingId }, { userPayouts });

    return {
      userPayouts,
      bookingData,
    };
  }
  async earingsSummary(
    user: UserDocument,
    getBookingEarningStatementsDto: GetBookingEarningStatementsDto,
  ) {
    const { page, pageSize, sortId, sortBy, search, status, checkIn, checkOut, propertyId } =
      getBookingEarningStatementsDto;

    const contextProperty = this.propertyClient.send('getUserProperty', user._id);
    const propertyList = await lastValueFrom(contextProperty);
    const propertyIdss = propertyList
      .map((property) => (property?._id ? new ObjectId(property._id) : null))
      .filter((id) => id !== null); // Filter out any null values
    const pipeline: PipelineStage[] = [];
    let sort: any = {};
    let searchFilter: any = {};
    let statusFilter: any = {};

    const currentDate = new Date();

    const currentUTCDate = new Date(currentDate.toISOString());

    if (sortId) {
      sort[sortId] = sortBy;
    } else {
      sort['sortOrder'] = 1;
      sort['bookingDetail.checkIn'] = -1;
    }

    if (sortId) sort = { [sortId]: sortBy == 'asc' ? 1 : -1 };

    if (search) {
      searchFilter = {
        $or: [
          {
            formattedBookingId: {
              $regex: search || '',
              $options: 'i',
            },
          },
          {
            bookingId: parseInt(search) || '',
          },
        ],
      };
    }

    if (status) {
      statusFilter['salesStatus'] = status;
    }

    if (checkIn && checkOut) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      searchFilter = {
        $expr: {
          $and: [
            {
              $gte: [{ $toDate: '$checkInDate' }, { $toDate: checkIn }],
            },
            {
              $lte: [{ $toDate: '$checkInDate' }, { $toDate: checkOut }],
            },
          ],
        },
      };
    }

    pipeline.push({
      $match: {
        $and: [
          { propertyId: { $in: propertyIdss } },
          {
            bookingStatus: { $in: ['success', 'cancelled'] },
          },
        ],
      },
    });
    pipeline.push(...getBookingStatusForAggragtion());

    pipeline.push(...getSalesStatusForAggregation(currentUTCDate));

    pipeline.push({
      $sort: sort,
    });

    pipeline.push({
      $match: {
        $and: [searchFilter, statusFilter],
      },
    });

    if (propertyId) {
      pipeline.push({
        $match: { propertyId: new Types.ObjectId(propertyId) },
      });
    }

    pipeline.push({
      $facet: {
        metaData: [
          {
            $count: 'total',
          },
        ],
        records: [
          { $sort: sort },
          { $skip: +pageSize * (+page - 1) },
          { $limit: +pageSize },
          {
            $project: {
              _id: 1,
              bookingId: '$bookingId',
              bookingDate: '$bookingDate',
              propertyId: '$propertyId',
              bookingStatus: '$bookingStatus',
              checkIn: '$checkInDate',
              promoCode: '$promoCodeData.code',
              checkOut: '$checkOutDate',
              formatbookingId: '$formattedBookingId',
              OnPaid: '$userPayouts.paidOn',
              salesStatus: '$salesStatus',
              // Adding the earning field using a conditional
              earning: {
                $round: [
                  {
                    $cond: {
                      if: { $eq: ['$bookingStatus', 'cancelled'] },
                      then: {
                        $ifNull: [
                          '$cancellationDetail.earningPayoutDetails.payout.owner.actualAmount',
                          '$cancellationDetail.earningPayoutDetails.payout.owner.actualAmount',
                          0,
                        ],
                      }, // Use cancellation details for cancelled bookings
                      else: {
                        $ifNull: ['$earningPayoutDetails.payout.owner.actualAmount', 0],
                      }, // Use earning details for successful bookings
                    },
                  },
                  2, // Specify 2 decimal places
                ],
              },
            },
          },
        ],
      },
    });

    pipeline.push({
      $project: {
        records: 1,
        total: {
          $let: {
            vars: {
              totalObj: {
                $arrayElemAt: ['$metaData', 0],
              },
            },
            in: '$$totalObj.total',
          },
        },
      },
    });

    const getsalesList = await this.model.aggregate(pipeline);
    console.log(getsalesList?.[0]?.records[0]);

    const propertyIds = getsalesList?.[0]?.records.map((el) => el.propertyId);

    const propertyDetail: any = await lastValueFrom(
      this.propertyClient.send('salesListPropertyInfo', propertyIds),
    );

    getsalesList?.[0]?.records.forEach((booking) => {
      const tripStatus = getBookingStatus({
        checkInDate: booking.checkIn,
        checkOutDate: booking.checkOut,
        bookingStatus: booking.bookingStatus,
      });

      // Add trip status to the booking object
      booking.tripStatus = tripStatus;
      if (Array.isArray(propertyDetail) && propertyDetail.length > 0) {
        const propertyDetailMatch = propertyDetail.find(
          (detail) => detail?._id == booking.propertyId,
        );

        if (propertyDetailMatch) {
          booking.propertyDetails = {
            _id: propertyDetailMatch._id,
            propertySerialId: propertyDetailMatch.propertySerialId,
            title: propertyDetailMatch.title,
          };
        }
      }
    });
    return {
      data: getsalesList?.[0]?.records,
      totalCount: getsalesList?.[0]?.total,
      totalPage: +Math.floor((getsalesList?.[0]?.total - 1) / pageSize) + 1 || 0,
      PageSize: +pageSize,
    };
  }

  async propertyWiseEarning(
    user: UserDocument,
    getBookingEarningStatementsDto: GetBookingEarningStatementsDto,
  ) {
    const { page, pageSize, sortId, sortBy, search } = getBookingEarningStatementsDto;
    const currentDate = new Date();

    const currentUTCDate = new Date(currentDate.toISOString());

    // Get accessible properties for the user
    const contextProperty = this.propertyClient.send('getUserProperty', user._id);
    const propertyList = await lastValueFrom(contextProperty);
    const propertyIds = propertyList
      .map((property) => property?._id && new ObjectId(property._id))
      .filter(Boolean);

    // Base pipeline setup
    let sort: any = { createdAt: -1 };
    if (sortId) sort[sortId] = sortBy === 'asc' ? 1 : -1;

    const basePipeline: PipelineStage[] = [
      {
        $match: {
          propertyId: { $in: propertyIds },
          bookingStatus: { $in: ['success', 'cancelled'] },
        },
      },
    ];

    basePipeline.push(...getBookingStatusForAggragtion());

    basePipeline.push(...getSalesStatusForAggregation(currentUTCDate));

    // Search filter if provided
    if (search) {
      const searchFilter = {
        $or: [
          { formattedBookingId: { $regex: search, $options: 'i' } },
          { bookingId: parseInt(search) || 0 },
        ],
      };
      basePipeline.push({ $match: searchFilter });
    }

    // Group bookings by propertyId for earnings and count calculations
    basePipeline.push(
      {
        $project: {
          propertyId: 1,
          bookingId: 1,
          salesStatus: 1,
          earning: {
            $cond: {
              if: { $eq: ['$bookingStatus', 'cancelled'] },
              then: {
                $ifNull: ['$cancellationDetail.earningPayoutDetails.payout.owner.actualAmount', 0],
              },
              else: { $ifNull: ['$earningPayoutDetails.payout.owner.actualAmount', 0] },
            },
          },
        },
      },
      {
        $group: {
          _id: '$propertyId',
          totalEarnings: { $sum: '$earning' },
          upcomingPayouts: {
            $sum: {
              $cond: {
                if: { $in: ['$salesStatus', ['Upcoming Pay', 'Pending Payout']] },
                then: '$earning',
                else: 0,
              },
            },
          },
          paidPayouts: {
            $sum: {
              $cond: { if: { $eq: ['$salesStatus', 'Paid'] }, then: '$earning', else: 0 },
            },
          },
          upcomingPayoutCount: {
            $sum: {
              $cond: {
                if: { $in: ['$salesStatus', ['Upcoming Pay', 'Pending Payout']] },
                then: 1,
                else: 0,
              },
            },
          },
          paidPayoutCount: {
            $sum: {
              $cond: { if: { $eq: ['$salesStatus', 'Paid'] }, then: 1, else: 0 },
            },
          },
          bookingCount: { $sum: 1 },
        },
      },
    );

    // Count total properties for pagination purposes
    const countPipeline = [...basePipeline, { $count: 'totalCount' }];
    const countResult = await this.model.aggregate(countPipeline);
    const totalCount = countResult?.[0]?.totalCount ?? 0;
    const totalPage = Math.ceil(totalCount / pageSize);

    // Apply pagination, sorting, and projection to the grouped properties
    basePipeline.push(
      {
        $project: {
          totalEarnings: { $round: ['$totalEarnings', 2] },
          upcomingPayouts: { $round: ['$upcomingPayouts', 2] },
          paidPayouts: 1,
          upcomingPayoutCount: 1,
          paidPayoutCount: 1,
          bookingCount: 1,
        },
      },
      { $sort: sort },
      { $skip: (page - 1) * pageSize },
      { $limit: +pageSize },
    );

    // Retrieve the paginated property-level earnings data
    const propertyEarningsList = await this.model.aggregate(basePipeline);

    // Retrieve property details for properties in the paginated results
    const propertyIdsInPage = propertyEarningsList.map((record) => record._id);
    const propertyDetail = await lastValueFrom(
      this.propertyClient.send('salesListPropertyInfo', propertyIdsInPage),
    );

    // Map property details to each property earnings record
    propertyEarningsList.forEach((record) => {
      const propertyDetailMatch = propertyDetail.find(
        (detail) => detail._id.toString() === record._id.toString(),
      );
      if (propertyDetailMatch) {
        record.propertyDetails = {
          propertyId: propertyDetailMatch._id,
          propertySerialId: propertyDetailMatch.propertySerialId,
          title: propertyDetailMatch.title,
        };
      }
    });

    return {
      data: propertyEarningsList,
      totalCount,
      totalPage,
      pageSize: +pageSize,
    };
  }

  async totalOwnerEarnings(user: UserDocument) {
    // Fetch the user's properties
    const contextProperty = this.propertyClient.send('getUserProperty', user._id);
    const propertyList = await lastValueFrom(contextProperty);

    // Convert property _id's to ObjectIds and filter out null values
    const propertyIdss = propertyList
      .map((property) => (property?._id ? new ObjectId(property._id) : null))
      .filter((id) => id !== null);

    // Build the aggregation pipeline
    const pipeline: PipelineStage[] = [];

    const currentDate = new Date();
    const currentUTCDate = new Date(currentDate.toISOString());

    // Match the properties and booking status
    pipeline.push({
      $match: {
        $and: [
          { propertyId: { $in: propertyIdss } },
          { bookingStatus: { $in: ['success', 'cancelled'] } },
        ],
      },
    });

    pipeline.push(...getBookingStatusForAggragtion());
    pipeline.push(...getSalesStatusForAggregation(currentUTCDate));

    // Project necessary fields
    pipeline.push({
      $project: {
        earning: {
          $cond: {
            if: { $eq: ['$bookingStatus', 'cancelled'] },
            then: {
              $ifNull: ['$cancellationDetail.earningPayoutDetails.payout.owner.actualAmount', 0],
            },
            else: { $ifNull: ['$earningPayoutDetails.payout.owner.actualAmount', 0] },
          },
        },
        bookingId: 1,
        salesStatus: 1,
        _id: 0,
      },
    });

    // Execute the pipeline
    const getsalesList = await this.model.aggregate(pipeline);

    // Calculate total earnings, upcoming payouts, and their counts
    let totalEarnings = 0;
    let upcomingPayouts = 0;
    let pendingPayoutTotal = 0;
    let upcomingPayoutCount = 0;
    let paidPayoutCount = 0;

    getsalesList.forEach((booking) => {
      if (booking.salesStatus === 'Paid') {
        totalEarnings += booking.earning;
        paidPayoutCount++;
      } else if (booking.salesStatus === 'Upcoming Pay') {
        upcomingPayouts += booking.earning;
        upcomingPayoutCount++;
      } else if (booking.salesStatus === 'Pending Payout') {
        pendingPayoutTotal += booking.earning;
        upcomingPayoutCount++;
      }
    });

    // pendingPayoutTotal is the sum of upcoming and pending payouts
    pendingPayoutTotal += upcomingPayouts;
    const total = totalEarnings + upcomingPayouts + pendingPayoutTotal;

    // Define the response
    return {
      totalEarnings: `${totalEarnings.toFixed(2)}`,
      upcomingPayouts: `${pendingPayoutTotal.toFixed(2)}`, // Total of upcoming and pending payouts
      upcomingPayoutCount: upcomingPayoutCount,
      paidPayoutCount: paidPayoutCount,
      total: total.toFixed(2),
    };
  }

  async getDirectBookingId({
    propertyId,
    checkIn,
    checkOut,
  }: {
    propertyId: string;
    checkIn: string;
    checkOut: string;
  }) {
    const data = await this.model
      .aggregate([
        {
          $match: {
            propertyId: new ObjectId(propertyId),
            bookingStatus: BookingStatus.CREATED,
            bookedVia: BookedVia.HHDIRECT,
            $and: [
              {
                $expr: {
                  $gte: [
                    new Date(checkIn),
                    {
                      $toDate: {
                        $dateToString: {
                          format: '%Y-%m-%d',
                          date: '$checkInDate',
                        },
                      },
                    },
                  ],
                },
              },
              {
                $expr: {
                  $lt: [
                    new Date(checkIn),
                    {
                      $toDate: {
                        $dateToString: {
                          format: '%Y-%m-%d',
                          date: '$checkOutDate',
                        },
                      },
                    },
                  ],
                },
              },
            ],
            status: true,
          },
        },
        { $project: { _id: 1 } },
      ])
      .exec();

    return data[0];
  }

  async getBasicBookingInfo(bookingId: number) {
    return await this.model
      .findOne({ bookingId, status: true })
      .select(['formattedBookingId', 'bookingId', 'bookingStatus']);
  }

  async markBalanceReceived(bookingId: number) {
    const booking = await this.model.findOne({ bookingId, status: true });

    if (!booking) {
      throw new BadRequestException('Booking not found');
    }

    return await this.model.updateOne(
      { bookingId },
      {
        balanceAmount: 0,
        paidAmount: Number(booking.paidAmount) + Number(booking.balanceAmount),
      },
    );
  }

  async getPayoutSummary(payoutFilter) {
    const pipeline: PipelineStage[] = [];

    const filter = (f = []) => ({
      $and: [
        {
          bookingStatus: { $in: ['success', 'cancelled'] },
        },
        ...f,
        payoutFilter,
      ],
    });
    pipeline.push({
      $match: filter([
        {
          paymentStatus: { $in: ['captured', 'authorized', 'refund'] },
        },
      ]),
    });

    pipeline.push({
      $addFields: {
        ownerPayout: {
          $cond: {
            if: {
              $eq: ['$bookingStatus', 'success'],
            },
            then: '$earningPayoutDetails.payout.owner.actualAmount',
            else: '$cancellationDetail.earningPayoutDetails.payout.owner.actualAmount',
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

    pipeline.push({
      $unionWith: {
        coll: 'bookingotherotadocuments',
        pipeline: [
          {
            $match: filter(),
          },
          {
            $addFields: {
              ownerPayout: '$priceDetails.ownerPayout',
            },
          },
          {
            $project: {
              checkInDate: 1,
              checkOutDate: 1,
              bookingStatus: 1,
              ownerPayout: 1,
              userPayouts: 1,
            },
          },
        ],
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
        _id: null, // Group all the results together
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

    const pipeline2: PipelineStage[] = [
      {
        $match: {
          $and: [
            {
              bookingStatus: 'success',
            },
            {
              balanceAmount: { $gt: 0 },
            },
          ],
        },
      },
      {
        $project: {
          balanceAmount: 1,
        },
      },
      {
        $group: {
          _id: '$_id',
          totalValue: { $sum: '$balanceAmount' },
          count: { $sum: 1 },
        },
      },
      {
        $group: {
          _id: null,
          balanceAmount: { $sum: '$totalValue' },
          balanceCount: { $sum: '$count' },
        },
      },
      {
        $set: {
          balanceAmount: {
            $convert: {
              input: '$balanceAmount',
              to: 'double',
            },
          },
        },
      },
    ];

    const balanceData = await this.model.aggregate(pipeline2);

    return {
      ...data?.[0],
      ...balanceData?.[0],
      _id: undefined,
    };
  }

  async getPropertyDetails(data: any[]) {
    const propertyIds = [...new Set(data.map((el) => String(el.propertyId)))];
    const contextDatas = this.propertyClient.send('getPropertyBasicDetails', propertyIds);
    const propertyDetail: any[] = await lastValueFrom(contextDatas);
    const propertyDetailObj = propertyDetail?.reduce(
      (a, c) => ({
        ...a,
        [String(c._id)]: c,
      }),
      {},
    );

    return data?.map((el) => ({
      ...el,
      propertyDetails: {
        ...propertyDetailObj[el.propertyId],
      },
      propertyId: undefined,
    }));
  }

  async getPayoutList(type: string, payoutFilter) {
    if (type === 'balance') {
      const pipeline: PipelineStage[] = [
        {
          $match: {
            $and: [
              {
                bookingStatus: 'success',
              },

              {
                balanceAmount: { $gt: 0 },
              },
            ],
          },
        },

        {
          $addFields: {
            totalAmount: '$priceDetails.totalPrice',
          },
        },
      ];

      pipeline.push(...getBookingStatusForAggragtion());
      pipeline.push(...getSalesStatusForAggregation(new Date(new Date().toISOString())));

      pipeline.push({
        $sort: {
          checkInDate: 1,
        },
      });

      pipeline.push({
        $set: {
          balanceAmount: {
            $toInt: '$balanceAmount',
          },
          paidAmount: {
            $toInt: '$paidAmount',
          },
          totalAmount: {
            $toInt: '$totalAmount',
          },
        },
      });

      pipeline.push({
        $project: {
          balanceAmount: 1,

          paidAmount: 1,

          totalAmount: 1,

          checkInDate: 1,

          checkOutDate: 1,

          formattedBookingId: 1,

          bookingId: 1,

          userId: 1,

          propertyId: 1,

          bookedVia: 1,

          tripStatus: 1,
        },
      });

      const balanceData = await this.model.aggregate(pipeline);

      return await this.getPropertyDetails(balanceData);
    } else {
      const pipeline: PipelineStage[] = [];

      const filter = (f = []) => ({
        $and: [
          {
            bookingStatus: { $in: ['success', 'cancelled'] },
          },

          ...f,

          payoutFilter,
        ],
      });

      pipeline.push({
        $match: filter([
          {
            paymentStatus: { $in: ['captured', 'authorized', 'refund'] },
          },
        ]),
      });

      pipeline.push({
        $addFields: {
          ownerPayout: {
            $cond: {
              if: {
                $eq: ['$bookingStatus', 'success'],
              },

              then: '$earningPayoutDetails.payout.owner.actualAmount',

              else: '$cancellationDetail.earningPayoutDetails.payout.owner.actualAmount',
            },
          },

          totalAmount: {
            $toInt: '$bookingAmount',
          },
        },
      });

      pipeline.push({
        $unionWith: {
          coll: 'bookingotherotadocuments',

          pipeline: [
            {
              $match: filter(),
            },

            {
              $addFields: {
                ownerPayout: '$priceDetails.ownerPayout',

                totalAmount: '$priceDetails.totalAmount',

                formattedBookingId: '$sourceBookingId',

                bookedVia: '$source',
              },
            },
          ],
        },
      });

      pipeline.push(...getBookingStatusForAggragtion());

      pipeline.push(...getSalesStatusForAggregation(new Date(new Date().toISOString())));

      if (type === 'pendingPayout') {
        pipeline.push({
          $match: {
            salesStatus: 'Pending Payout',
          },
        });
      }

      if (type === 'upcomingPayout') {
        pipeline.push({
          $match: {
            salesStatus: 'Upcoming Pay',
          },
        });
      }

      pipeline.push({
        $sort: {
          checkInDate: 1,
        },
      });

      pipeline.push({
        $project: {
          checkInDate: 1,

          checkOutDate: 1,

          bookingStatus: 1,

          ownerPayout: 1,

          userPayouts: 1,

          tripStatus: 1,

          salesStatus: 1,

          formattedBookingId: 1,

          propertyId: 1,

          bookedVia: 1,

          totalAmount: 1,

          bookingId: 1,
        },
      });

      const data = await this.model.aggregate(pipeline);

      return await this.getPropertyDetails(data);
    }
  }

  async getReservationList(getReservationList: GetReservationList, user: UserDocument) {
    const page = Number(getReservationList.page) || 1;
    const pageSize = Number(getReservationList.pageSize) || 10;
    const { search, filter, status, source, checkInFrom, checkInTo, planType, dateFilterType, tripStatus } = getReservationList;
    const effectiveFilter = filter ?? status;

    // PERF: Cache date calculations to avoid repeated Date object creation
    const now = new Date();
    const currentUTCDate = new Date(now.toISOString());
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0));
    const todayEnd = new Date(new Date().setHours(23, 59, 59, 999));
    const in48Hours = new Date(currentUTCDate.getTime() + 48 * 60 * 60 * 1000);
    const last7DaysStart = new Date(new Date().setDate(new Date().getDate() - 6));
    const last30DaysStart = new Date(new Date().setDate(new Date().getDate() - 29));
    const last12MonthsStart = new Date(new Date().setMonth(new Date().getMonth() - 11, 1));

    // PERF: Fetch user properties FIRST to enable early filtering
    let userPropertyList: any[] = [];
    let propertyObjectIds: ObjectId[] = [];

    if ((user?.userType as any)?.code !== 'admin') {
      userPropertyList = await lastValueFrom(
        this.propertyClient.send('getUserProperty', user._id),
      );

      // Filter by planType if provided
      if (planType) {
        const propertyIds = userPropertyList.map((el) => new ObjectId(el._id));
        const payload = { propertyIds, planType };
        const filteredProperties = await lastValueFrom(
          this.propertyClient.send('salesListPropertyInfo', payload),
        );
        userPropertyList = filteredProperties || [];
      }

      propertyObjectIds = userPropertyList.map((el) => new ObjectId(el._id));

      // Early exit if no properties
      if (propertyObjectIds.length === 0) {
        return {
          data: [],
          totalCount: 0,
          totalPage: 0,
          PageSize: pageSize,
        };
      }
    } else if (planType) {
      // For admin users, get all properties with the specified planType
      try {
        const allProperties = await lastValueFrom(
          this.propertyClient.send('getPropertiesByPlanType', { planType: String(planType) }),
        );
        userPropertyList = Array.isArray(allProperties) ? allProperties : [];
        propertyObjectIds = userPropertyList.map((el) => new ObjectId(el._id));
      } catch (error) {
        this.logger.error('Error fetching properties by planType:', error);
        return {
          data: [],
          totalCount: 0,
          totalPage: 0,
          PageSize: pageSize,
        };
      }

      if (userPropertyList.length === 0) {
        return {
          data: [],
          totalCount: 0,
          totalPage: 0,
          PageSize: pageSize,
        };
      }
    }

    // PERF: Use Date objects directly instead of $dateToString for index-friendly comparison
    const checkInMatch = checkInFrom && checkInTo && dateFilterType !== 'bookingDate' ? {
      $match: {
        bookingStatus: { $nin: [BookingStatus.FAILED] },
        checkInDate: {
          $gte: new Date(checkInFrom + 'T00:00:00.000Z'),
          $lte: new Date(checkInTo + 'T23:59:59.999Z'),
        },
      },
    } : null;
    console.log(checkInMatch);
    const searchMatch = {
      $match: {
        $or: [
          {
            $expr: {
              $regexMatch: {
                input: { $toString: '$formattedBookingId' },
                regex: search,
                options: 'i',
              },
            },
          },
          {
            $expr: {
              $regexMatch: {
                input: { $ifNull: ['$bookingContactDetail.firstName', ''] },
                regex: search,
                options: 'i',
              },
            },
          },
          {
            $expr: {
              $regexMatch: {
                input: { $ifNull: ['$bookingContactDetail.lastName', ''] },
                regex: search,
                options: 'i',
              },
            },
          },
          {
            $expr: {
              $regexMatch: {
                input: {
                  $concat: [
                    { $ifNull: ['$bookingContactDetail.firstName', ''] },
                    ' ',
                    { $ifNull: ['$bookingContactDetail.lastName', ''] },
                  ],
                },
                regex: search,
                options: 'i',
              },
            },
          },
          {
            $expr: {
              $regexMatch: {
                input: { $ifNull: ['$bookingContactDetail.email', ''] },
                regex: search,
                options: 'i',
              },
            },
          },
          {
            $expr: {
              $regexMatch: {
                input: { $toString: { $ifNull: ['$bookingContactDetail.phone', ''] } },
                regex: search,
                options: 'i',
              },
            },
          },
        ],
      },
    };
    const sourceMatch = {
      $match: {
        bookedVia: source === 'homeyhuts'
          ? { $in: ['webplatform', 'chatbot', 'hhdirect'] }
          : source,
      },
    };
    const arrivingSoonMatch = {
      $match: buildArrivingSoonMatchCondition(currentUTCDate, in48Hours),
    };
    const todayCheckInMatch = {
      $match: {
        bookingStatus: { $nin: [BookingStatus.CANCELLED, BookingStatus.FAILED] },
        checkInDate: {
          $gte: todayStart,
          $lt: todayEnd,
        },
      },
    };
    const todayCheckOutMatch = {
      $match: {
        bookingStatus: { $nin: [BookingStatus.CANCELLED, BookingStatus.FAILED] },
        checkOutDate: {
          $gte: todayStart,
          $lt: todayEnd,
        },
      },
    };
    const last7DaysMatch = {
      $match: {
        checkInDate: {
          $gte: last7DaysStart,
          $lt: todayEnd,
        },
      },
    };
    const last30DaysMatch = {
      $match: {
        checkInDate: {
          $gte: last30DaysStart,
          $lt: todayEnd,
        },
      },
    };
    const last12MonthsMatch = {
      $match: {
        checkInDate: {
          $gte: last12MonthsStart,
          $lt: todayEnd,
        },
      },
    };
    const pendingReviewMatch = {
      $match: {
        // NOTE: isOtherOTA check removed - OTA bookings are already excluded via $unionWith skip
        bookingStatus: 'success',
        $expr: {
          $and: [
            { $gt: [now, { $toDate: '$checkOutDate' }] },
            {
              $lt: [
                now,
                { $add: [{ $toDate: '$checkOutDate' }, 1000 * 60 * 60 * 24 * 15] },
              ],
            },
          ],
        },
        $or: [{ ratingDetails: { $exists: false } }, { ratingDetails: { $size: 0 } }],
      },

    };

    const bookingRequest = {
      $match: buildBookingRequestMatchCondition(),
    };
    // Add sorting by latest request date and status
    const sortByLatestRequest = {
      $addFields: {
        latestRequest: {
          $arrayElemAt: [
            {
              $sortArray: {
                input: '$ConfirmationPipeline',
                sortBy: { createdAt: -1 },
              },
            },
            0,
          ],
        },
        statusOrder: {
          $switch: {
            branches: [
              { case: { $eq: ['$latestRequest.requestStatus', 'PENDING'] }, then: 1 },
              { case: { $eq: ['$latestRequest.requestStatus', 'APPROVED'] }, then: 2 },
              { case: { $eq: ['$latestRequest.requestStatus', 'DECLINED'] }, then: 3 },
              { case: { $eq: ['$latestRequest.requestStatus', 'CANCELLED'] }, then: 4 },
            ],
            default: 5,
          },
        },
      },
    };

    const sortStage = {
      $sort: {
        statusOrder: 1 as 1 | -1,
        'latestRequest.createdAt': -1 as 1 | -1,
      },
    } as PipelineStage;

    const project = {
      checkInDate: 1,
      checkOutDate: 1,
      bookingStatus: 1,
      bookedVia: 1,
      bookingDate: 1,
      formattedBookingId: 1,
      bookingContactDetail: 1,
      propertyId: 1,
      tripStatus: 1,
      bookingId: 1,
      ConfirmationPipeline: 1,
      priceDetails: 1,
      earningPayoutDetails: 1,
      guestDetails: 1,
      createdAt: 1,
    };

    const pipeline: PipelineStage[] = [];

    if (effectiveFilter !== 'bookingRequest') {
      pipeline.push({
        $match: {
          bookingStatus: {
            $nin: ['created', null, 'failed'],
          },
        },
      });
    }

    // PERF: Apply propertyId filter EARLY to reduce documents before $unionWith
    if (propertyObjectIds.length > 0) {
      pipeline.push({
        $match: {
          propertyId: {
            $in: propertyObjectIds,
          },
        },
      });
    }

    if (checkInMatch) pipeline.push(checkInMatch);
    if (search) pipeline.push(searchMatch);
    if (source) pipeline.push(sourceMatch);
    if (effectiveFilter === 'arrivingSoon') pipeline.push(arrivingSoonMatch);
    if (effectiveFilter === 'todayCheckIn') pipeline.push(todayCheckInMatch);
    if (effectiveFilter === 'todayCheckOut') pipeline.push(todayCheckOutMatch);
    if (effectiveFilter === 'last7Days') pipeline.push(last7DaysMatch);
    if (effectiveFilter === 'last30Days') pipeline.push(last30DaysMatch);
    if (effectiveFilter === 'last12Months') pipeline.push(last12MonthsMatch);
    if (effectiveFilter === 'pendingReview') pipeline.push(pendingReviewMatch);
    if (effectiveFilter === 'bookingRequest') {
      pipeline.push(bookingRequest);
      pipeline.push(sortByLatestRequest);
      pipeline.push(sortStage);
    }

    pipeline.push({
      $addFields: {
        bookingDate: {
          $cond: {
            if: {
              $eq: ['$bookingStatus', 'success'],
            },
            then: '$bookingDate',
            else: '$cancellationDetail.cancellationDate',
          },
        },
      },
    });

    // Include OTA bookings for all filters except pendingReview and when source is homeyhuts
    if (effectiveFilter !== 'pendingReview' && source !== 'homeyhuts') {
      pipeline.push({
        $unionWith: {
          coll: 'bookingotherotadocuments',
          pipeline: [
            {
              $match: {
                // PERF: Filter by propertyId inside $unionWith
                ...(propertyObjectIds.length > 0
                  ? { propertyId: { $in: propertyObjectIds } }
                  : { propertyId: { $ne: null } }),
                bookingStatus: {
                  $nin: ['created', null, 'failed'],
                },
              },
            },
            ...(checkInMatch ? [checkInMatch] : []),
            {
              $addFields: {
                formattedBookingId: '$sourceBookingId',
                bookedVia: '$source',
                bookingDate: {
                  $cond: {
                    if: {
                      $eq: ['$bookingStatus', 'success'],
                    },
                    then: '$createdAt',
                    else: '$updatedAt',
                  },
                },
              },
            },
            ...(search ? [searchMatch] : []),
            ...(source
              ? [source === 'MMT/Goibibo'
                  ? { $match: { bookedVia: { $in: ['makemytrip', 'Goibibo'] } } }
                  : sourceMatch]
              : []),
            ...(effectiveFilter === 'arrivingSoon' ? [arrivingSoonMatch] : []),
            ...(effectiveFilter === 'todayCheckIn' ? [todayCheckInMatch] : []),
            ...(effectiveFilter === 'todayCheckOut' ? [todayCheckOutMatch] : []),
            ...(effectiveFilter === 'last7Days' ? [last7DaysMatch] : []),
            ...(effectiveFilter === 'last30Days' ? [last30DaysMatch] : []),
            ...(effectiveFilter === 'last12Months' ? [last12MonthsMatch] : []),
            ...(effectiveFilter === 'bookingRequest' ? [bookingRequest] : []),
            {
              $project: project,
            },
          ],
        },
      });
    }
    // NOTE: Property filtering already applied at beginning of function (propertyObjectIds)

    // Include 
    //  direct bookings for all filters except when source is specified
    if (effectiveFilter !== 'bookingRequest' && effectiveFilter !== 'pendingReview' && !source) {
      pipeline.push({
        $unionWith: {
          coll: 'directofflinebookings',
          pipeline: [
            {
              $match: {
                // PERF: Filter by propertyId inside $unionWith
                ...(propertyObjectIds.length > 0
                  ? { propertyId: { $in: propertyObjectIds } }
                  : {}),
                // Exclude cancelled bookings for arrivingSoon/todayCheckIn/todayCheckOut filters
                // Note: Do NOT exclude null - directofflinebookings may have null bookingStatus for active bookings
                ...(effectiveFilter === 'arrivingSoon' || effectiveFilter === 'todayCheckIn' || effectiveFilter === 'todayCheckOut'
                  ? { bookingStatus: { $nin: ['cancelled', 'CANCELLED', BookingStatus.CANCELLED] } }
                  : {}),
                status: true,
                deleted: false
              },
            },
            ...(checkInMatch ? [checkInMatch] : []),
            {
              $addFields: {
                bookingDate: '$createdAt',
                advanceAmount: '$advanceAmount',
                balanceAmount: '$balanceAmount',
                totalAmount: '$totalAmount',
                bookingContactDetail: '$bookingContactDetail',
                guestDetails: '$guestDetails',
                propertyId: '$propertyId',
                checkInDate: '$checkInDate',
                checkOutDate: '$checkOutDate',
                formattedBookingId: '$formattedBookingId',
                bookedVia: 'manual',
                bookingStatus: {
                  $cond: {
                    if: { $eq: ['$bookingStatus', BookingStatus.CANCELLED] },
                    then: 'cancelled',
                    else: 'success',
                  },
                },
                tripStatus: {
                  $switch: {
                    branches: [
                      { case: { $eq: ['$bookingStatus', BookingStatus.CANCELLED] }, then: 'cancelled' },
                      { case: { $lt: ['$checkOutDate', now] }, then: 'completed' },
                      { case: { $and: [{ $lte: ['$checkInDate', now] }, { $gte: ['$checkOutDate', now] }] }, then: 'ongoing' },
                    ],
                    default: 'upcoming'
                  }
                },
              },
            },
            ...(search ? [searchMatch] : []),
            ...(effectiveFilter === 'arrivingSoon' ? [arrivingSoonMatch] : []),
            ...(effectiveFilter === 'todayCheckIn' ? [todayCheckInMatch] : []),
            ...(effectiveFilter === 'todayCheckOut' ? [todayCheckOutMatch] : []),
            ...(effectiveFilter === 'last7Days' ? [last7DaysMatch] : []),
            ...(effectiveFilter === 'last30Days' ? [last30DaysMatch] : []),
            ...(effectiveFilter === 'last12Months' ? [last12MonthsMatch] : []),
            ...(effectiveFilter === 'arrivingSoon' || effectiveFilter === 'todayCheckIn' || effectiveFilter === 'todayCheckOut'
              ? [{ $match: { tripStatus: { $ne: 'cancelled' } } }]
              : []),
            {
              $project: project,
            },
          ],
        },
      });
    }


    if (getReservationList?.propertyId) {
      pipeline.push({
        $match: {
          propertyId: new ObjectId(getReservationList?.propertyId),
        },
      });
    }

    pipeline.push(...getBookingStatusForAggragtion());

    if (tripStatus) {
      pipeline.push({
        $match: {
          tripStatus: tripStatus,
        },
      });
    }

    if (['ongoing', 'upcoming', 'cancelled', 'completed'].includes(effectiveFilter)) {
      pipeline.push({
        $match: {
          tripStatus: effectiveFilter,
        },
      });
    }

    // Handle manualDirectBooking filter - only include directofflinebookings
    if (effectiveFilter === 'manualDirectBooking') {
      pipeline.push({
        $match: {
          bookedVia: 'manual',
        },
      });
    }

    if (checkInFrom && checkInTo && dateFilterType === 'bookingDate') {
      pipeline.push({
        $match: {
          createdAt: {
            $gte: new Date(checkInFrom + 'T00:00:00.000Z'),
            $lte: new Date(checkInTo + 'T23:59:59.999Z'),
          },
        },
      });
    }

    pipeline.push({
      $facet: {
        data: [
          {
            $sort: {
              createdAt: -1,
            },
          },
          { $skip: (page - 1) * pageSize },
          { $limit: pageSize },
          {
            $project: project,
          },
        ],
        metaData: [
          {
            $count: 'total',
          },
        ],
      },
    });
    pipeline.push({
      $project: {
        data: 1,
        total: {
          $let: {
            vars: {
              totalObj: {
                $arrayElemAt: ['$metaData', 0],
              },
            },
            in: '$$totalObj.total',
          },
        },
      },
    });

    const data = await this.model.aggregate(pipeline).exec();

    const propertyIds = [...new Set(data?.[0]?.data.map((el) => String(el.propertyId)).filter(Boolean))];

    // Skip RPC call if no propertyIds to prevent InvalidMessageException
    let propertyDetailObj = {};
    if (propertyIds.length > 0) {
      const payload = planType ? { propertyIds, planType } : propertyIds;
      const contextDatas = this.propertyClient.send('salesListPropertyInfo', payload);
      const propertyDetail: any[] = await lastValueFrom(contextDatas);
      if (propertyDetail) {
        propertyDetailObj = propertyDetail?.reduce(
          (a, c) => ({
            ...a,
            [String(c._id)]: c,
          }),
          {},
        );
      }
    }

    return {
      data: (data[0]?.data || [])?.map((el) => ({
        ...el,
        propertyDetails: propertyDetailObj[el.propertyId],
        propertyId: undefined,
      })),
      totalCount: data[0]?.total || 0,
      totalPage: Math.ceil((data[0]?.total || 0) / pageSize),
      PageSize: pageSize,
    };
  }

  async getReservationSummary(
    user: UserDocument,
    getReservationSummaryDto: GetReservationSummaryDto,
  ) {
    // PERF: Cache date calculations
    const now = new Date();
    const currentUTCDate = new Date(now.toISOString());
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0));
    const todayEnd = new Date(new Date().setHours(23, 59, 59, 999));
    const in48Hours = new Date(currentUTCDate.getTime() + 48 * 60 * 60 * 1000);
    const last7DaysStart = new Date(new Date().setDate(new Date().getDate() - 6));
    const last30DaysStart = new Date(new Date().setDate(new Date().getDate() - 29));
    const last12MonthsStart = new Date(new Date().setMonth(new Date().getMonth() - 11, 1));
    const pendingReviewEnd = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
    const { source, planType } = getReservationSummaryDto || {};

    // PERF: Fetch user properties FIRST to enable early filtering
    let userPropertyList: any[] = [];
    let propertyObjectIds: ObjectId[] = [];

    if ((user?.userType as any)?.code !== 'admin') {
      userPropertyList = await lastValueFrom(
        this.propertyClient.send('getUserProperty', user._id),
      );

      if (planType) {
        const propertyIds = userPropertyList.map((el) => new ObjectId(el._id));
        const payload = { propertyIds, planType };
        const filteredProperties = await lastValueFrom(
          this.propertyClient.send('salesListPropertyInfo', payload),
        );
        userPropertyList = filteredProperties || [];
      }

      propertyObjectIds = userPropertyList.map((el) => new ObjectId(el._id));

      // Early exit if no properties
      if (propertyObjectIds.length === 0) {
        return {
          arrivingSoon: 0,
          pendingReview: 0,
          todayCheckIn: 0,
          todayCheckOut: 0,
          ongoing: 0,
          upcoming: 0,
          completed: 0,
          cancelled: 0,
          last7Days: 0,
          last30Days: 0,
          last12Months: 0,
          all: 0,
          bookingRequest: 0,
          manualDirectBooking: 0,
        };
      }
    } else if (planType) {
      try {
        const allProperties = await lastValueFrom(
          this.propertyClient.send('getPropertiesByPlanType', { planType: String(planType) }),
        );
        userPropertyList = Array.isArray(allProperties) ? allProperties : [];
        propertyObjectIds = userPropertyList.map((el) => new ObjectId(el._id));
      } catch (error) {
        this.logger.error('Error fetching properties by planType:', error);
        return {
          arrivingSoon: 0,
          pendingReview: 0,
          todayCheckIn: 0,
          todayCheckOut: 0,
          ongoing: 0,
          upcoming: 0,
          completed: 0,
          cancelled: 0,
          last7Days: 0,
          last30Days: 0,
          last12Months: 0,
          all: 0,
          bookingRequest: 0,
          manualDirectBooking: 0,
        };
      }

      if (userPropertyList.length === 0) {
        return {
          arrivingSoon: 0,
          pendingReview: 0,
          todayCheckIn: 0,
          todayCheckOut: 0,
          ongoing: 0,
          upcoming: 0,
          completed: 0,
          cancelled: 0,
          last7Days: 0,
          last30Days: 0,
          last12Months: 0,
          all: 0,
          bookingRequest: 0,
          manualDirectBooking: 0,
        };
      }
    }

    // If specific propertyId is provided, use it
    if (getReservationSummaryDto?.propertyId) {
      propertyObjectIds = [new ObjectId(getReservationSummaryDto.propertyId)];
    }

    const sourceMatch = source
      ? {
        bookedVia:
          source === 'homeyhuts' ? { $in: ['webplatform', 'chatbot', 'hhdirect'] } : source,
      }
      : null;

    const pipeline: PipelineStage[] = [
      {
        $match: {
          // PERF: Apply propertyId filter EARLY in initial match
          ...(propertyObjectIds.length > 0
            ? { propertyId: { $in: propertyObjectIds } }
            : { propertyId: { $ne: null } }),
          bookingStatus: {
            $nin: ['created', null, 'failed'],
          },
          ...(sourceMatch ? sourceMatch : {}),
        },
      },
      {
        $addFields: {
          isOtherOTA: false,
          ...(sourceMatch ? {} : {}),
        },
      },
      ...(source !== 'homeyhuts'
        ? [{
          $unionWith: {
            coll: 'bookingotherotadocuments',
            pipeline: [
              {
                $match: {
                  // PERF: Filter by propertyId inside $unionWith
                  ...(propertyObjectIds.length > 0
                    ? { propertyId: { $in: propertyObjectIds } }
                    : { propertyId: { $ne: null } }),
                  bookingStatus: {
                    $nin: ['created', null],
                  },
                },
              },
              {
                $addFields: {
                  isOtherOTA: true,
                  isManual: false,
                  bookedVia: '$source',
                },
              },
              ...(source === 'MMT/Goibibo'
                ? [{ $match: { bookedVia: { $in: ['makemytrip', 'Goibibo'] } } }]
                : sourceMatch ? [{ $match: sourceMatch }] : []),
            ],
          },
        }] : []),
      ...(!source
        ? [{
          $unionWith: {
            coll: 'directofflinebookings',
            pipeline: [
              {
                $match: {
                  // PERF: Filter by propertyId inside $unionWith
                  ...(propertyObjectIds.length > 0
                    ? { propertyId: { $in: propertyObjectIds } }
                    : {}),
                  status: true,
                  deleted: false,
                },
              },
              {
                $addFields: {
                  isOtherOTA: false,
                  isManual: true,
                  bookedVia: 'manual',
                  bookingStatus: {
                    $cond: {
                      if: { $eq: ['$bookingStatus', BookingStatus.CANCELLED] },
                      then: 'cancelled',
                      else: 'success'
                    }
                  },
                  tripStatus: {
                    $switch: {
                      branches: [
                        { case: { $eq: ['$bookingStatus', BookingStatus.CANCELLED] }, then: 'cancelled' },
                        { case: { $lt: ['$checkOutDate', now] }, then: 'completed' },
                        { case: { $and: [{ $lte: ['$checkInDate', now] }, { $gte: ['$checkOutDate', now] }] }, then: 'ongoing' },
                      ],
                      default: 'upcoming'
                    }
                  },
                },
              },
            ],
          },
        }] : []),
    ];
    // NOTE: Property filtering already applied in initial match and $unionWith pipelines

    pipeline.push(...getBookingStatusForAggragtion());

    pipeline.push({
      $facet: {
        todayCheckIn: [
          {
            $match: {
              bookingStatus: { $nin: ['cancelled', 'failed'] },
              checkInDate: {
                $gte: todayStart,
                $lt: todayEnd,
              },
            },
          },
          { $count: 'count' },
        ],
        arrivingSoon: [
          {
            $match: buildArrivingSoonMatchCondition(currentUTCDate, in48Hours),
          },
          { $count: 'count' },
        ],
        pendingReview: [
          {
            $match: {
              isOtherOTA: false,
              isManual: { $ne: true }, // Exclude manual direct bookings - they don't have guest reviews
              bookingStatus: 'success',
              $expr: {
                $and: [
                  { $gt: [now, { $toDate: '$checkOutDate' }] },
                  {
                    $lt: [
                      now,
                      { $add: [{ $toDate: '$checkOutDate' }, 1000 * 60 * 60 * 24 * 15] },
                    ],
                  },
                ],
              },
              $or: [{ ratingDetails: { $exists: false } }, { ratingDetails: { $size: 0 } }],
            },
          },
          { $count: 'count' },
        ],
        todayCheckOut: [
          {
            $match: {
              bookingStatus: { $nin: ['cancelled', 'failed'] },
              checkOutDate: {
                $gte: todayStart,
                $lt: todayEnd,
              },
            },
          },
          { $count: 'count' },
        ],
        ongoing: [
          {
            $match: {
              tripStatus: 'ongoing',
            },
          },
          { $count: 'count' },
        ],
        upcoming: [
          {
            $match: {
              tripStatus: 'upcoming',
            },
          },
          { $count: 'count' },
        ],
        completed: [
          {
            $match: {
              tripStatus: 'completed',
            },
          },
          { $count: 'count' },
        ],
        cancelled: [
          {
            $match: {
              tripStatus: 'cancelled',
            },
          },
          { $count: 'count' },
        ],
        last7Days: [
          {
            $match: {
              checkInDate: {
                $gte: last7DaysStart,
                $lt: todayEnd,
              },
            },
          },
          { $count: 'count' },
        ],
        last30Days: [
          {
            $match: {
              checkInDate: {
                $gte: last30DaysStart,
                $lt: todayEnd,
              },
            },
          },
          { $count: 'count' },
        ],
        last12Months: [
          {
            $match: {
              checkInDate: {
                $gte: last12MonthsStart,
                $lt: todayEnd,
              },
            },
          },
          { $count: 'count' },
        ],

        all: [
          {
            $match: {
              bookingStatus: { $in: ['success', 'cancelled', 'BDC-Removed'] },
            },
          },
          { $count: 'count' },
        ],
        bookingRequest: [
          {
            $lookup: {
              from: 'bookingdocuments',
              pipeline: [
                {
                  $match: {
                    $and: [
                      buildBookingRequestMatchCondition(),
                      ...(propertyObjectIds.length > 0 ? [{ propertyId: { $in: propertyObjectIds } }] : []),
                      ...(sourceMatch ? [sourceMatch] : []),
                    ],
                  },
                },
                { $count: 'count' },
              ],
              as: 'bookingRequestCount'
            }
          },
          {
            $addFields: {
              count: { $arrayElemAt: ['$bookingRequestCount.count', 0] }
            }
          },
          {
            $project: {
              count: 1
            }
          }
        ],
        manualDirectBooking: [
          {
            $match: {
              isManual: true,
            },
          },
          { $count: 'count' },
        ],
      },
    });

    pipeline.push({
      $project: {
        arrivingSoon: { $arrayElemAt: ['$arrivingSoon.count', 0] },
        pendingReview: { $arrayElemAt: ['$pendingReview.count', 0] },
        todayCheckIn: { $arrayElemAt: ['$todayCheckIn.count', 0] },
        todayCheckOut: { $arrayElemAt: ['$todayCheckOut.count', 0] },
        ongoing: { $arrayElemAt: ['$ongoing.count', 0] },
        upcoming: { $arrayElemAt: ['$upcoming.count', 0] },
        completed: { $arrayElemAt: ['$completed.count', 0] },
        cancelled: { $arrayElemAt: ['$cancelled.count', 0] },
        last7Days: { $arrayElemAt: ['$last7Days.count', 0] },
        last30Days: { $arrayElemAt: ['$last30Days.count', 0] },
        last12Months: { $arrayElemAt: ['$last12Months.count', 0] },
        all: { $arrayElemAt: ['$all.count', 0] },
        bookingRequest: { $arrayElemAt: ['$bookingRequest.count', 0] },
        manualDirectBooking: { $arrayElemAt: ['$manualDirectBooking.count', 0] },
      },
    });

    pipeline.push({
      $group: {
        _id: null,
        arrivingSoon: { $sum: '$arrivingSoon' },
        pendingReview: { $sum: '$pendingReview' },
        todayCheckIn: { $sum: '$todayCheckIn' },
        todayCheckOut: { $sum: '$todayCheckOut' },
        ongoing: { $sum: '$ongoing' },
        upcoming: { $sum: '$upcoming' },
        completed: { $sum: '$completed' },
        cancelled: { $sum: '$cancelled' },
        last7Days: { $sum: '$last7Days' },
        last30Days: { $sum: '$last30Days' },
        last12Months: { $sum: '$last12Months' },
        all: { $sum: '$all' },
        bookingRequest: { $sum: '$bookingRequest' },
        manualDirectBooking: { $sum: '$manualDirectBooking' },
      },
    });

    const summary = await this.model.aggregate(pipeline).exec();

    return summary[0];
  }

  async getRecentBookings(limit: number = 10): Promise<any> {
    const project = {
      bookedVia: 1,
      checkInDate: 1,
      checkOutDate: 1,
      bookingDate: 1,
      tripStatus: 1,
      bookingId: 1,
      formattedBookingId: 1,
      bookingStatus: 1,
    };

    const pipeline: PipelineStage[] = [
      {
        $match: {
          status: true,
          $and: [
            {
              bookingStatus: {
                $in: ['success', 'cancelled'],
              },
            },
            {
              paymentStatus: { $in: ['captured', 'authorized', 'refund'] },
            },
          ],
        },
      },
      {
        $addFields: {
          bookingDate: {
            $cond: {
              if: {
                $eq: ['$bookingStatus', 'success'],
              },
              then: '$bookingDate',
              else: '$cancellationDetail.cancellationDate',
            },
          },
        },
      },
      {
        $unionWith: {
          coll: 'bookingotherotadocuments',
          pipeline: [
            {
              $match: {
                status: true,
                $and: [
                  {
                    bookingStatus: {
                      $in: ['success', 'cancelled'],
                    },
                  },
                ],
              },
            },
            {
              $addFields: {
                formattedBookingId: '$sourceBookingId',
                bookedVia: '$source',
                bookingId: '$_id',
                bookingDate: {
                  $cond: {
                    if: {
                      $eq: ['$bookingStatus', 'success'],
                    },
                    then: '$createdAt',
                    else: '$updatedAt',
                  },
                },
              },
            },
            {
              $project: project,
            },
          ],
        },
      },

      {
        $sort: {
          bookingDate: -1,
        },
      },
      {
        $limit: limit,
      },
    ];
    pipeline.push(...getBookingStatusForAggragtion());
    pipeline.push(...getSalesStatusForAggregation(new Date(new Date().toISOString())));
    pipeline.push({
      $project: project,
    });

    return await this.model.aggregate(pipeline).exec();
  }

  async getBookingChartData(filter: 'last-7-days' | 'last-30-days' | 'last-12-months') {
    let matchCondition: any = {};
    let groupBy: any = {};
    let dateFormat: string = '';

    const currentDate = new Date();
    const startDate = new Date();

    switch (filter) {
      case 'last-7-days':
        startDate.setDate(currentDate.getDate() - 7 + 1);
        groupBy = { $dateToString: { format: '%d %b %Y', date: '$bookingDate' } };
        dateFormat = '%d %b %Y';
        break;
      case 'last-30-days':
        startDate.setDate(currentDate.getDate() - 30 + 1);
        groupBy = { $dateToString: { format: '%d %b %Y', date: '$bookingDate' } };
        dateFormat = '%d %b %Y';
        break;
      case 'last-12-months':
        startDate.setMonth(currentDate.getMonth() - 12 + 1);
        groupBy = { $dateToString: { format: '%b %Y', date: '$bookingDate' } };
        dateFormat = '%b %Y';
        break;
    }

    matchCondition = {
      bookingDate: { $gte: startDate, $lte: currentDate },
      bookingStatus: { $in: ['success', 'cancelled'] },
    };

    const pipeline: PipelineStage[] = [
      { $match: matchCondition },
      {
        $unionWith: {
          coll: 'bookingotherotadocuments',
          pipeline: [
            {
              $addFields: {
                bookingDate: '$createdAt',
                bookingAmount: '$priceDetails.totalAmount',
              },
            },
            {
              $match: matchCondition,
            },
          ],
        },
      },
      {
        $group: {
          _id: groupBy,
          noOfBookings: { $sum: 1 },
          amount: { $sum: '$bookingAmount' },
        },
      },
      {
        $addFields: {
          sortX: {
            $dateFromString: {
              dateString: '$_id',
            },
          },
        },
      },
      {
        $sort: {
          sortX: 1,
        },
      },
      {
        $project: {
          x: '$_id',
          noOfBookings: 1,
          amount: {
            $toInt: '$amount',
          },
          _id: 0,
        },
      },
    ];
    const result = await this.model.aggregate(pipeline).exec();

    const dateRange = [];
    const startDateCopy = new Date(startDate);
    while (startDateCopy <= currentDate) {
      if (filter === 'last-12-months') {
        dateRange.push(new Date(startDateCopy.setDate(1)));
        startDateCopy.setMonth(startDateCopy.getMonth() + 1);
      } else {
        dateRange.push(new Date(startDateCopy));
        startDateCopy.setDate(startDateCopy.getDate() + 1);
      }
    }

    const formattedResult = dateRange.map((date) => {
      const found = result.find((item) => {
        if (filter === 'last-12-months') {
          return dayjs(item.x).format('MM YYYY') === dayjs(date).format('MM YYYY');
        } else {
          return dayjs(item.x).format('DD MM YYYY') === dayjs(date).format('DD MM YYYY');
        }
      });

      const formattedDate =
        filter === 'last-12-months' ? dayjs(date).format('MMM YY') : dayjs(date).format('DD MMM');

      return found
        ? { ...found, x: formattedDate }
        : {
          noOfBookings: 0,
          amount: 0,
          x: formattedDate,
        };
    });

    const { totalCount, totalAmount } = formattedResult?.reduce(
      (a, c) => ({
        totalAmount: a.totalAmount + c.amount,
        totalCount: a.totalCount + c.noOfBookings,
      }),
      { totalAmount: 0, totalCount: 0 },
    );

    const sourcePipeline: PipelineStage[] = [
      { $match: matchCondition },
      {
        $unionWith: {
          coll: 'bookingotherotadocuments',
          pipeline: [
            {
              $addFields: {
                bookingDate: '$createdAt',
                bookingAmount: '$priceDetails.totalAmount',
                bookedVia: '$source',
              },
            },
            {
              $match: matchCondition,
            },
          ],
        },
      },
      {
        $group: {
          _id: '$bookedVia',
          noOfBookings: { $sum: 1 },
          amount: { $sum: '$bookingAmount' },
        },
      },
      {
        $project: {
          source: '$_id',
          noOfBookings: 1,
          amount: {
            $toInt: '$amount',
          },
          _id: 0,
        },
      },
    ];
    const sourceData = await this.model.aggregate(sourcePipeline).exec();

    return { dateWiseList: formattedResult, totalCount, totalAmount, sourceData };
  }

  async getHostDashboardData(
    fromDate: string,
    toDate: string,
    propertyIds?: Types.ObjectId[],
    dateFilter: 'checkInDate' | 'bookingDate' = 'checkInDate',
    blockDates: any[] = [],
  ) {
    const startDate = new Date(fromDate);
    startDate.setUTCHours(0, 0, 0, 0);
    const endDate = new Date(toDate);
    endDate.setUTCHours(23, 59, 59, 999)


    // Build property filter
    const propertyMatch: any = {};
    if (propertyIds && propertyIds.length > 0) {
      propertyMatch.propertyId = { $in: propertyIds };
    }




    // Calculate total days in range (inclusive - both start and end dates)
    const totalDays = Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

    // Build date filter expression based on dateFilter parameter
    const getDateFilterExpr = (dateField: string) => {
      if (dateField === 'bookingDate') {
        // Filter by bookingDate within range
        return {
          $and: [
            { $gte: [{ $toDate: `$bookingDate` }, startDate] },
            { $lte: [{ $toDate: `$bookingDate` }, endDate] },
          ],
        };
      }
      // Default: filter by checkInDate only (check-in must fall within range)
      return {
        $and: [
          { $gte: [{ $toDate: '$checkInDate' }, startDate] },
          { $lte: [{ $toDate: '$checkInDate' }, endDate] },
        ],
      };
    };

    // Get all bookings that overlap with the date range
    // Use dateFilter parameter to determine if we filter by bookingDate or checkInDate
    // Regular bookings (Homeyhuts)
    const regularBookingsMatch = {
      ...propertyMatch,
      bookingStatus: 'success',
      $expr: getDateFilterExpr(dateFilter), // Use dateFilter parameter
    };

    // OTA Bookings - use createdAt instead of bookingDate
    const otaBookingsMatch = {
      ...propertyMatch,
      bookingStatus: 'success',
      $expr: dateFilter === 'bookingDate'
        ? {
          $and: [
            { $gte: [{ $toDate: '$createdAt' }, startDate] },
            { $lte: [{ $toDate: '$createdAt' }, endDate] },
          ],
        }
        : getDateFilterExpr(dateFilter), // Use check-in date logic for checkInDate filter
    };


    // Direct offline bookings - use createdAt instead of bookingDate
    const directBookingsMatch = {
      ...propertyMatch,
      status: true,
      deleted: { $ne: true },
      bookingStatus: 'success', // Only include successful bookings, exclude cancelled
      $expr: dateFilter === 'bookingDate'
        ? {
          $and: [
            { $gte: [{ $toDate: '$createdAt' }, startDate] },
            { $lte: [{ $toDate: '$createdAt' }, endDate] },
          ],
        }
        : getDateFilterExpr(dateFilter), // Use check-in date logic for checkInDate filter
    };

    // Track booked dates and blocked dates separately (globally for all properties)
    const bookedDatesSet = new Set<string>();
    const blockedDatesSet = new Set<string>();


    // NEW: Track booked and blocked dates per property for individual occupancy calculation
    const propertyBookedDates = new Map<string, Set<string>>();
    const propertyBlockedDates = new Map<string, Set<string>>();
    // NEW: Track separate total nights count per platform (sum of all nights across all bookings)
    const platformTotalNights: Record<string, number> = {};
    // Track unique nights per platform using Sets
    const platformNights: Record<string, Set<string>> = {};

    // Process regular bookings
    const regularBookings = await this.model.find(regularBookingsMatch).lean();
    console.log('=== Regular Bookings ===');
    console.log('regularBookings:', regularBookings.length);
    regularBookings.forEach((booking: any) => {
      const checkIn = new Date(booking.checkInDate);
      const checkOut = new Date(booking.checkOutDate);
      const current = new Date(checkIn);
      const propId = booking.propertyId.toString();

      // Initialize property tracking if not exists
      if (!propertyBookedDates.has(propId)) {
        propertyBookedDates.set(propId, new Set<string>());
      }

      while (current < checkOut && current < endDate) {
        if (current >= startDate) {
          const dateStr = dayjs(current).format('YYYY-MM-DD');
          bookedDatesSet.add(dateStr);
          propertyBookedDates.get(propId)!.add(dateStr);
          // NEW: Add to platform total nights
          platformTotalNights['Homeyhuts'] = (platformTotalNights['Homeyhuts'] || 0) + 1;
        }
        current.setDate(current.getDate() + 1);
      }
    });

    // Process OTA bookings
    const otaBookings = await this.model.db.collection('bookingotherotadocuments').find(otaBookingsMatch).toArray();
    console.log('=== OTA Bookings ===');

    otaBookings.forEach((booking: any) => {
      const checkIn = new Date(booking.checkInDate);
      const checkOut = new Date(booking.checkOutDate);
      const current = new Date(checkIn);
      const propId = booking.propertyId.toString();

      // Initialize property tracking if not exists
      if (!propertyBookedDates.has(propId)) {
        propertyBookedDates.set(propId, new Set<string>());
      }

      while (current < checkOut && current < endDate) {
        if (current >= startDate) {
          const dateStr = dayjs(current).format('YYYY-MM-DD');
          bookedDatesSet.add(dateStr);
          propertyBookedDates.get(propId)!.add(dateStr);
        }
        current.setDate(current.getDate() + 1);
      }
    });

    // Process direct offline bookings
    const directBookings = await this.model.db.collection('directofflinebookings').find(directBookingsMatch).toArray();

    directBookings.forEach((booking: any) => {
      const checkIn = new Date(booking.checkInDate);
      const checkOut = new Date(booking.checkOutDate);
      const current = new Date(checkIn);
      const propId = booking.propertyId.toString();

      // Initialize property tracking if not exists
      if (!propertyBookedDates.has(propId)) {
        propertyBookedDates.set(propId, new Set<string>());
      }

      while (current < checkOut && current < endDate) {
        if (current >= startDate) {
          const dateStr = dayjs(current).format('YYYY-MM-DD');
          bookedDatesSet.add(dateStr);
          propertyBookedDates.get(propId)!.add(dateStr);
        }
        current.setDate(current.getDate() + 1);
      }
    });

    // Process manually blocked dates (from TCP call)
    blockDates.forEach((block: any) => {
      const blockStart = new Date(block.startDate);
      blockStart.setUTCHours(0, 0, 0, 0);
      const blockEnd = new Date(block.endDate);
      blockEnd.setUTCHours(0, 0, 0, 0);
      const current = new Date(blockStart);
      const propId = block.propertyId?.toString();

      // Initialize property tracking if not exists
      if (propId && !propertyBlockedDates.has(propId)) {
        propertyBlockedDates.set(propId, new Set<string>());
      }


      // Block dates: include both start and end dates in the range
      while (current < blockEnd && current <= endDate) {
        if (current >= startDate) {
          const dateStr = dayjs(current).format('YYYY-MM-DD');
          // Only count as blocked if not already booked
          // Check global booking first for global stats
          if (!bookedDatesSet.has(dateStr)) {
            blockedDatesSet.add(dateStr);
          }

          // Check per property for accurate block night calculation used in breakdown
          if (propId) {
            const propertyBookedSet = propertyBookedDates.get(propId) || new Set<string>();
            if (!propertyBookedSet.has(dateStr)) {
              propertyBlockedDates.get(propId)!.add(dateStr);
              // Add to platform total nights for Calendar Block
              platformTotalNights['Calendar Block'] = (platformTotalNights['Calendar Block'] || 0) + 1;
              // Also add to platformNights Set for unique counting in breakdown
              if (!platformNights['Calendar Block']) {
                platformNights['Calendar Block'] = new Set<string>();
              }
              platformNights['Calendar Block'].add(dateStr);
            }
          }
        }
        current.setDate(current.getDate() + 1);
      }
    });

    // Calculate global metrics (for backward compatibility)
    const globalBookedNights = bookedDatesSet.size;
    const globalBlockedNights = blockedDatesSet.size;
    const globalOccupiedNights = globalBookedNights + globalBlockedNights;

    // NEW: Calculate metrics per property, then average them
    let occupancyRate = 0;
    let bookedNights = globalBookedNights;
    let blockedNightsOnly = globalBlockedNights;
    let occupiedNights = globalOccupiedNights;

    if (propertyIds && propertyIds.length > 0) {
      const propertyOccupancies: number[] = [];
      const propertyBookedNightsCounts: number[] = [];
      const propertyBlockedNightsCounts: number[] = [];
      const propertyOccupiedNightsCounts: number[] = [];

      for (const propId of propertyIds) {
        const propIdStr = propId.toString();
        const propBookedDates = propertyBookedDates.get(propIdStr) || new Set<string>();
        const propBlockedDates = propertyBlockedDates.get(propIdStr) || new Set<string>();

        const propBookedNights = propBookedDates.size;
        const propBlockedNights = propBlockedDates.size;
        const propOccupiedNights = propBookedNights + propBlockedNights;
        const propOccupancyRate = totalDays > 0 ? (propOccupiedNights / totalDays) * 100 : 0;

        propertyOccupancies.push(propOccupancyRate);
        propertyBookedNightsCounts.push(propBookedNights);
        propertyBlockedNightsCounts.push(propBlockedNights);
        propertyOccupiedNightsCounts.push(propOccupiedNights);

        console.log(`Property ${propIdStr}:`, {
          bookedNights: propBookedNights,
          blockedNights: propBlockedNights,
          occupiedNights: propOccupiedNights,
          totalDays,
          occupancyRate: propOccupancyRate.toFixed(2) + '%'
        });
      }

      // Calculate averages - occupied nights first, then derive occupancy rate from it
      if (propertyOccupancies.length > 0) {
        const count = propertyOccupancies.length;

        // Average booked and blocked nights (with 2 decimal places to match occupied nights)
        bookedNights = parseFloat((propertyBookedNightsCounts.reduce((sum, n) => sum + n, 0) / count).toFixed(2));
        blockedNightsOnly = parseFloat((propertyBlockedNightsCounts.reduce((sum, n) => sum + n, 0) / count).toFixed(2));

        // Calculate occupied nights as the sum of booked + blocked (with 2 decimal places)
        const rawOccupiedNights = propertyOccupiedNightsCounts.reduce((sum, n) => sum + n, 0) / count;
        occupiedNights = parseFloat(rawOccupiedNights.toFixed(2));

        // Calculate occupancy rate from occupied nights (with 2 decimal places)
        // Formula: occupancyRate = (occupiedNights / totalDays) * 100
        occupancyRate = totalDays > 0 ? parseFloat(((occupiedNights / totalDays) * 100).toFixed(2)) : 0;
      }
    } else {
      // No specific properties selected (All Properties) - calculate per-property and average
      console.log('=== Per-Property Metrics Calculation (All Properties) ===');

      // Get all unique property IDs from booked and blocked data
      const allPropertyIdsSet = new Set<string>();
      propertyBookedDates.forEach((_, propId) => allPropertyIdsSet.add(propId));
      propertyBlockedDates.forEach((_, propId) => allPropertyIdsSet.add(propId));

      const allPropertyIdsList = Array.from(allPropertyIdsSet);

      if (allPropertyIdsList.length > 0) {
        const propertyBookedNightsCounts: number[] = [];
        const propertyBlockedNightsCounts: number[] = [];

        for (const propIdStr of allPropertyIdsList) {
          const propBookedDates = propertyBookedDates.get(propIdStr) || new Set<string>();
          const propBlockedDates = propertyBlockedDates.get(propIdStr) || new Set<string>();

          const propBookedNights = propBookedDates.size;
          const propBlockedNights = propBlockedDates.size;
          const propOccupiedNights = propBookedNights + propBlockedNights;
          const propOccupancyRate = totalDays > 0 ? (propOccupiedNights / totalDays) * 100 : 0;

          propertyBookedNightsCounts.push(propBookedNights);
          propertyBlockedNightsCounts.push(propBlockedNights);

          console.log(`Property ${propIdStr}:`, {
            bookedNights: propBookedNights,
            blockedNights: propBlockedNights,
            occupiedNights: propOccupiedNights,
            totalDays,
            occupancyRate: propOccupancyRate.toFixed(2) + '%'
          });
        }

        const count = allPropertyIdsList.length;

        // Average booked and blocked nights (with 2 decimal places)
        bookedNights = parseFloat((propertyBookedNightsCounts.reduce((sum, n) => sum + n, 0) / count).toFixed(2));
        blockedNightsOnly = parseFloat((propertyBlockedNightsCounts.reduce((sum, n) => sum + n, 0) / count).toFixed(2));

        // Calculate occupied nights (with 2 decimal places)
        const rawOccupiedNights = (propertyBookedNightsCounts.reduce((sum, n) => sum + n, 0) + propertyBlockedNightsCounts.reduce((sum, n) => sum + n, 0)) / count;
        occupiedNights = parseFloat(rawOccupiedNights.toFixed(2));

        // Calculate occupancy rate from occupied nights (with 2 decimal places)
        occupancyRate = totalDays > 0 ? parseFloat(((occupiedNights / totalDays) * 100).toFixed(2)) : 0;

      } else {
        // No properties found at all, use global calculation as fallback (with 2 decimal places)
        occupancyRate = totalDays > 0 ? parseFloat(((occupiedNights / totalDays) * 100).toFixed(2)) : 0;
      }
    }

    // Get cancellations count
    const cancellationsMatch = {
      ...propertyMatch,
      bookingStatus: 'cancelled',
      $expr: dateFilter === 'bookingDate'
        ? {
          $and: [
            { $gte: [{ $toDate: '$bookingDate' }, startDate] },
            { $lte: [{ $toDate: '$bookingDate' }, endDate] },
          ],
        }
        : {
          $or: [
            {
              $and: [
                { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                { $lte: [{ $toDate: '$checkInDate' }, endDate] },
              ],
            },
          ],
        },
    };

    const cancellationsCount = await this.model.countDocuments(cancellationsMatch);
    const otaCancellationsCount = await this.model.db.collection('bookingotherotadocuments').countDocuments({
      ...propertyMatch,
      bookingStatus: 'cancelled',
      $expr: dateFilter === 'bookingDate'
        ? {
          $and: [
            { $gte: [{ $toDate: '$createdAt' }, startDate] },
            { $lte: [{ $toDate: '$createdAt' }, endDate] },
          ],
        }
        : {
          $or: [
            {
              $and: [
                { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                { $lte: [{ $toDate: '$checkInDate' }, endDate] },
              ],
            },
          ],
        },
    });
    // direct offline bookings

    const directOfflineBookingsCount = await this.model.db.collection('directofflinebookings').countDocuments({
      ...propertyMatch,
      bookingStatus: 'cancelled',
      $expr: dateFilter === 'bookingDate'
        ? {
          $and: [
            { $gte: [{ $toDate: '$createdAt' }, startDate] },
            { $lte: [{ $toDate: '$createdAt' }, endDate] },
          ],
        }
        : {
          $or: [
            {
              $and: [
                { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                { $lte: [{ $toDate: '$checkInDate' }, endDate] },
              ],
            },
          ],
        },
    });

    ;

    const totalCancellations = cancellationsCount + otaCancellationsCount + directOfflineBookingsCount;

    // Track booking counts per platform (for bookingDate filter)
    const platformBookingCounts: Record<string, number> = {};

    // Process regular bookings (Homeyhuts)
    regularBookings.forEach((booking: any) => {
      const checkIn = new Date(booking.checkInDate);
      const checkOut = new Date(booking.checkOutDate);
      const current = new Date(checkIn);

      if (!platformNights['Homeyhuts']) {
        platformNights['Homeyhuts'] = new Set<string>();
        platformBookingCounts['Homeyhuts'] = 0;
      }

      // Count this booking
      platformBookingCounts['Homeyhuts'] = (platformBookingCounts['Homeyhuts'] || 0) + 1;

      while (current < checkOut && current < endDate) {
        if (current >= startDate) {
          platformNights['Homeyhuts'].add(dayjs(current).format('YYYY-MM-DD'));
        }
        current.setDate(current.getDate() + 1);
      }
    });

    // Process OTA bookings
    otaBookings.forEach((booking: any) => {
      const checkIn = new Date(booking.checkInDate);
      const checkOut = new Date(booking.checkOutDate);
      const current = new Date(checkIn);

      // Determine source name
      let sourceName = 'Unknown';
      if (booking.source) {
        const srcLower = booking.source.toLowerCase();
        if (srcLower === 'airbnb') sourceName = 'Airbnb';
        else if (srcLower === 'agoda') sourceName = 'Agoda';
        else if (srcLower.includes('booking')) sourceName = 'Booking.com';
        else if (srcLower === 'makemytrip') sourceName = 'MakeMyTrip';
        else if (srcLower === 'goibibo') sourceName = 'Goibibo';
        else sourceName = booking.source.charAt(0).toUpperCase() + booking.source.slice(1).toLowerCase();
      } else {
        sourceName = 'Booking.com'; // default
      }

      if (!platformNights[sourceName]) {
        platformNights[sourceName] = new Set<string>();
        platformBookingCounts[sourceName] = 0;
      }

      // Count this booking
      platformBookingCounts[sourceName] = (platformBookingCounts[sourceName] || 0) + 1;

      while (current < checkOut && current < endDate) {
        if (current >= startDate) {
          platformNights[sourceName].add(dayjs(current).format('YYYY-MM-DD'));
          platformTotalNights[sourceName] = (platformTotalNights[sourceName] || 0) + 1;
        }
        current.setDate(current.getDate() + 1);
      }
    });

    // Process direct offline bookings (combine with Homeyhuts)
    directBookings.forEach((booking: any) => {
      const checkIn = new Date(booking.checkInDate);
      const checkOut = new Date(booking.checkOutDate);
      const current = new Date(checkIn);

      if (!platformNights['Homeyhuts']) {
        platformNights['Homeyhuts'] = new Set<string>();
        platformBookingCounts['Homeyhuts'] = 0;
      }

      // Count this booking
      platformBookingCounts['Homeyhuts'] = (platformBookingCounts['Homeyhuts'] || 0) + 1;

      while (current < checkOut && current < endDate) {
        if (current >= startDate) {
          platformNights['Homeyhuts'].add(dayjs(current).format('YYYY-MM-DD'));
          // NEW: Add to platform total nights
          platformTotalNights['Homeyhuts'] = (platformTotalNights['Homeyhuts'] || 0) + 1;
        }
        current.setDate(current.getDate() + 1);
      }
    });

    // Calculate revenue per platform using the original aggregation
    const bookingsBreakdownRevenueOnlyPipeline: PipelineStage[] = [
      {
        $match: {
          ...propertyMatch,
          bookingStatus: 'success',
          $expr: dateFilter === 'bookingDate'
            ? {
              $and: [
                { $gte: [{ $toDate: '$bookingDate' }, startDate] },
                { $lte: [{ $toDate: '$bookingDate' }, endDate] },
              ],
            }
            : {
              // Only consider check-in date (consistent with booking count logic)
              $and: [
                { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                { $lte: [{ $toDate: '$checkInDate' }, endDate] },
              ],
            },
        },
      },
      {
        $addFields: {
          source: 'Homeyhuts',
          revenue: { $toDouble: '$bookingAmount' },
        },
      },
      {
        $project: {
          source: 1,
          revenue: 1,
        },
      },
      {
        $unionWith: {
          coll: 'bookingotherotadocuments',
          pipeline: [
            {
              $match: {
                ...propertyMatch,
                bookingStatus: 'success',
                $expr: dateFilter === 'bookingDate'
                  ? {
                    $and: [
                      { $gte: [{ $toDate: '$createdAt' }, startDate] },
                      { $lte: [{ $toDate: '$createdAt' }, endDate] },
                    ],
                  }
                  : {
                    // Only consider check-in date (consistent with booking count logic)
                    $and: [
                      { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                      { $lte: [{ $toDate: '$checkInDate' }, endDate] },
                    ],
                  },
              },
            },
            {
              $addFields: {
                source: {
                  $switch: {
                    branches: [
                      { case: { $eq: ['$source', 'airbnb'] }, then: 'Airbnb' },
                      { case: { $eq: ['$source', 'agoda'] }, then: 'Agoda' },
                      { case: { $eq: ['$source', 'bookingcom'] }, then: 'Booking.com' },
                      { case: { $eq: ['$source', 'Bookingcom'] }, then: 'Booking.com' },
                      { case: { $eq: ['$source', 'booking.com'] }, then: 'Booking.com' },
                      { case: { $eq: ['$source', 'Booking.com'] }, then: 'Booking.com' },
                      { case: { $eq: ['$source', 'makemytrip'] }, then: 'MakeMyTrip' },
                      { case: { $eq: ['$source', 'goibibo'] }, then: 'Goibibo' },
                      { case: { $eq: ['$source', null] }, then: 'Booking.com' },
                      { case: { $eq: [{ $type: '$source' }, 'missing'] }, then: 'Booking.com' },
                    ],
                    default: {
                      $cond: {
                        if: {
                          $or: [
                            { $eq: ['$source', null] },
                            { $eq: ['$source', ''] },
                            { $regexMatch: { input: { $toLower: { $ifNull: ['$source', ''] } }, regex: 'booking' } }
                          ]
                        },
                        then: 'Booking.com',
                        else: {
                          $concat: [
                            { $toUpper: { $substr: [{ $ifNull: ['$source', 'booking.com'] }, 0, 1] } },
                            { $toLower: { $substr: [{ $ifNull: ['$source', 'booking.com'] }, 1, { $strLenCP: { $ifNull: ['$source', 'booking.com'] } }] } },
                          ],
                        },
                      },
                    },
                  },
                },
                revenue: { $toDouble: '$priceDetails.totalAmount' },
              },
            },
            {
              $project: {
                source: 1,
                revenue: 1,
              },
            },
          ],
        },
      },
      {
        $unionWith: {
          coll: 'directofflinebookings',
          pipeline: [
            {
              $match: {
                ...propertyMatch,
                status: true,
                deleted: { $ne: true },
                bookingStatus: 'success', // Only include successful bookings, exclude cancelled
                $expr: dateFilter === 'bookingDate'
                  ? {
                    $and: [
                      { $gte: [{ $toDate: '$createdAt' }, startDate] },
                      { $lte: [{ $toDate: '$createdAt' }, endDate] },
                    ],
                  }
                  : {
                    // Only consider check-in date (consistent with booking count logic)
                    $and: [
                      { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                      { $lte: [{ $toDate: '$checkInDate' }, endDate] },
                    ],
                  },
              },
            },
            {
              $addFields: {
                source: 'Homeyhuts',
                revenue: { $toDouble: '$totalAmount' },
              },
            },
            {
              $project: {
                source: 1,
                revenue: 1,
              },
            },
          ],
        },
      },
      {
        $group: {
          _id: '$source',
          revenue: { $sum: '$revenue' },
        },
      },
      {
        $project: {
          platform: '$_id',
          revenue: { $round: ['$revenue', 2] },
          _id: 0,
        },
      },
    ];

    const platformRevenue = await this.model.aggregate(bookingsBreakdownRevenueOnlyPipeline).exec();
    const revenueMap = platformRevenue.reduce((acc, item) => {
      acc[item.platform] = item.revenue;
      return acc;
    }, {} as Record<string, number>);


    // Revenue map will be used later when building breakdown from daily data
    const totalRevenue = platformRevenue.reduce((sum, item) => sum + item.revenue, 0);

    // Get daily bookings chart data
    const dailyBookingsPipeline: PipelineStage[] = [
      {
        $match: {
          ...propertyMatch,
          bookingStatus: 'success',
          $expr: dateFilter === 'bookingDate'
            ? {
              $and: [
                { $gte: [{ $toDate: '$bookingDate' }, startDate] },
                { $lte: [{ $toDate: '$bookingDate' }, endDate] },
              ],
            }
            : {
              // Check-in date must fall within range
              $and: [
                { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                { $lte: [{ $toDate: '$checkInDate' }, endDate] },
              ],
            },
        },
      },
      {
        $addFields: {
          source: 'Homeyhuts',
        },
      },
      {
        $project: {
          checkInDate: 1,
          checkOutDate: 1,
          bookingDate: 1,
          createdAt: 1,
          source: 1,
        },
      },
      {
        $unionWith: {
          coll: 'bookingotherotadocuments',
          pipeline: [
            {
              $match: {
                ...propertyMatch,
                bookingStatus: 'success',
                $expr: dateFilter === 'bookingDate'
                  ? {
                    $and: [
                      { $gte: [{ $toDate: '$createdAt' }, startDate] },
                      { $lte: [{ $toDate: '$createdAt' }, endDate] },
                    ],
                  }
                  : {
                    // Check-in date must fall within range
                    $and: [
                      { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                      { $lte: [{ $toDate: '$checkInDate' }, endDate] },
                    ],
                  },
              },
            },
            {
              $addFields: {
                source: {
                  $switch: {
                    branches: [
                      { case: { $eq: ['$source', 'airbnb'] }, then: 'Airbnb' },
                      { case: { $eq: ['$source', 'agoda'] }, then: 'Agoda' },
                      { case: { $eq: ['$source', 'bookingcom'] }, then: 'Booking.com' },
                      { case: { $eq: ['$source', 'Bookingcom'] }, then: 'Booking.com' },
                      { case: { $eq: ['$source', 'booking.com'] }, then: 'Booking.com' },
                      { case: { $eq: ['$source', 'Booking.com'] }, then: 'Booking.com' },
                      { case: { $eq: ['$source', 'makemytrip'] }, then: 'MakeMyTrip' },
                      { case: { $eq: ['$source', 'goibibo'] }, then: 'Goibibo' },
                      { case: { $eq: ['$source', null] }, then: 'Booking.com' },
                      { case: { $eq: [{ $type: '$source' }, 'missing'] }, then: 'Booking.com' },
                    ],
                    default: {
                      $cond: {
                        if: {
                          $or: [
                            { $eq: ['$source', null] },
                            { $eq: ['$source', ''] },
                            { $regexMatch: { input: { $toLower: { $ifNull: ['$source', ''] } }, regex: 'booking' } }
                          ]
                        },
                        then: 'Booking.com',
                        else: {
                          $concat: [
                            { $toUpper: { $substr: [{ $ifNull: ['$source', 'booking.com'] }, 0, 1] } },
                            { $toLower: { $substr: [{ $ifNull: ['$source', 'booking.com'] }, 1, { $strLenCP: { $ifNull: ['$source', 'booking.com'] } }] } },
                          ],
                        },
                      },
                    },
                  },
                },
              },
            },
            {
              $project: {
                checkInDate: 1,
                checkOutDate: 1,
                createdAt: 1,
                source: 1,
              },
            },
          ],
        },
      },
      {
        $unionWith: {
          coll: 'directofflinebookings',
          pipeline: [
            {
              $match: {
                ...propertyMatch,
                status: true,
                deleted: { $ne: true },
                bookingStatus: 'success', // Only include successful bookings, exclude cancelled
                $expr: dateFilter === 'bookingDate'
                  ? {
                    $and: [
                      { $gte: [{ $toDate: '$createdAt' }, startDate] },
                      { $lte: [{ $toDate: '$createdAt' }, endDate] },
                    ],
                  }
                  : {
                    // Check-in date must fall within range
                    $and: [
                      { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                      { $lte: [{ $toDate: '$checkInDate' }, endDate] },
                    ],
                  },
              },
            },
            {
              $addFields: {
                source: 'Homeyhuts',
              },
            },
            {
              $project: {
                checkInDate: 1,
                checkOutDate: 1,
                createdAt: 1,
                source: 1,
              },
            },
          ],
        },
      },
    ];

    const allBookingsForDaily = await this.model.aggregate(dailyBookingsPipeline).exec();

    // Pre-calculate block starts for daily bookings (to count unique blocks instead of daily blocked nights)
    const blockStartsCount: Record<string, number> = {};
    if (blockDates && blockDates.length > 0) {
      blockDates.forEach((block: any) => {
        const blockStart = new Date(block.startDate);
        const dateStr = dayjs(blockStart).format('YYYY-MM-DD');

        // Only count if this specific property is not booked on this date
        let isBooked = false;
        const propId = block.propertyId?.toString();
        if (propId && propertyBookedDates.has(propId)) {
          isBooked = propertyBookedDates.get(propId)!.has(dateStr);
        }

        if (!isBooked) {
          blockStartsCount[dateStr] = (blockStartsCount[dateStr] || 0) + 1;
        }
      });
    }

    // Generate date range
    const dateRange: string[] = [];
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      dateRange.push(dayjs(currentDate).format('YYYY-MM-DD'));
      currentDate.setDate(currentDate.getDate() + 1);
    }

    // Count bookings per day
    const dailyBookings = dateRange.map((date) => {
      const dateObj = new Date(date);
      dateObj.setUTCHours(0, 0, 0, 0);
      const nextDate = new Date(dateObj);
      nextDate.setDate(nextDate.getDate() + 1);

      let count = 0;
      const platformCounts: Record<string, number> = {};

      allBookingsForDaily.forEach((booking: any) => {
        const source = booking.source || 'Homeyhuts';

        // Check if booking should be counted for this day based on dateFilter
        let shouldCount = false;

        if (dateFilter === 'bookingDate') {
          // For bookingDate filter: count if booking was created on this day (date-only comparison)
          const bookingDateStr = dayjs(booking.bookingDate || booking.createdAt).format('YYYY-MM-DD');
          const currentDateStr = dayjs(dateObj).format('YYYY-MM-DD');
          shouldCount = bookingDateStr === currentDateStr;
        } else {
          // For checkInDate filter: count if booking checks in on this day (date-only comparison)
          const checkInDateStr = dayjs(booking.checkInDate).format('YYYY-MM-DD');
          const currentDateStr = dayjs(dateObj).format('YYYY-MM-DD');
          shouldCount = checkInDateStr === currentDateStr;
        }

        if (shouldCount) {
          count++;
          platformCounts[source] = (platformCounts[source] || 0) + 1;
        }
      });

      // Check if this date is blocked (and not already booked)
      // Check if this date is blocked (start of a block)
      const dateStr = dayjs(date).format('YYYY-MM-DD');
      if (blockStartsCount[dateStr]) {
        const blocks = blockStartsCount[dateStr];
        count += blocks;
        platformCounts['Calendar Block'] = (platformCounts['Calendar Block'] || 0) + blocks;
      }

      return {
        date: dayjs(date).format('DD MMM'),
        bookings: count,
        platforms: platformCounts,
      };
    });

    // Calculate totalBookings as the sum of all daily booking counts
    const totalBookings = dailyBookings.reduce((sum, day) => sum + day.bookings, 0);
    console.log('=== Total Bookings from Daily ===');
    console.log('totalBookings (sum of daily):', totalBookings);

    // Recalculate bookingsBreakdown from dailyBookings to match daily totals
    const platformCountsFromDaily: Record<string, number> = {};
    dailyBookings.forEach(day => {
      Object.entries(day.platforms).forEach(([platform, count]) => {
        platformCountsFromDaily[platform] = (platformCountsFromDaily[platform] || 0) + count;
      });
    });

    // Rebuild breakdown with counts from daily data and revenue from pipeline
    // Use platformTotalNights for total nights count (not unique dates)
    const bookingsBreakdownFromDaily = Object.keys(platformCountsFromDaily).map(platform => ({
      platform,
      bookings: platformCountsFromDaily[platform],
      nights: platformTotalNights[platform] || 0,
      revenue: revenueMap[platform] || 0,
    }));

    // Add any platforms that have revenue (or nights) but no daily counts
    const allPlatforms = new Set([...Object.keys(revenueMap), ...Object.keys(platformTotalNights)]);
    allPlatforms.forEach(platform => {
      if (!platformCountsFromDaily[platform]) {
        bookingsBreakdownFromDaily.push({
          platform,
          bookings: 0,
          nights: platformTotalNights[platform] || 0,
          revenue: revenueMap[platform] || 0,
        });
      }
    });

    // Recalculate percentages based on total volume of nights across all platforms
    const totalVolumeNights = bookingsBreakdownFromDaily.reduce((sum, item) => sum + (item.nights || 0), 0);
    const denominator = totalVolumeNights > 0 ? totalVolumeNights : 1;

    const bookingsBreakdownWithPercentage = bookingsBreakdownFromDaily.map((item) => ({
      ...item,
      percentage: parseFloat(((item.nights / denominator) * 100).toFixed(2)),
    }));

    console.log('=== Breakdown from Daily Data ===');
    console.log('Platform counts from daily:', platformCountsFromDaily);
    console.log('Final breakdown:', JSON.stringify(bookingsBreakdownWithPercentage, null, 2));

    return {
      occupancyRate,
      occupiedNights,
      bookedNights,
      blockedNights: blockedNightsOnly,
      totalNights: totalDays,
      cancellations: totalCancellations,
      bookingsBreakdown: bookingsBreakdownWithPercentage,
      dailyBookings,
      totalBookings,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
    };
  }

  async getHostBookingInfo(
    fromDate: string,
    toDate: string,
    propertyIds?: Types.ObjectId[],
    dateFilter: 'checkInDate' | 'bookingDate' = 'checkInDate',
    page: number = 1,
    pageSize: number = 10,
  ) {
    const startDate = new Date(fromDate);
    startDate.setUTCHours(0, 0, 0, 0);
    const endDate = new Date(toDate);
    endDate.setUTCHours(23, 59, 59, 999);

    // Build property filter
    const propertyMatch: any = {};
    if (propertyIds && propertyIds.length > 0) {
      propertyMatch.propertyId = { $in: propertyIds };
    }

    console.log('=== getHostBookingInfo Debug ===');
    console.log('Date Range:', { startDate, endDate });
    console.log('Property Match:', propertyMatch);
    console.log('Date Filter:', dateFilter);

    // Build date filter query for regular bookings
    const regularBookingsDateFilter = dateFilter === 'bookingDate'
      ? {
        bookingDate: {
          $gte: startDate,
          $lte: endDate,
        },
      }
      : {
        // Check-in date must fall within range (not overlap)
        checkInDate: {
          $gte: startDate,
          $lte: endDate,
        },
      };

    console.log('Regular Bookings Date Filter:', JSON.stringify(regularBookingsDateFilter, null, 2));

    // Pipeline for regular bookings (Homeyhuts)
    const regularBookingsPipeline: PipelineStage[] = [
      {
        $match: {
          ...propertyMatch,
          bookingStatus: { $in: ['success', 'cancelled'] },
          ...regularBookingsDateFilter,
        },
      },
      {
        $project: {
          _id: 1,
          bookingId: 1,
          formattedBookingId: 1,
          propertyName: 1,
          propertyId: 1,
          guestName: {
            $concat: [
              { $ifNull: ['$bookingContactDetails.firstName', ''] },
              ' ',
              { $ifNull: ['$bookingContactDetails.lastName', ''] },
            ],
          },
          guestEmail: '$bookingContactDetails.email',
          guestPhone: '$bookingContactDetails.mobile',
          checkInDate: 1,
          checkOutDate: 1,
          bookingDate: 1,
          noOfGuest: {
            $cond: {
              if: { $isArray: '$guestDetails' },
              then: { $size: '$guestDetails' },
              else: 0,
            },
          },
          noOfNights: 1,
          bookingAmount: { $toDouble: '$bookingAmount' },
          bookingStatus: 1,
          paymentStatus: 1,
          source: 'Homeyhuts',
          bookedVia: 1,
          createdAt: 1,
        },
      },
    ];

    // Pipeline for OTA bookings
    const otaBookingsPipeline: PipelineStage[] = [
      {
        $match: {
          ...propertyMatch,
          bookingStatus: { $in: ['success', 'cancelled'] },
          $expr: dateFilter === 'bookingDate'
            ? {
              $and: [
                { $gte: [{ $toDate: '$createdAt' }, startDate] },
                { $lte: [{ $toDate: '$createdAt' }, endDate] },
              ],
            }
            : {
              // Check-in date must fall within range (not overlap)
              $and: [
                { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                { $lte: [{ $toDate: '$checkInDate' }, endDate] },
              ],
            },
        },
      },
      {
        $project: {
          _id: 1,
          bookingId: '$sourceBookingId',
          formattedBookingId: '$sourceBookingId',
          propertyId: 1,
          guestName: {
            $concat: [
              { $ifNull: ['$guestInfo.firstName', ''] },
              ' ',
              { $ifNull: ['$guestInfo.lastName', ''] },
            ],
          },
          guestEmail: '$guestInfo.email',
          guestPhone: '$guestInfo.phoneNumber',
          checkInDate: 1,
          checkOutDate: 1,
          bookingDate: '$createdAt',
          noOfGuest: '$guestCount',
          noOfNights: '$nights',
          bookingAmount: { $toDouble: '$priceDetails.totalAmount' },
          bookingStatus: 1,
          paymentStatus: 'captured',
          source: {
            $switch: {
              branches: [
                { case: { $eq: ['$source', 'airbnb'] }, then: 'Airbnb' },
                { case: { $eq: ['$source', 'agoda'] }, then: 'Agoda' },
                { case: { $eq: ['$source', 'bookingcom'] }, then: 'Booking.com' },
                { case: { $eq: ['$source', 'Bookingcom'] }, then: 'Booking.com' },
                { case: { $eq: ['$source', 'booking.com'] }, then: 'Booking.com' },
                { case: { $eq: ['$source', 'Booking.com'] }, then: 'Booking.com' },
                { case: { $eq: ['$source', 'makemytrip'] }, then: 'MakeMyTrip' },
                { case: { $eq: ['$source', 'goibibo'] }, then: 'Goibibo' },
                { case: { $eq: ['$source', null] }, then: 'Booking.com' },
                { case: { $eq: [{ $type: '$source' }, 'missing'] }, then: 'Booking.com' },
              ],
              default: {
                $cond: {
                  if: {
                    $or: [
                      { $eq: ['$source', null] },
                      { $eq: ['$source', ''] },
                      { $regexMatch: { input: { $toLower: { $ifNull: ['$source', ''] } }, regex: 'booking' } }
                    ]
                  },
                  then: 'Booking.com',
                  else: {
                    $concat: [
                      { $toUpper: { $substr: [{ $ifNull: ['$source', 'booking.com'] }, 0, 1] } },
                      { $toLower: { $substr: [{ $ifNull: ['$source', 'booking.com'] }, 1, { $strLenCP: { $ifNull: ['$source', 'booking.com'] } }] } },
                    ],
                  },
                },
              },
            },
          },
          bookedVia: '$source',
          createdAt: 1,
        },
      },
    ];


    // Pipeline for direct offline bookings
    const directBookingsPipeline: PipelineStage[] = [
      {
        $match: {
          ...propertyMatch,
          status: true,
          deleted: { $ne: true },
          bookingStatus: { $in: ['success', 'cancelled'] },
          $expr: dateFilter === 'bookingDate'
            ? {
              $and: [
                { $gte: [{ $toDate: '$createdAt' }, startDate] },
                { $lte: [{ $toDate: '$createdAt' }, endDate] },
              ],
            }
            : {
              // Check-in date must fall within range (not overlap)
              $and: [
                { $gte: [{ $toDate: '$checkInDate' }, startDate] },
                { $lte: [{ $toDate: '$checkInDate' }, endDate] },
              ],
            },
        },
      },
      {
        $project: {
          _id: 1,
          bookingId: '$bookingId',
          formattedBookingId: { $toString: '$formattedBookingId' },
          propertyId: 1,
          guestName: {
            $concat: [
              { $ifNull: ['$guestInfo.firstName', ''] },
              ' ',
              { $ifNull: ['$guestInfo.lastName', ''] },
            ],
          },
          guestEmail: '$guestInfo.email',
          guestPhone: '$guestInfo.phoneNumber',
          checkInDate: 1,
          checkOutDate: 1,
          bookingDate: '$createdAt',
          noOfGuest: '$guestCount',
          noOfNights: {
            $dateDiff: {
              startDate: '$checkInDate',
              endDate: '$checkOutDate',
              unit: 'day',
            },
          },
          bookingAmount: { $toDouble: '$totalAmount' },
          bookingStatus: '$bookingStatus', // Use actual bookingStatus field
          paymentStatus: 'captured',
          source: 'Homeyhuts',
          bookedVia: 'direct',
          createdAt: 1,
        },
      },
    ];

    // Execute all pipelines
    const [regularBookings, otaBookings, directBookings] = await Promise.all([
      this.model.aggregate(regularBookingsPipeline).exec(),
      this.model.db.collection('bookingotherotadocuments').aggregate(otaBookingsPipeline).toArray(),
      this.model.db.collection('directofflinebookings').aggregate(directBookingsPipeline).toArray(),
    ]);

    console.log('Query Results:');
    console.log('Regular Bookings:', regularBookings.length);
    console.log('OTA Bookings:', otaBookings.length);
    console.log('Direct Bookings:', directBookings.length);

    // Combine all bookings
    const allBookings = [
      ...regularBookings,
      ...otaBookings,
      ...directBookings,
    ];

    console.log('Total Combined Bookings:', allBookings.length);

    // Add tripStatus based on check-in and check-out dates
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const bookingsWithTripStatus = allBookings.map((booking) => {
      const checkInDate = new Date(booking.checkInDate);
      checkInDate.setHours(0, 0, 0, 0);
      const checkOutDate = new Date(booking.checkOutDate);
      checkOutDate.setHours(23, 59, 59, 999);

      let tripStatus: string;

      // Check if booking is cancelled first
      if (booking.bookingStatus === 'cancelled') {
        tripStatus = 'Cancelled';
      } else if (now < checkInDate) {
        tripStatus = 'Upcoming';
      } else if (now >= checkInDate && now < checkOutDate) {
        tripStatus = 'Ongoing';
      } else {
        tripStatus = 'Completed';
      }

      return {
        ...booking,
        tripStatus,
      };
    });

    // Sort by booking date (most recent first)
    bookingsWithTripStatus.sort((a, b) => {
      return new Date(b.bookingDate).getTime() - new Date(a.bookingDate).getTime();
    });

    // Calculate pagination
    const totalBookings = bookingsWithTripStatus.length;
    const totalPages = Math.ceil(totalBookings / pageSize);
    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    const paginatedBookings = bookingsWithTripStatus.slice(startIndex, endIndex);

    return {
      totalBookings,
      page,
      pageSize,
      totalPages,
      bookings: paginatedBookings,
    };
  }

  async getAdminGlobalSearch(search: string = '', filter: string) {
    const dataFilter = (filter || 'user,property,booking').split(',');

    let propertiesList = [],
      usersList = [],
      bookingsList = [];

    if (!search) {
      return { propertiesList, usersList, bookingsList };
    }

    if (dataFilter.includes('user')) {
      const userContext = this.authClient.send('userGlobalSearch', {
        search,
        limit: filter?.includes('user') ? 10 : 5,
      });
      usersList = await lastValueFrom(userContext);
    }

    if (dataFilter.includes('property')) {
      const propertyContext = this.propertyClient.send('propertyGlobalSearch', {
        search,
        limit: filter?.includes('property') ? 10 : 5,
      });
      propertiesList = await lastValueFrom(propertyContext);
    }

    if (dataFilter.includes('booking')) {
      const bookingListPipeline: PipelineStage[] = [
        {
          $match: {
            ...(search
              ? {
                $or: [
                  {
                    $expr: {
                      $regexMatch: {
                        input: '$formattedBookingId',
                        regex: search,
                        options: 'i',
                      },
                    },
                  },
                  ...(Types.ObjectId.isValid(search)
                    ? [
                      {
                        _id: new ObjectId(search),
                      },
                    ]
                    : []),
                ],
              }
              : {}),
            status: true,
          },
        },
        {
          $limit: filter?.includes('booking') ? 10 : 5,
        },
      ];
      bookingListPipeline.push(...getBookingStatusForAggragtion());
      bookingListPipeline.push({
        $project: {
          formattedBookingId: 1,
          checkInDate: 1,
          checkOutDate: 1,
          bookingDate: 1,
          tripStatus: 1,
          bookingStatus: 1,
          bookingId: 1,
        },
      });
      bookingsList = await this.model.aggregate(bookingListPipeline).exec();
    }

    return { propertiesList, usersList, bookingsList };
  }

  async getTransactionsList(bookingId: string) {
    const data = await this.model

      .aggregate([
        {
          $match: {
            _id: new ObjectId(bookingId),

            status: true,
          },
        },

        {
          $lookup: {
            from: 'bookingpaymenttimelinedocuments',

            localField: '_id',

            foreignField: 'orderId',

            as: 'transactions',
          },
        },

        {
          $unwind: {
            path: '$transactions',
          },
        },

        {
          $replaceRoot: { newRoot: '$transactions' },
        },
      ])

      .exec();

    return data;
  }

  async getInvoicesList(getInvoicesDto: GetInvoicesDto) {
    const page = Number(getInvoicesDto.page);

    const pageSize = Number(getInvoicesDto.pageSize);

    const search = getInvoicesDto.search;

    const month = getInvoicesDto.month;

    const pipeline = [
      {
        $match: {
          $and: [
            {
              bookingStatus: {
                $in: ['success', 'cancelled'],
              },
            },

            ...(search
              ? [
                {
                  $expr: {
                    $regexMatch: {
                      input: { $toString: '$bookingInvoicesId' },

                      regex: search,

                      options: 'i',
                    },
                  },
                },
              ]
              : []),
          ],
        },
      },

      {
        $addFields: {
          totalAmount: {
            $cond: {
              if: { $eq: ['$bookingStatus', 'success'] },

              then: '$priceDetails.totalPrice',

              else: {
                $subtract: [
                  '$cancellationDetail.totalPaidAmount',

                  '$cancellationDetail.refundAmount',
                ],
              },
            },
          },

          isCompletedOrCancelled: {
            $cond: {
              if: { $eq: ['$bookingStatus', 'cancelled'] },

              then: true,

              else: {
                $cond: {
                  if: { $gte: [new Date(), '$checkOutDate'] },

                  then: true,

                  else: false,
                },
              },
            },
          },

          invoiceDate: {
            $cond: {
              if: { $eq: ['$bookingStatus', 'success'] },

              then: '$checkOutDate',

              else: '$cancellationDetail.cancellationDate',
            },
          },
        },
      },

      {
        $match: {
          totalAmount: {
            $gt: 0,
          },

          isCompletedOrCancelled: true,

          ...(month
            ? {
              $expr: {
                $eq: [{ $dateToString: { format: '%m-%Y', date: '$invoiceDate' } }, month],
              },
            }
            : {}),
        },
      },

      {
        $addFields: {
          propertyOwnerId: {
            $arrayElemAt: [
              {
                $filter: {
                  input: '$userPayouts',

                  as: 'userPayout',

                  cond: { $eq: ['$$userPayout.userType', 'property_owner'] },
                },
              },

              0,
            ],
          },
        },
      },

      {
        $addFields: {
          propertyOwnerId: '$propertyOwnerId.userId',
        },
      },

      {
        $facet: {
          data: [
            { $skip: (page - 1) * pageSize },

            { $limit: pageSize },

            {
              $project: {
                totalAmount: 1,

                bookinStatus: 1,

                bookingId: 1,

                formattedBookingId: 1,

                bookingInvoicesId: 1,

                invoiceDate: 1,

                isCompletedOrCancelled: 1,

                userId: 1,

                propertyId: 1,

                propertyOwnerId: 1,

                guestGSTDetails: 1,
              },
            },
          ],

          metaData: [
            {
              $count: 'total',
            },
          ],
        },
      },

      {
        $project: {
          data: 1,

          total: {
            $let: {
              vars: {
                totalObj: {
                  $arrayElemAt: ['$metaData', 0],
                },
              },

              in: '$$totalObj.total',
            },
          },
        },
      },
    ];

    const result = await this.model.aggregate(pipeline).exec();

    return {
      data: result[0]?.data || [],

      totalCount: result[0]?.total || 0,

      totalPage: Math.ceil((result[0]?.total || 0) / pageSize),

      PageSize: pageSize,
    };
  }

  async getTravelAgentBooking(
    getTravelAgentBookingList: GetTravelAgentBookingList,

    userId: Types.ObjectId,
  ) {
    const page = Number(getTravelAgentBookingList.page) || 1;

    const pageSize = Number(getTravelAgentBookingList.pageSize) || 10;

    const { search, status } = getTravelAgentBookingList; // Check if the user's role matches the travel agent code
    // const b2bPriceValue = await lastValueFrom(this.travelAgentClient.send('ratePlanValue', ''));

    const searchMatch = {
      $match: {
        $expr: {
          $regexMatch: {
            input: { $toString: '$formattedBookingId' },

            regex: search,

            options: 'i',
          },
        },
      },
    };

    const stayInProgress = {
      $match: {
        checkInDate: { $lte: new Date() }, // Check if checkInDate is in the past or now

        checkOutDate: { $gte: new Date() }, // Check if checkOutDate is in the future or now
      },
    };

    const upcoming = {
      $match: {
        $and: [
          { bookingStatus: 'success' },

          { checkInDate: { $gt: new Date() } }, // Check if checkInDate is in the future
        ],
      },
    };

    const completed = {
      $match: {
        $and: [
          { bookingStatus: 'success' }, // Booking status is 'success'

          { checkOutDate: { $lt: new Date() } }, // Check if checkOutDate is in the past
        ],
      },
    };

    const cancelled = {
      $match: {
        bookingStatus: 'cancelled', // Booking status is 'cancelled'
      },
    };

    const project = {
      _id: 1,

      checkInDate: 1,

      checkOutDate: 1,

      bookingStatus: 1,

      formattedBookingId: 1,

      tripStatus: 1,

      bookingId: 1,

      propertyId: 1,

      bookingContactDetail: 1,

      priceDetails: 1,

      taGuestDetails: 1,
    };

    const pipeline: PipelineStage[] = [
      {
        $match: {
          userId: new Types.ObjectId(userId),
        },
      },
    ];

    if (search) pipeline.push(searchMatch); // Push the search match condition if search is provided
    // // Add filter conditions based on the filter provided

    if (status === 'stayInProgress') pipeline.push(stayInProgress);

    if (status === 'upcoming') pipeline.push(upcoming);

    if (status === 'completed') pipeline.push(completed);

    if (status === 'cancelled') pipeline.push(cancelled); // // Add project stage for fields selection
    // console.log('project', pipeline)

    pipeline.push({
      $project: project,
    }); // // Additional aggregation for booking status

    pipeline.push(...getBookingStatusForAggragtion()); // // If the filter is one of the trip statuses, match by tripStatus

    if (['ongoing', 'upcoming', 'cancelled', 'completed'].includes(status)) {
      pipeline.push({
        $match: {
          tripStatus: status, // Match based on tripStatus filter
        },
      });
    }

    pipeline.push({
      $facet: {
        data: [
          { $skip: (page - 1) * pageSize },

          { $limit: pageSize },

          {
            $project: project,
          },
        ],

        metaData: [
          {
            $count: 'total',
          },
        ],
      },
    });

    pipeline.push({
      $project: {
        data: 1,

        total: {
          $let: {
            vars: {
              totalObj: {
                $arrayElemAt: ['$metaData', 0],
              },
            },

            in: '$$totalObj.total',
          },
        },
      },
    });

    const data = await this.model.aggregate(pipeline).exec();

    const propertyIds = [...new Set(data?.[0]?.data.map((el) => String(el.propertyId)))];

    const contextDatas = this.propertyClient.send('getPropertyBasicDetails', propertyIds);

    const propertyDetail: any[] = await lastValueFrom(contextDatas);

    const propertyDetailObj = propertyDetail?.reduce(
      (a, c) => ({
        ...a,

        [String(c._id)]: c,
      }),

      {},
    );

    return {
      data: (data[0]?.data || [])?.map((booking) => {
        const priceDetails = booking?.priceDetails || {};

        const priceDifference = priceDetails.b2bPriceAmount || 0;

        return {
          ...booking,

          priceDifference, // Add the calculated difference for each booking

          propertyDetails: propertyDetailObj[booking.propertyId],

          propertyId: undefined, // Optionally remove propertyId if not needed

          b2bPrice: priceDetails.b2bPricePercentage || 0, // b2bPrice: b2bPriceValue.$numberDecimal,
        };
      }),

      totalCount: data[0]?.total || 0,

      totalPage: Math.ceil((data[0]?.total || 0) / pageSize),

      PageSize: pageSize,
    };
  }

  async getSpecificBookingStatusCountsTravelAgent(userId: Types.ObjectId) {
    const now = new Date();

    const pipeline: PipelineStage[] = [
      {
        $match: {
          userId: new Types.ObjectId(userId), // Match bookings for the specific user
        },
      },

      {
        $group: {
          _id: {
            $cond: [
              { $eq: ['$bookingStatus', 'cancelled'] }, // Cancelled bookings

              'cancelled',

              {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$bookingStatus', 'success'] }, // Successful bookings

                      { $gte: ['$checkInDate', now] }, // Upcoming bookings
                    ],
                  },

                  'upcoming',

                  {
                    $cond: [
                      {
                        $and: [
                          { $eq: ['$bookingStatus', 'success'] }, // Successful bookings

                          { $lte: ['$checkInDate', now] }, // Check-in has started

                          { $gte: ['$checkOutDate', now] }, // Stay is in progress
                        ],
                      },

                      'stayInProgress',

                      {
                        $cond: [
                          {
                            $and: [
                              { $eq: ['$bookingStatus', 'success'] }, // Successful bookings

                              { $lt: ['$checkOutDate', now] },
                            ],
                          },

                          'completed',

                          null,
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },

          count: { $sum: 1 },
        },
      },

      {
        $match: { _id: { $ne: null } }, // Remove null entries
      },

      {
        $project: {
          status: '$_id', // Rename _id to status

          count: 1,

          _id: 0,
        },
      },
    ];

    const statusCounts = await this.model.aggregate(pipeline).exec();

    return statusCounts;
  }

  async getTravelAgentBookingCounts(data: {
    page: number;

    pageSize: number;

    userIds: Types.ObjectId[];
  }) {
    const { page, pageSize, userIds } = data;

    const pipeline: PipelineStage[] = [
      {
        $match: {
          userId: { $in: userIds.map((el) => new ObjectId(el)) }, // Match bookings for the specific users
        },
      },

      {
        $group: {
          _id: '$userId', // Group by userId

          total: { $sum: 1 }, // Count total bookings per user

          totalPriceDifference: {
            $sum: '$priceDetails.b2bPriceAmount', // Corrected sum syntax
          },
        },
      },

      {
        $project: {
          _id: 0,

          userId: '$_id', // Rename _id to userId

          total: 1,

          totalPriceDifference: 1,
        },
      },

      {
        $skip: (page - 1) * pageSize, // Pagination: Skip previous pages
      },

      {
        $limit: pageSize, // Limit to page size
      },
    ]; // Execute the aggregation query

    return await this.model.aggregate(pipeline);
  }

  async getBookingByUserId(userId: Types.ObjectId) {
    // Step 1: Fetch booking data using aggregation

    const bookings = await this.model.aggregate([
      {
        $match: {
          userId: new Types.ObjectId(userId),
        },
      },

      ...getBookingStatusForAggragtion(),

      {
        $project: {
          _id: 1,

          checkInDate: 1,

          checkOutDate: 1,

          bookingStatus: 1,

          formattedBookingId: 1,

          tripStatus: 1,

          bookingId: 1,

          propertyId: 1,

          bookingContactDetail: 1,

          priceDetails: 1,

          taGuestDetails: 1,

          priceDifference: '$priceDetails.b2bPriceAmount',
        },
      },
    ]); // Step 2: Fetch b2bPrice for each booking

    const bookingsWithB2BPrice = await Promise.all(
      bookings.map(async (booking) => {
        //Commented travel agent in uat

        // Fetch the b2bPrice via TCP call

        // const b2bPriceValue = await lastValueFrom(

        //   this.travelAgentClient.send('ratePlanValue', {

        //     checkInDate: booking.checkInDate, // Pass necessary data

        //   }),

        // );

        // Return the booking with the added b2bPrice

        return {
          ...booking,

          b2bPrice: 0,
        };
      }),
    );

    return bookingsWithB2BPrice;
  }

  async getBookingCountsByUserIds(userIds: Types.ObjectId[]) {
    return this.model.aggregate([
      {
        $match: {
          ...(typeof userIds === 'object'
            ? { userId: { $in: userIds.map((userId) => new ObjectId(userId)) } }
            : { userId: { $in: [new ObjectId(userIds)] } }),
        },
      },

      {
        $group: {
          _id: '$userId',

          count: { $sum: 1 },
        },
      },
    ]);
  }

  async getBookingRequest(user: UserDocument, getBookingRequestDto: GetBookingRequestDto) {
    const { page, pageSize, sortId, sortBy, search, status } = getBookingRequestDto;
    const contextProperty = this.propertyClient.send('getUserProperty', user._id);
    const propertyList = await lastValueFrom(contextProperty);
    const propertyIdss = propertyList
      .map((property) => (property?._id ? new ObjectId(property._id) : null))
      .filter((id) => id !== null); // Filter out any null values
    const pipeline: PipelineStage[] = [];
    let sort: any = {};
    let searchFilter: any = {};
    let statusFilter: any = {};
    if (sortId) {
      sort[sortId] = sortBy;
    } else {
      sort['sortOrder'] = 1;
      sort['bookingDetail.checkIn'] = -1;
    }

    if (sortId) sort = { [sortId]: sortBy == 'asc' ? 1 : -1 };
    if (search) {
      searchFilter = {
        $or: [
          {
            formattedBookingId: {
              $regex: search || '',
              $options: 'i',
            },
          },
          {
            bookingId: parseInt(search) || '',
          },
        ],
      };
    }

    // Match bookings where confirmationPipeline contains at least one entry with requestStatus = 'PENDING'
    pipeline.push({
      $match: {
        propertyId: { $in: propertyIdss }, // Only user's properties
        ConfirmationPipeline: {
          $elemMatch: { requestStatus: 'PENDING' }, // Check inside array
        },
      },
    });

    if (status) {
      pipeline.push({
        $match: {
          propertyId: { $in: propertyIdss }, // Only user's properties
          ConfirmationPipeline: {
            $elemMatch: { requestStatus: status }, // Check inside array
          },
        },
      });
    }

    // **Project only required fields**
    pipeline.push({
      $project: {
        _id: 1,
        propertyId: 1,
        earningPayoutDetails: 1,
        bookingContactDetail: 1,
        formattedBookingId: 1,
        bookingId: 1,
        bookingStatus: 1,
        ConfirmationPipeline: 1,
        checkInDate: 1,
        checkOutDate: 1,
      },
    });

    // Apply pagination
    if (page && pageSize) {
      pipeline.push({ $skip: (page - 1) * pageSize }, { $limit: +pageSize });
    }

    return await this.model.aggregate(pipeline).exec();
  }

  async approveBookingRequest(bookingId: number) {

    // Update the requestStatus from PENDING → APPROVED
    const updatedBooking = await this.model.findOneAndUpdate(
      { bookingId: bookingId, 'ConfirmationPipeline.requestStatus': 'PENDING' },
      {
        $set: {
          'ConfirmationPipeline.$.requestStatus': 'CONFIRMED',
          'ConfirmationPipeline.$.updatedAt': new Date(),
          bookingStatus: 'success',

        },
      },
      { new: true },
    );

    if (!updatedBooking) {
      throw new BadRequestException('Failed to approve booking request');
    }

    return {
      updatedBooking,
    };
  }

  async declinedBookingRequest(
    user: UserDocument,
    declinedBookingRequestDto: DeclinedBookingRequestDto,
  ) {
    // Find the booking
    const updatedBooking = await this.model.findOneAndUpdate(
      {
        bookingId: declinedBookingRequestDto?.bookingId,
        'ConfirmationPipeline.requestStatus': 'PENDING',
      },
      {
        $set: {
          'ConfirmationPipeline.$.requestStatus': 'DECLINED',
          'ConfirmationPipeline.$.updatedBy': user?._id,
          'ConfirmationPipeline.$.reasons': declinedBookingRequestDto?.reasons,
        },
      },
      { new: true },
    );

    if (!updatedBooking) {
      throw new BadRequestException('Failed to Declined booking request');
    }

    return {
      updatedBooking,
    };
  }

  async getBookingRequestbookingId(bookingId: number) {
    const data = await this.model.findOne(
      { bookingId: bookingId },
      {
        bookingId: 1,
        propertyId: 1,
        checkInDate: 1,
        checkOutDate: 1,
        ConfirmationPipeline: 1,
        bookingContactDetail: 1,
        bookingDate: 1,
      },
    );

    if (!data) return null; // Handle case where no booking is found

    // Fetch property details
    const propertyDetails = await lastValueFrom(
      this.propertyClient.send('getPropertySerialId', data.propertyId),
    );

    return {
      ...data.toObject(),
      propertyDetails, // Add property details to the response
      expireTime: dayjs(data?.bookingDate).add(8, 'hour'),
    };
  }

  async getConfirmedBookingConfirmedPipleLine(bookingId: number) {
    return await this.model.findOneAndUpdate(
      { bookingId: bookingId, 'ConfirmationPipeline.requestStatus': 'APPROVED' },
      {
        $set: { 'ConfirmationPipeline.$.requestStatus': 'CONFIRMED' },
      },
      { new: true },
    );
  }

  async bookingRequestCancel(bookingId: number, user: UserDocument) {
    return await this.model.findOneAndUpdate(
      {
        bookingId: bookingId,
        'ConfirmationPipeline.requestStatus': { $in: ['APPROVED', 'PENDING', 'CONFIRMED'] },
      },
      {
        $set: {

          'ConfirmationPipeline.$.requestStatus': 'CANCELLED',
          'ConfirmationPipeline.$.paymentStatus': 'cancel',
           "bookingStatus":"cancelled",
          cancellationDetail: {
            cancellationDate: new Date(),
            cancellationReason: 'Booking Request Cancelled',
            userId: user?._id,
          },
        },
      },
      { new: true },
    );
  }

  async getBookingByPropertyId(propertyId: Types.ObjectId) {
    return await this.model.aggregate([
      {
        $match: {
          propertyId: new Types.ObjectId(propertyId),
        },
      },
    ]);
  }

  async addNotesHHBooking(_id: Types.ObjectId, note: string, user: UserDocument) {
    const booking = await this.model.findOne({ _id: _id });

    if (!booking) {
      throw new BadRequestException('Booking not found');
    }
    await this.model.updateOne(
      { _id: _id },
      {
        internalNotes: note
      }
    );
  }

  /**
   * Get booking counts and occupied nights for properties
   * Used for property booking export
   */
  async getBookingCountsForProperties(propertyIds: Types.ObjectId[], startDate: string, endDate: string) {
    const startDateObj = new Date(startDate);
    const endDateObj = new Date(endDate);

    const pipeline: PipelineStage[] = [
      {
        $match: {
          propertyId: { $in: propertyIds.map(id => new Types.ObjectId(id)) },
          checkInDate: { $gte: startDateObj, $lte: endDateObj },
          bookingStatus: 'success',
        },
      },
      {
        $project: {
          propertyId: 1,
          nights: {
            $dateDiff: {
              startDate: '$checkInDate',
              endDate: '$checkOutDate',
              unit: 'day',
            },
          },
        },
      },
      {
        $unionWith: {
          coll: 'bookingotherotadocuments',
          pipeline: [
            {
              $match: {
                propertyId: { $in: propertyIds.map(id => new Types.ObjectId(id)) },
                checkInDate: { $gte: startDateObj, $lte: endDateObj },
                bookingStatus: 'success',
              },
            },
            {
              $project: {
                propertyId: 1,
                nights: {
                  $dateDiff: {
                    startDate: '$checkInDate',
                    endDate: '$checkOutDate',
                    unit: 'day',
                  },
                },
              },
            },
          ],
        },
      },
      {
        $group: {
          _id: '$propertyId',
          totalBookings: { $sum: 1 },
          totalOccupiedNights: { $sum: '$nights' },
        },
      },
      {
        $project: {
          propertyId: '$_id',
          totalBookings: 1,
          totalOccupiedNights: 1,
          _id: 0,
        },
      },
    ];

    return await this.model.aggregate(pipeline).exec();
  }

  async cancelBookingRequestByAdmin(bookingId: number, user?: UserDocument, reason?: string) {
    const data =  await this.model.findOneAndUpdate(
      {
        bookingId: bookingId,
        'ConfirmationPipeline.requestStatus': { $in: ['APPROVED', 'PENDING'] },
      },
      {
        $set: {
          bookingStatus: 'cancelled',
          'ConfirmationPipeline.$.requestStatus': 'CANCELLED',
          'ConfirmationPipeline.$.paymentStatus': 'cancel',
          // "bookingStatus":"cancelled",
          cancellationDetail: {
            cancellationDate: new Date(),
            cancellationReason: 'Booking Request Cancelled by Admin',
           // userId: user?._id,
           userId: null,
          },
        },
      },
      { new: true },
    );
    console.log('cancelBookingRequestByAdmin', data);
    const bookingDetail = await this.model.findOne({ bookingId: bookingId });
    console.log('bookingDetail', bookingDetail);
    return data;

  }


}
