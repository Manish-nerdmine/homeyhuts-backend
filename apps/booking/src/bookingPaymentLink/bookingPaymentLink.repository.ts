import { Model, PipelineStage } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository, PaymentLinkStatus } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { BookingPaymentLinkDocument } from '@app/common/models/bookingPaymentLink.schema';
import { ObjectId } from 'mongodb';
import { CancelPaymentLinkDto, GetPaymentListDto } from './dto/getPaymentList.dto';

@Injectable()
export class BookingPaymentLinkRespository extends AbstractRepository<BookingPaymentLinkDocument> {
  protected readonly logger = new Logger(BookingPaymentLinkDocument.name);

  constructor(
    @InjectModel(BookingPaymentLinkDocument.name)
    bookingPaymentLinkModel: Model<BookingPaymentLinkDocument>,
  ) {
    super(bookingPaymentLinkModel);
  }

  async updatePaymentLinkStatus(bookingId: string, paymentLinkStatus: PaymentLinkStatus) {
    return await this.model.updateOne(
      { bookingId: new ObjectId(bookingId) },
      { paymentLinkStatus },
    );
  }

  async createPaymentLink(data: { bookingId: ObjectId; amount: number; paymentLinkData: any }) {
    return await this.create({
      ...data,
      bookingId: new ObjectId(data.bookingId),
      paymentLinkStatus: PaymentLinkStatus.CREATED,
    });
  }

  async getPaymentLinkList(getPaymentListDto: GetPaymentListDto) {
    const { page, pageSize: pageSizeReq, search, status, fromDate, toDate } = getPaymentListDto;
    const pageSize = Number(pageSizeReq);

    let createdAtFilter;

    if (fromDate && toDate) {
      const startOfDayCheckIn = new Date(fromDate);
      startOfDayCheckIn.setUTCHours(0, 0, 0, 0);
      const endOfDayCheckOut = new Date(toDate);
      endOfDayCheckOut.setUTCHours(23, 59, 59, 999);

      createdAtFilter = {
        createdAt: {
          $gte: startOfDayCheckIn,
          $lte: endOfDayCheckOut,
        },
      };
    }

    const findCondition = {
      $and: [
        ...(!!status
          ? [
              {
                $or: [{ paymentLinkStatus: status }],
              },
            ]
          : []),
        { status: true },
        {
          deleted: false,
        },
        ...(createdAtFilter ? [createdAtFilter] : []),
      ],
    };

    const skip = (page - 1) * pageSize;

    const pipeLine: PipelineStage[] = [
      { $match: findCondition },
      {
        $lookup: {
          from: 'bookingdocuments',
          localField: 'bookingId',
          foreignField: '_id',
          as: 'bookingDetails',
          pipeline: [
            {
              $project: {
                _id: 1,
                bookingId: 1,
                formattedBookingId: 1,
                bookingAmount: 1,
              },
            },
          ],
        },
      },
      {
        $unwind: '$bookingDetails',
      },
      ...(search
        ? [
            {
              $match: {
                $or: [
                  {
                    'bookingDetails.bookingDetails': {
                      $regex: search || '',
                      $options: 'i',
                    },
                  },
                  {
                    'bookingDetails.formattedBookingId': {
                      $regex: search || '',
                      $options: 'i',
                    },
                  },
                ],
              },
            },
          ]
        : []),
      {
        $project: {
          _id: 1,
          bookingId: 1,
          amount: 1,
          paymentLinkStatus: 1,
          createdAt: 1,
          bookingDetails: 1,
          paymentLinkData: {
            short_url: 1,
            customer: 1,
            description: 1,
            expire_by: 1,
          },
        },
      },
    ];

    const data = await this.model
      .aggregate(pipeLine)
      .sort({
        createdAt: -1,
      })
      .skip(skip)
      .limit(Number(pageSize))
      .exec();
    const totalCountData = await this.model.aggregate(pipeLine).count('value').exec();

    const totalCount = totalCountData?.[0]?.value;
    const pageTotal = Math.floor((totalCount - 1) / pageSize) + 1;

    return {
      data,
      totalCount,
      totalPage: +pageTotal,
      pageSize: pageSize,
    };
  }

  async getPaymentLinkById(id: string) {
    return await this.model.findById(id);
  }

  async cancelPaymentLink(cancelPaymentLinkDto: CancelPaymentLinkDto) {
    await this.model.updateOne(
      { _id: new ObjectId(cancelPaymentLinkDto.id) },
      {
        paymentLinkStatus: PaymentLinkStatus.CANCELLED,
      },
    );
  }

  async getPaymentLinkByBookingId({ bookingId }: { bookingId: ObjectId }) {
    return await this.model
      .findOne({ bookingId, paymentLinkStatus: PaymentLinkStatus.CREATED })
      .select(['_id']);
  }
}
