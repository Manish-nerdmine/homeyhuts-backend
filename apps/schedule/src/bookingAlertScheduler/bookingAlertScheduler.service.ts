import { Injectable, Inject, Logger } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { Cron, CronExpression } from '@nestjs/schedule';
import { lastValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import {
  BOOKING_SERVICE,
  PROPERTY_SERVICE,
  NOTIFICATIONS_SERVICE,
  whatsappTemplates
} from '@app/common';

@Injectable()
export class BookingAlertSchedulerService {
  private readonly logger = new Logger(BookingAlertSchedulerService.name);

  constructor(
    @Inject(BOOKING_SERVICE) private readonly bookingService: ClientProxy,
    @Inject(PROPERTY_SERVICE) private readonly propertyService: ClientProxy,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Runs every 5 minutes to detect stuck/failed bookings
   */
  @Cron(CronExpression.EVERY_10_SECONDS)
  async checkBookingFailures(): Promise<void> {
    this.logger.log(`[${new Date().toISOString()}] [BOOKING_ALERT] Starting booking failure check...`);

    try {
      await Promise.allSettled([
        this.checkPaymentTimeouts(),
        this.checkMissedWebhooks(),
        this.checkStatusNotUpdated(),
        this.checkDatesNotBlocked(),
        this.checkNotificationsFailed(),
        this.checkRefundNotInitiated(),
        this.checkChannelSyncFailed(),
        this.checkOrderIdMissing(),
      ]);

      this.logger.log(`[${new Date().toISOString()}] [BOOKING_ALERT] Booking failure check complete`);
    } catch (error) {
      this.logger.error(`[${new Date().toISOString()}] [BOOKING_ALERT] Error in booking failure check:`, error);
    }
  }

  /**
   * Scenario 1: Order created but no payment within 10 minutes
   */
  private async checkPaymentTimeouts(): Promise<void> {
    try {
      const timeoutMinutes = parseInt(this.configService.get('PAYMENT_TIMEOUT_MINUTES', '10'));
      const stuckBookings = await lastValueFrom(
        this.bookingService.send('getStuckBookings', {
          type: 'PAYMENT_TIMEOUT',
          timeoutMinutes,
          maxAgeHours: 1,
        }),
      );
      console.log('PAYMENT_TIMEOUT stuck bookings:', stuckBookings);

      const paymentTimeoutEmail = this.configService.get('PAYMENT_TIMEOUT_ALERT_EMAIL');

      for (const booking of stuckBookings) {
        await this.createAndSendAlert(booking, 'PAYMENT_TIMEOUT', 'MEDIUM', undefined, paymentTimeoutEmail);
      }
    } catch (error) {
      this.logger.error('[BOOKING_ALERT] checkPaymentTimeouts failed:', error?.message);
    }
  }

  /**
   * Scenario 2: Payment done but webhook not received
   * Cross-checks with Razorpay API
   */
  private async checkMissedWebhooks(): Promise<void> {
    try {
      const timeoutMinutes = parseInt(this.configService.get('WEBHOOK_TIMEOUT_MINUTES', '15'));
      const stuckBookings = await lastValueFrom(
        this.bookingService.send('getStuckBookings', {
          type: 'WEBHOOK_NOT_RECEIVED',
          timeoutMinutes,
          maxAgeHours: 2,
        }),
      );

      for (const booking of stuckBookings) {
        // Verify with Razorpay if payment was actually made
        if (booking.bookingData?.id) {
          const razorpayStatus = await lastValueFrom(
            this.bookingService.send('verifyRazorpayOrderStatus', {
              orderId: booking.bookingData.id,
            }),
          );

          if (razorpayStatus?.status === 'paid') {
            // CRITICAL: Payment was made but webhook missed
            await this.createAndSendAlert(
              booking,
              'WEBHOOK_NOT_RECEIVED',
              'CRITICAL',
              { razorpayVerification: razorpayStatus },
            );
          }
        }
      }
    } catch (error) {
      this.logger.error('[BOOKING_ALERT] checkMissedWebhooks failed:', error?.message);
    }
  }

  /**
   * Scenario 3: Webhook received but status not updated to SUCCESS
   */
  private async checkStatusNotUpdated(): Promise<void> {
    try {
      const timeoutMinutes = parseInt(this.configService.get('STATUS_UPDATE_TIMEOUT_MINUTES', '5'));
      const stuckBookings = await lastValueFrom(
        this.bookingService.send('getStuckBookings', {
          type: 'STATUS_NOT_UPDATED',
          timeoutMinutes,
          maxAgeHours: 2,
        }),
      );

      for (const booking of stuckBookings) {
        await this.createAndSendAlert(booking, 'STATUS_NOT_UPDATED', 'CRITICAL');
      }
    } catch (error) {
      this.logger.error('[BOOKING_ALERT] checkStatusNotUpdated failed:', error?.message);
    }
  }

  /**
   * Scenario 4: Booking success but dates not blocked
   */
  private async checkDatesNotBlocked(): Promise<void> {
    try {
      const timeoutMinutes = parseInt(this.configService.get('BLOCK_DATE_TIMEOUT_MINUTES', '10'));
      const stuckBookings = await lastValueFrom(
        this.bookingService.send('getStuckBookings', {
          type: 'DATES_NOT_BLOCKED',
          timeoutMinutes,
          maxAgeHours: 2,
        }),
      );

      for (const booking of stuckBookings) {
        // Cross-verify with property service that dates are actually not blocked
        try {
          const blockExists = await lastValueFrom(
            this.propertyService.send('checkBlockDateExists', {
              propertyId: booking.propertyId,
              startDate: booking.checkInDate,
              endDate: booking.checkOutDate,
              bookingId: booking._id,
            }),
          );

          if (!blockExists) {
            await this.createAndSendAlert(booking, 'DATES_NOT_BLOCKED', 'CRITICAL');

            // Auto-retry: attempt to block dates
            await this.retryBlockDates(booking);
          }
        } catch (verifyError) {
          // If property service is unreachable, still raise alert
          this.logger.error(`[BOOKING_ALERT] Could not verify block dates for booking ${booking._id}:`, verifyError?.message);
          await this.createAndSendAlert(booking, 'DATES_NOT_BLOCKED', 'CRITICAL');
        }
      }
    } catch (error) {
      this.logger.error('[BOOKING_ALERT] checkDatesNotBlocked failed:', error?.message);
    }
  }

  /**
   * Scenario 5: Notifications not sent
   */
  private async checkNotificationsFailed(): Promise<void> {
    try {
      const timeoutMinutes = parseInt(this.configService.get('NOTIFICATION_TIMEOUT_MINUTES', '15'));
      const stuckBookings = await lastValueFrom(
        this.bookingService.send('getStuckBookings', {
          type: 'NOTIFICATIONS_FAILED',
          timeoutMinutes,
          maxAgeHours: 2,
        }),
      );

      for (const booking of stuckBookings) {
        await this.createAndSendAlert(booking, 'NOTIFICATIONS_FAILED', 'MEDIUM');
      }
    } catch (error) {
      this.logger.error('[BOOKING_ALERT] checkNotificationsFailed failed:', error?.message);
    }
  }

  /**
   * Scenario 6: Payment received but refund not initiated on overlap
   */
  private async checkRefundNotInitiated(): Promise<void> {
    try {
      const timeoutMinutes = parseInt(this.configService.get('REFUND_TIMEOUT_MINUTES', '10'));
      const stuckBookings = await lastValueFrom(
        this.bookingService.send('getStuckBookings', {
          type: 'REFUND_NOT_INITIATED',
          timeoutMinutes,
          maxAgeHours: 2,
        }),
      );

      for (const booking of stuckBookings) {
        await this.createAndSendAlert(booking, 'REFUND_NOT_INITIATED', 'CRITICAL');
      }
    } catch (error) {
      this.logger.error('[BOOKING_ALERT] checkRefundNotInitiated failed:', error?.message);
    }
  }

  /**
   * Scenario 7: Channel manager not synced
   */
  private async checkChannelSyncFailed(): Promise<void> {
    try {
      const timeoutMinutes = parseInt(this.configService.get('CHANNEL_SYNC_TIMEOUT_MINUTES', '15'));
      const stuckBookings = await lastValueFrom(
        this.bookingService.send('getStuckBookings', {
          type: 'CHANNEL_SYNC_FAILED',
          timeoutMinutes,
          maxAgeHours: 2,
        }),
      );

      for (const booking of stuckBookings) {
        await this.createAndSendAlert(booking, 'CHANNEL_SYNC_FAILED', 'HIGH');
      }
    } catch (error) {
      this.logger.error('[BOOKING_ALERT] checkChannelSyncFailed failed:', error?.message);
    }
  }

  /**
   * Scenario 8: Booking created but Razorpay order ID was never generated (technical error)
   */
  private async checkOrderIdMissing(): Promise<void> {
    try {
      const timeoutMinutes = parseInt(this.configService.get('ORDER_ID_MISSING_TIMEOUT_MINUTES', '5'));
      const stuckBookings = await lastValueFrom(
        this.bookingService.send('getStuckBookings', {
          type: 'ORDER_ID_MISSING',
          timeoutMinutes,
          maxAgeHours: 2,
        }),
      );

      for (const booking of stuckBookings) {
        await this.createAndSendAlert(booking, 'ORDER_ID_MISSING', 'CRITICAL');
      }
    } catch (error) {
      this.logger.error('[BOOKING_ALERT] checkOrderIdMissing failed:', error?.message);
    }
  }

  /**
   * Core method: Create alert record + send notifications to admin
   */
  private async createAndSendAlert(
    booking: any,
    alertType: string,
    severity: string,
    extra?: Record<string, any>,
    extraEmail?: string,
  ): Promise<void> {
    try {
      console.log(`[BOOKING_ALERT] Creating alert for booking ${booking._id} — Type: ${alertType}, Severity: ${severity}`);
      // 1. Check deduplication
      const existingAlert = await lastValueFrom(
        this.bookingService.send('getExistingAlert', {
          bookingId: booking._id,
          alertType,
        }),
      );

      const maxAlerts = parseInt(this.configService.get('MAX_ALERTS_PER_BOOKING', '3'));
      const cooldownMinutes = parseInt(this.configService.get('ALERT_COOLDOWN_MINUTES', '30'));
      console.log(`[BOOKING_ALERT] Max alerts: ${maxAlerts}, Cooldown minutes: ${cooldownMinutes}`);

      if (existingAlert && existingAlert.alertCount >= maxAlerts) {
        return; // Max alerts reached
      }
      console.log(`[BOOKING_ALERT] Existing alert count: ${existingAlert?.alertCount || 0}`);

      if (
        existingAlert &&
        Date.now() - new Date(existingAlert.updatedAt).getTime() < cooldownMinutes * 60 * 1000
      ) {
        return; // Cooldown period not elapsed
      }

      // 2. Get property details for context
      let propertyName = '';
      try {
        const propertyDetail = await lastValueFrom(
          this.propertyService.send('getPropertySerialId', booking.propertyId),
        );
        propertyName = propertyDetail?.title || '';
      } catch (err) {
        this.logger.warn(`[BOOKING_ALERT] Could not fetch property details for ${booking.propertyId}`);
      }

      // 3. Create / update alert record
      const description = this.getAlertDescription(alertType, booking);
      const alert = await lastValueFrom(
        this.bookingService.send('upsertBookingAlert', {
          bookingId: booking._id,
          formattedBookingId: booking.formattedBookingId,
          alertType,
          severity,
          description,
          bookingSnapshot: {
            bookingStatus: booking.bookingStatus,
            paymentStatus: booking.paymentStatus,
            paymentId: booking.paymentId,
            createdAt: booking.createdAt,
            bookingType: booking.bookingType,
            checkInDate: booking.checkInDate,
            checkOutDate: booking.checkOutDate,
          },
          propertyId: booking.propertyId,
          propertyName,
          guestName: booking.bookingContactDetail
            ? `${booking.bookingContactDetail.firstName || ''} ${booking.bookingContactDetail.lastName || ''}`.trim()
            : '',
          guestPhone: booking.bookingContactDetail?.phone,
          guestEmail: booking.bookingContactDetail?.email,
          userId: booking.userId,
          ...extra,
        }),
      );

      // 4. Send Email Alert to Admin
      try {
        const adminEmail = this.configService.get('ADMIN_ALERT_EMAIL', 'alerts@homeyhuts.com');
        const dashboardUrl = this.configService.get('ADMIN_DASHBOARD_URL', 'https://admin.homeyhuts.com');
        console.log(`[BOOKING_ALERT] Sending email to ${adminEmail} for booking ${booking.formattedBookingId || booking._id}`);

        await lastValueFrom(
          this.notificationService.send('triggerActivity', {
            activity: 'BOOKING_FAILURE_ALERT',
            context: {
              toMail: adminEmail,
              subject: `🚨 [${severity}] Booking Alert: ${alertType} — ${booking.formattedBookingId || booking._id}`,
              alertType,
              severity,
              bookingId: booking.formattedBookingId || booking._id,
              propertyName,
              guestName: booking.bookingContactDetail
                ? `${booking.bookingContactDetail.firstName || ''} ${booking.bookingContactDetail.lastName || ''}`.trim()
                : '',
              guestPhone: booking.bookingContactDetail?.phone || 'N/A',
              checkInDate: booking.checkInDate,
              checkOutDate: booking.checkOutDate,
              description,
              currentStatus: booking.bookingStatus,
              paymentStatus: booking.paymentStatus || 'N/A',
              createdAt: booking.createdAt,
              dashboardLink: `${dashboardUrl}/alerts/${alert?._id}`,
              alertTime: new Date().toISOString(),
            },
          }),
        );

        this.logger.log(`[BOOKING_ALERT] Email sent for ${alertType} — Booking: ${booking.formattedBookingId || booking._id}`);

        // Send to additional email if provided (e.g. PAYMENT_TIMEOUT_ALERT_EMAIL)
        if (extraEmail) {
          await lastValueFrom(
            this.notificationService.send('triggerActivity', {
              activity: 'BOOKING_FAILURE_ALERT',
              context: {
                toMail: extraEmail,
                subject: `🚨 [${severity}] Booking Alert: ${alertType} — ${booking.formattedBookingId || booking._id}`,
                alertType,
                severity,
                bookingId: booking.formattedBookingId || booking._id,
                propertyName,
                guestName: booking.bookingContactDetail
                  ? `${booking.bookingContactDetail.firstName || ''} ${booking.bookingContactDetail.lastName || ''}`.trim()
                  : '',
                guestPhone: booking.bookingContactDetail?.phone || 'N/A',
                checkInDate: booking.checkInDate,
                checkOutDate: booking.checkOutDate,
                description,
                currentStatus: booking.bookingStatus,
                paymentStatus: booking.paymentStatus || 'N/A',
                createdAt: booking.createdAt,
                dashboardLink: `${dashboardUrl}/alerts/${alert?._id}`,
                alertTime: new Date().toISOString(),
              },
            }),
          ).catch((err) => {
            this.logger.error(`[BOOKING_ALERT] Extra email to ${extraEmail} failed for ${alertType} — Booking: ${booking._id}:`, err?.message);
          });
          this.logger.log(`[BOOKING_ALERT] Extra email sent to ${extraEmail} for ${alertType} — Booking: ${booking.formattedBookingId || booking._id}`);
        }

        if (alert?._id) {
          await lastValueFrom(
            this.bookingService.send('addAlertHistory', {
              alertId: String(alert._id),
              historyEntry: {
                timestamp: new Date(),
                channel: 'email',
                recipient: adminEmail,
                status: 'SENT',
              },
            }),
          ).catch(() => {});
        }
      } catch (err) {
        this.logger.error(`[BOOKING_ALERT] Email send failed for booking ${booking._id}:`, err?.message);

        if (alert?._id) {
          await lastValueFrom(
            this.bookingService.send('addAlertHistory', {
              alertId: String(alert._id),
              historyEntry: {
                timestamp: new Date(),
                channel: 'email',
                recipient: this.configService.get('ADMIN_ALERT_EMAIL', 'alerts@homeyhuts.com'),
                status: 'FAILED',
                error: err?.message,
              },
            }),
          ).catch(() => {});
        }
      }

    } catch (error) {
      this.logger.error(
        `[BOOKING_ALERT] createAndSendAlert failed for booking ${booking?._id}, type ${alertType}:`,
        error?.message,
      );
    }
  }

  /**
   * Auto-retry: attempt to block dates for a booking
   */
  private async retryBlockDates(booking: any): Promise<void> {
    const maxRetries = parseInt(this.configService.get('MAX_AUTO_RETRIES', '3'));

    try {
      // Check retry count from existing alert
      const existingAlert = await lastValueFrom(
        this.bookingService.send('getExistingAlert', {
          bookingId: booking._id,
          alertType: 'DATES_NOT_BLOCKED',
        }),
      );

      if (existingAlert && existingAlert.retryCount >= maxRetries) {
        this.logger.warn(`[BOOKING_ALERT] Max retries reached for block dates — Booking: ${booking._id}`);
        return;
      }

      const result = await lastValueFrom(
        this.propertyService.send('blockBookingDate', {
          propertyId: booking.propertyId,
          checkInDate: booking.checkInDate,
          checkOutDate: booking.checkOutDate,
          bookingId: booking._id,
          blockType: 'BOOKING',
        }),
      );

      if (result) {
        this.logger.log(`[BOOKING_ALERT] Auto-retry block dates SUCCEEDED — Booking: ${booking._id}`);
      }
    } catch (error) {
      this.logger.error(`[BOOKING_ALERT] Auto-retry block dates FAILED — Booking: ${booking._id}:`, error?.message);
    }
  }

  /**
   * Get human-readable alert descriptions
   */
  private getAlertDescription(alertType: string, booking: any): string {
    const id = booking.formattedBookingId || booking._id;

    const descriptions: Record<string, string> = {
      PAYMENT_TIMEOUT: `Booking ${id} — Razorpay order created but no payment received within timeout. Guest may have abandoned checkout.`,
      WEBHOOK_NOT_RECEIVED: `CRITICAL: Booking ${id} — Payment was completed on Razorpay but webhook was never received. Guest has been charged but booking is not confirmed.`,
      STATUS_NOT_UPDATED: `CRITICAL: Booking ${id} — Webhook received and payment data exists, but booking status was not updated to success. Possible code error in webhook processing.`,
      DATES_NOT_BLOCKED: `CRITICAL: Booking ${id} — Booking is marked as success but dates are NOT blocked on property. Risk of DOUBLE BOOKING.`,
      NOTIFICATIONS_FAILED: `Booking ${id} — Booking confirmed but confirmation notifications (email/WhatsApp) were not sent to guest/host.`,
      REFUND_NOT_INITIATED: `CRITICAL: Booking ${id} — Payment was received but block date had overlap. Refund was NOT initiated. Guest money is stuck.`,
      CHANNEL_SYNC_FAILED: `Booking ${id} — Booking confirmed but channel manager (Channex) sync failed. Risk of OTA overbooking.`,
      ORDER_ID_MISSING: `CRITICAL: Booking ${id} — Booking record was created but the Razorpay order was never generated (bookingData is missing or has no orderId). This is a technical failure during order creation. Guest cannot proceed to payment.`,
    };

    return descriptions[alertType] || `Unknown alert for booking ${id}`;
  }
}
