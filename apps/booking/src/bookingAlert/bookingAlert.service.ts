import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BookingDocument } from '@app/common/models/booking.schema';
import { BookingAlertRepository } from './bookingAlert.repository';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';

@Injectable()
export class BookingAlertService {
  private readonly logger = new Logger(BookingAlertService.name);

  constructor(
    @InjectModel(BookingDocument.name)
    private readonly bookingModel: Model<BookingDocument>,
    private readonly bookingAlertRepository: BookingAlertRepository,
    private readonly razorpayService: RazorpayService,
  ) {}

  /**
   * Get stuck bookings based on failure scenario type
   */
  async getStuckBookings(data: {
    type: string;
    timeoutMinutes: number;
    maxAgeHours: number;
  }) {
    const { type, timeoutMinutes, maxAgeHours } = data;
    const timeoutDate = new Date(Date.now() - timeoutMinutes * 60 * 1000);
    const maxAgeDate = new Date(Date.now() - maxAgeHours * 60 * 60 * 1000);

    let query: any = {};

    switch (type) {
      case 'PAYMENT_TIMEOUT':
        // Scenario 1: Order created but no payment within timeout
        query = {
          bookingStatus: 'created',
          bookingData: { $exists: true, $ne: null },
          paymentId: { $exists: false },
          bookingType: { $in: ['HH_BOOKING', 'AI_BOOKING', 'REQUESTED_BOOKING'] },
          createdAt: {
            $lte: timeoutDate,
            $gte: maxAgeDate,
          },
        };
        break;

      case 'WEBHOOK_NOT_RECEIVED':
        // Scenario 2: Payment done but webhook not received
        query = {
          bookingStatus: 'created',
          bookingData: { $exists: true, $ne: null },
          paymentData: { $exists: false },
          paymentId: { $exists: false },
          bookingType: { $in: ['HH_BOOKING', 'REQUESTED_BOOKING', 'AI_BOOKING'] },
          createdAt: {
            $lte: timeoutDate,
            $gte: maxAgeDate,
          },
        };
        break;

      case 'STATUS_NOT_UPDATED':
        // Scenario 3: Webhook received but status not updated to success
        query = {
          bookingStatus: 'created',
          paymentData: { $exists: true, $ne: null },
          paymentId: { $exists: true, $ne: null },
          bookingType: { $ne: 'REQUESTED_BOOKING' },
          createdAt: {
            $lte: timeoutDate,
            $gte: maxAgeDate,
          },
        };
        break;

      case 'DATES_NOT_BLOCKED':
        // Scenario 4: Booking success but dates may not be blocked
        query = {
          bookingStatus: 'success',
          datesBlocked: { $ne: true },
          updatedAt: {
            $gte: maxAgeDate,
            $lte: timeoutDate,
          },
        };
        break;

      case 'NOTIFICATIONS_FAILED':
        // Scenario 5: Booking success but notifications not sent
        query = {
          bookingStatus: 'success',
          notificationsSent: { $ne: true },
          updatedAt: {
            $lte: timeoutDate,
            $gte: maxAgeDate,
          },
        };
        break;

      case 'REFUND_NOT_INITIATED':
        // Scenario 6: Payment received but refund not initiated on overlap
        query = {
          paymentId: { $exists: true, $ne: null },
          paymentData: { $exists: true, $ne: null },
          bookingStatus: { $nin: ['success', 'cancelled', 'failed'] },
          refundData: { $exists: false },
          createdAt: {
            $lte: timeoutDate,
            $gte: maxAgeDate,
          },
        };
        break;

      case 'CHANNEL_SYNC_FAILED':
        // Scenario 7: Channel manager not synced
        query = {
          bookingStatus: 'success',
          channelManagerSynced: { $ne: true },
          updatedAt: {
            $lte: timeoutDate,
            $gte: maxAgeDate,
          },
        };
        break;

      case 'ORDER_ID_MISSING':
        // Scenario 8: Booking created but Razorpay order was never created (technical failure)
        // Covers: bookingData is null/missing, OR bookingData exists but has no id field
        query = {
          bookingStatus: 'created',
          bookingType: { $in: ['HH_BOOKING', 'AI_BOOKING', 'REQUESTED_BOOKING'] },
          $or: [
            { bookingData: { $exists: false } },
            { bookingData: null },
            { 'bookingData.id': { $exists: false } },
            { 'bookingData.id': null },
          ],
          createdAt: {
            $lte: timeoutDate,
            $gte: maxAgeDate,
          },
        };
        break;

      default:
        this.logger.warn(`Unknown stuck booking type: ${type}`);
        return [];
    }

    try {
      const bookings = await this.bookingModel
        .find(query)
        .select({
          _id: 1,
          bookingId: 1,
          formattedBookingId: 1,
          bookingStatus: 1,
          bookingType: 1,
          paymentStatus: 1,
          paymentId: 1,
          paymentData: 1,
          bookingData: 1,
          refundData: 1,
          propertyId: 1,
          userId: 1,
          bookingContactDetail: 1,
          checkInDate: 1,
          checkOutDate: 1,
          createdAt: 1,
          updatedAt: 1,
          datesBlocked: 1,
          notificationsSent: 1,
          channelManagerSynced: 1,
        })
        .lean()
        .exec();

      this.logger.log(
        `[BOOKING_ALERT] Found ${bookings.length} stuck bookings for type: ${type}`,
      );
      return bookings;
    } catch (error) {
      this.logger.error(
        `[BOOKING_ALERT] Error fetching stuck bookings for type ${type}:`,
        error,
      );
      return [];
    }
  }

