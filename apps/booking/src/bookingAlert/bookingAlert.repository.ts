import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BookingAlertDocument } from '@app/common/models/bookingAlert.schema';

@Injectable()
export class BookingAlertRepository {
  protected readonly logger = new Logger(BookingAlertRepository.name);

  constructor(
    @InjectModel(BookingAlertDocument.name)
    private readonly bookingAlertModel: Model<BookingAlertDocument>,
  ) {}

  async upsertAlert(data: any): Promise<BookingAlertDocument> {
    const setOnInsert: Record<string, any> = {
      bookingId: new Types.ObjectId(data.bookingId),
      formattedBookingId: data.formattedBookingId,
      alertType: data.alertType,
      propertyName: data.propertyName,
      guestName: data.guestName,
      guestPhone: data.guestPhone,
      guestEmail: data.guestEmail,
    };
    if (data.propertyId) setOnInsert.propertyId = new Types.ObjectId(data.propertyId);
    if (data.userId) setOnInsert.userId = new Types.ObjectId(data.userId);

    const setFields: Record<string, any> = {
      severity: data.severity,
      description: data.description,
      bookingSnapshot: data.bookingSnapshot,
    };
    if (data.razorpayVerification) {
      setFields.razorpayVerification = data.razorpayVerification;
    }

    return this.bookingAlertModel.findOneAndUpdate(
      {
        bookingId: new Types.ObjectId(data.bookingId),
        alertType: data.alertType,
      },
      {
        $inc: { alertCount: 1 },
        $set: setFields,
        $setOnInsert: setOnInsert,
      },
      { upsert: true, new: true },
    ).exec();
  }

  async getExistingAlert(bookingId: string, alertType: string): Promise<BookingAlertDocument | null> {
    return this.bookingAlertModel.findOne({
      bookingId: new Types.ObjectId(bookingId),
      alertType,
    }).exec();
  }

  async addAlertHistory(alertId: string, historyEntry: any): Promise<void> {
    await this.bookingAlertModel.updateOne(
      { _id: new Types.ObjectId(alertId) },
      { $push: { alertHistory: historyEntry } },
    );
  }

  async addRetryHistory(alertId: string, retryEntry: any): Promise<void> {
    await this.bookingAlertModel.updateOne(
      { _id: new Types.ObjectId(alertId) },
      {
        $push: { retryHistory: retryEntry },
        $inc: { retryCount: 1 },
      },
    );
  }

  async getAlertsDashboard(query: {
    page: number;
    limit: number;
    status?: string;
    severity?: string;
    alertType?: string;
    from?: string;
    to?: string;
  }) {
    const filter: any = {};

    if (query.status) filter.status = query.status;
    if (query.severity) filter.severity = query.severity;
    if (query.alertType) filter.alertType = query.alertType;
    if (query.from || query.to) {
      filter.createdAt = {};
      if (query.from) filter.createdAt.$gte = new Date(query.from);
      if (query.to) filter.createdAt.$lte = new Date(query.to);
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [alerts, total] = await Promise.all([
      this.bookingAlertModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.bookingAlertModel.countDocuments(filter).exec(),
    ]);

    return {
      alerts,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getAlertSummary() {
    const [byType, bySeverity, byStatus, total] = await Promise.all([
      this.bookingAlertModel.aggregate([
        { $group: { _id: '$alertType', count: { $sum: 1 } } },
      ]),
      this.bookingAlertModel.aggregate([
        { $group: { _id: '$severity', count: { $sum: 1 } } },
      ]),
      this.bookingAlertModel.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      this.bookingAlertModel.countDocuments().exec(),
    ]);

    const toMap = (arr: any[]) =>
      arr.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {});

    return {
      total,
      byType: toMap(byType),
      bySeverity: toMap(bySeverity),
      byStatus: toMap(byStatus),
    };
  }

  async getAlertById(alertId: string): Promise<BookingAlertDocument | null> {
    return this.bookingAlertModel.findById(alertId).lean().exec();
  }

  async resolveAlert(alertId: string, resolvedBy: string, note?: string): Promise<BookingAlertDocument | null> {
    return this.bookingAlertModel.findByIdAndUpdate(
      alertId,
      {
        $set: {
          status: 'RESOLVED',
          resolvedAt: new Date(),
          resolvedBy,
          resolutionNote: note || '',
        },
      },
      { new: true },
    ).exec();
  }

  async acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<BookingAlertDocument | null> {
    return this.bookingAlertModel.findByIdAndUpdate(
      alertId,
      {
        $set: {
          status: 'ACKNOWLEDGED',
        },
      },
      { new: true },
    ).exec();
  }

  async autoResolveAlert(alertId: string): Promise<BookingAlertDocument | null> {
    return this.bookingAlertModel.findByIdAndUpdate(
      alertId,
      {
        $set: {
          status: 'AUTO_RESOLVED',
          resolvedAt: new Date(),
          resolvedBy: 'system',
        },
      },
      { new: true },
    ).exec();
  }
}
