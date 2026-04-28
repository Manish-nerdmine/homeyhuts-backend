import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import {
  AbstractRepository,
  SubscriptionDocument,
  SubscriptionDocumentType,
  SubscriptionStatus,
  UserDocument,
} from '@app/common';
import {
  BadRequestException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import dayjs from 'dayjs';
import { GetSubscriptionsDto } from './dto/getSubscriptions.dto';
import { GetSubscriptionTransactionsDto } from './dto/getSubscriptionTransactions.dto';

@Injectable()
export class LmsRespository extends AbstractRepository<SubscriptionDocument> {
  protected readonly logger = new Logger(SubscriptionDocument.name);

  constructor(
    @InjectModel(SubscriptionDocument.name) subscriptionModel: Model<SubscriptionDocument>,
  ) {
    super(subscriptionModel);
  }

  async createSubscription(subscriptionData: {
    subscriptionDetail: any;
    priceData: any;
    // commissionAmount: any;
  }) {
    const {
      subscriptionDetail,
      priceData,
      // commissionAmount
    } = subscriptionData;

    const createSubscription = await this.model.create({
      ...subscriptionDetail,
      subscriptionAmount: priceData?.totalAmount,
      priceDetails: priceData,
      // commissionAmount,
      subscriptionDate: new Date(),
      liveSupportDates: {
        from: dayjs(new Date().setUTCHours(0, 0, 0, 0)).toDate(),
        to: dayjs(new Date().setUTCHours(0, 0, 0, 0))
          .add(31, 'day')
          .toDate(),
      },
    });

    return createSubscription;
  }

  async updateSubscription(_id: Types.ObjectId, data: Partial<SubscriptionDocumentType>) {
    return await this.model.updateOne({ _id: _id }, { $set: data }, { lean: true });
  }

  async getSubscriptionByOrderId(orderId: string) {
    const subscriptionDetail = await this.model
      .findOne({ 'orderData.id': orderId, status: true })
      .exec();
    if (subscriptionDetail) {
      return subscriptionDetail;
    }
    throw new BadRequestException('No Subscription Found');
  }

  async findAll(getSubscriptionsDto: GetSubscriptionsDto) {
    const { search, fromDate, toDate } = getSubscriptionsDto;
    const page = Number(getSubscriptionsDto.page || 1);
    const pageSize = Number(getSubscriptionsDto.pageSize || 10);

    const totalCountData = await this.model.aggregate([
      {
        $count: 'totalCount',
      },
    ]);
    const totalCount = totalCountData?.[0]?.totalCount;

    let sort: any = { _id: -1 };

    const searchQuery = search
      ? [
          {
            $match: {
              status: true,
              subscriptionStatus: SubscriptionStatus.SUCCESS,
              $or: [
                {
                  formattedSubscriptionId: { $regex: search, $options: 'i' },
                },
                {
                  'contactDetail.fullName': { $regex: search, $options: 'i' },
                },
                {
                  'contactDetail.phone': { $regex: search, $options: 'i' },
                },
                {
                  'contactDetail.email': { $regex: search, $options: 'i' },
                },
              ],
            },
          },
        ]
      : [
          {
            $match: {
              status: true,
              subscriptionStatus: SubscriptionStatus.SUCCESS,
            },
          },
        ];

    const dateQuery =
      fromDate && toDate
        ? [
            {
              $match: {
                $and: [
                  {
                    $expr: {
                      $gte: ['$subscriptionDate', { $toDate: fromDate }],
                    },
                  },
                  {
                    $expr: {
                      $lte: ['$subscriptionDate', { $toDate: toDate }],
                    },
                  },
                ],
              },
            },
          ]
        : [];

    const data = await this.model.aggregate([
      {
        $addFields: {
          'contactDetail.fullName': {
            $concat: ['$contactDetail.firstName', ' ', '$contactDetail.lastName'],
          },
        },
      },
      {
        $set: {
          subscriptionDate: {
            $toDate: {
              $dateToString: { format: '%Y-%m-%d', date: '$subscriptionDate' },
            },
          },
        },
      },
      ...dateQuery,
      ...searchQuery,
      { $sort: sort },
      {
        $skip: (page - 1) * pageSize,
      },
      {
        $limit: pageSize,
      },
      {
        $addFields: {
          liveSupportStatus: {
            $gt: ['$subscriptionDate', '$liveSupportDates.to'],
          },
        },
      },
      {
        $lookup: {
          from: 'appointmentdocuments',
          as: 'appointments',
          localField: 'userId',
          foreignField: 'userId',
        },
      },
    ]);

    const totalPages = Math.ceil(totalCount / pageSize);

    return { data, pageSize, totalCount: totalCount || 0, totalPages };
  }

  async getSubscriptionTransactions(
    user: UserDocument,
    getSubscriptionTransactionsDto: GetSubscriptionTransactionsDto,
  ) {
    const { page, pageSize, sortId, sortBy, search, status, fromDate, toDate } =
      getSubscriptionTransactionsDto;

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
            subscriptionId: parseInt(search) || '',
          },
          {
            'contactDetail.firstName': {
              $regex: search || '',
              $options: 'i',
            },
          },
          {
            formattedSubscriptionId: {
              $regex: search || '',
              $options: 'i',
            },
          },
          {
            'contactDetail.lastName': {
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

    aggregationPipeline.push({ $match: matchCondition });

    aggregationPipeline.push({ $sort: sort });

    aggregationPipeline.push({
      $facet: {
        data: [
          { $skip: (page - 1) * pageSize },
          { $limit: +pageSize },
          {
            $project: {
              subscriptionId: '$subscriptionId',
              formattedSubscriptionId: '$formattedSubscriptionId',
              fullName: {
                $concat: ['$contactDetail.firstName', ' ', '$contactDetail.lastName'],
              },
              phone: '$contactDetail.phone',
              subscriptionStatus: '$subscriptionStatus',
              transactionStatus: '$paymentData.payload.payment.entity.status',
              transactionDate: {
                $toDate: {
                  $multiply: ['$paymentData.payload.payment.entity.created_at', 1000],
                },
              },
              transactionAmount: { $divide: ['$paymentData.payload.payment.entity.amount', 100] },
              userId: '$userId',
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
    });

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

    return {
      data: getBookingDetailsWithStatus?.[0]?.data,
      totalCount: getBookingDetailsWithStatus?.[0]?.total || 0,
      totalPage: +Math.floor((getBookingDetailsWithStatus?.[0]?.total - 1) / pageSize) + 1 || 0,
      PageSize: +pageSize,
    };
  }
}