  /**
   * Verify Razorpay order status to check if payment was actually made
   */
  async verifyRazorpayOrderStatus(orderId: string) {
    try {
      const order = await this.razorpayService.fetchOrder(orderId);
      return {
        orderId: order.id,
        status: order.status,
        amount: order.amount,
        amountPaid: order.amount_paid,
        attempts: order.attempts,
      };
    } catch (error) {
      this.logger.error(
        `[BOOKING_ALERT] Error verifying Razorpay order ${orderId}:`,
        error,
      );
      return null;
    }
  }

  /**
   * Upsert a booking alert (create or update existing)
   */
  async upsertBookingAlert(data: any) {
    return this.bookingAlertRepository.upsertAlert(data);
  }

  /**
   * Get existing alert for deduplication
   */
  async getExistingAlert(bookingId: string, alertType: string) {
    const existingAlert = await this.bookingAlertRepository.getExistingAlert(bookingId, alertType);
    return existingAlert;
  }

  /**
   * Get paginated alerts for admin dashboard
   */
  async getAlertsDashboard(query: {
    page: number;
    limit: number;
    status?: string;
    severity?: string;
    alertType?: string;
    from?: string;
    to?: string;
  }) {
    return this.bookingAlertRepository.getAlertsDashboard(query);
  }

  /**
   * Get alert summary (counts by type, severity, status)
   */
  async getAlertSummary() {
    return this.bookingAlertRepository.getAlertSummary();
  }

  /**
   * Get alert by ID
   */
  async getAlertById(alertId: string) {
    return this.bookingAlertRepository.getAlertById(alertId);
  }

  /**
   * Resolve an alert
   */
  async resolveAlert(data: { alertId: string; resolvedBy: string; note?: string }) {
    return this.bookingAlertRepository.resolveAlert(
      data.alertId,
      data.resolvedBy,
      data.note,
    );
  }

  /**
   * Acknowledge an alert
   */
  async acknowledgeAlert(data: { alertId: string; acknowledgedBy: string }) {
    return this.bookingAlertRepository.acknowledgeAlert(
      data.alertId,
      data.acknowledgedBy,
    );
  }

  /**
   * Add alert notification history entry
   */
  async addAlertHistory(alertId: string, historyEntry: any) {
    return this.bookingAlertRepository.addAlertHistory(alertId, historyEntry);
  }

  /**
   * Add retry history entry
   */
  async addRetryHistory(alertId: string, retryEntry: any) {
    return this.bookingAlertRepository.addRetryHistory(alertId, retryEntry);
  }

  /**
   * Auto-resolve an alert (when system detects issue is fixed)
   */
  async autoResolveAlert(alertId: string) {
    return this.bookingAlertRepository.autoResolveAlert(alertId);
  }
}
