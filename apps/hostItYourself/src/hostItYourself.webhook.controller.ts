import { Inject, Controller, Post, Body, Logger } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import {
  RazorpaySubscriptionStatus,
  RazorpaySubscriptionPaymentStatus,
  DueStatus,
  NOTIFICATIONS_SERVICE,
  BOOKING_SERVICE,
  whatsappTemplates,
  DueTypes,
  UPIAutoPayLimit,
  UPIAutoPayExpireAt,
  UPIAutoPayFrequency,
} from '@app/common';
import { ApiTags } from '@nestjs/swagger';
import { lastValueFrom } from 'rxjs';

// import { lastValueFrom } from 'rxjs';

import { HostItYourselfWebhookService } from './hostItYourself.webhook.service';
import { HostItYourselfAdminService } from './hostItYourself.admin.service';

const V1_APIS = 'v1';
const WEBHOOK_APIS = 'webhook';

@ApiTags('WEBHOOK')
@Controller()
export class HostItYourselfWebhookController {
  private readonly logger = new Logger(HostItYourselfWebhookController.name);

  constructor(
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(BOOKING_SERVICE) private readonly bookingClient: ClientProxy,
    private readonly hostItYourselfWebhookService: HostItYourselfWebhookService,
    private readonly hostItYourselfAdminService: HostItYourselfAdminService,
  ) {}

  @Post(`${V1_APIS}/${WEBHOOK_APIS}/subscription/`)
  async subscriptionWebhookAPI(@Body() body: any) {
    try {
      const razorpaySubscriptionStatus = body.event;
      const razorpaySubscriptionId =
        body?.payload?.payment?.entity?.id || body?.payload?.token?.entity?.id;
      let paymentId = body?.payload?.payment?.entity?.id;
      let paymentData = body?.payload;
      let paymentStatus = null;

      if (body.event === 'payment_link.paid') {
        try {
          const paymentLinkEntity = body.payload.payment_link.entity;
          if (paymentLinkEntity.notes?.type === 'MANUAL_DUE_PAYMENT') {
            await this.hostItYourselfWebhookService.processManualPayment(paymentLinkEntity);
            return { status: 200, message: 'Manual payment processed' };
          }
        } catch (error) {
          console.error('Error processing manual payment webhook:', error);
          // Return success to avoid retries if it's a code error
          return { status: 200, message: 'Error processing manual payment' };
        }
      }

      try {
        if (razorpaySubscriptionStatus === 'payment.authorized') {
          const razorpaySubscriptionId = body.payload.payment.entity.id;
          const notes = body.payload.payment.entity.notes || {};
          const hostPlanSettingId = notes.hostRequestFormId;
          const isExitingUser = notes.isExitingUser;

          await this.hostItYourselfWebhookService.hostSettingByWebhookUpdate(
            razorpaySubscriptionId,
            razorpaySubscriptionStatus,
            body,
          );

          if (!hostPlanSettingId) {
            console.log(
              'Skipping webhook: Not a HostItYourself payment (missing hostRequestFormId)',
            );
            return { status: 200, message: 'Ignored non-HostItYourself payment' };
          }

          const userId = notes.userId;
          const planType = notes.planType;
          await this.hostItYourselfWebhookService.updateUserAsHost(userId, planType);

          const hostDueId = body.payload.payment.entity.notes.hostDueId;
          let hostDue;
          let plan: any = null;

          if (hostDueId) {
            hostDue = await this.hostItYourselfWebhookService.getHostDueById(hostDueId);
            // We still need the plan for later logic
            if (hostPlanSettingId) {
              plan =
                await this.hostItYourselfAdminService.getHostPlanSettingById(hostPlanSettingId);
            }
          } else {
            plan = await this.hostItYourselfAdminService.getHostPlanSettingById(hostPlanSettingId);
            const hostDueList = await this.hostItYourselfWebhookService.getLatestHostDue(plan._id);
            hostDue = hostDueList?.[0]; // Get the most recent one overall
          }

          // // Update customer data
          await this.hostItYourselfWebhookService.hostSettingCustomerUpdate(
            razorpaySubscriptionId,
            paymentData.customer_id,
            paymentData.customer || {},
          );

          // Update token and payment data
          // Set token to expire in 1 year for recurring payments (UPI autopay tokens need long validity)
          const expiresAt = new Date();
          expiresAt.setFullYear(expiresAt.getFullYear() + 1); // Token valid for 1 year

          await this.hostItYourselfWebhookService.hostSettingTokenAndPaymentUpdate(
            razorpaySubscriptionId,
            paymentData.token_id,
            paymentData.token || {},
            'recurring',
            paymentId,
            paymentData,
            paymentStatus,
            UPIAutoPayFrequency,
            body.payload.payment.entity.amount,
            '',
            expiresAt,
          );

          const host = await this.hostItYourselfWebhookService.getHost(userId);

          await this.hostItYourselfWebhookService.hostSettingHostUserUpdate(
            hostPlanSettingId,
            host._id,
          );

          await this.hostItYourselfWebhookService.updateHostId(plan?._id, host._id);

          paymentId = body.payment_id;
          paymentData = body.payload.payment.entity;
          paymentStatus = paymentData.status;

          await this.hostItYourselfWebhookService.updateHostDuePayment(
            hostDue._id,
            DueStatus.PAID,
            paymentId,
            new Date(),
            paymentData,
            paymentStatus,
          );
          if (!isExitingUser && hostDue.dueType !== DueTypes.CHANNEL_MANAGER_DUE) {
            try {
              await lastValueFrom(
                this.notificationService.send('triggerActivity', {
                  activity: 'SUBSCRIPTION_MAIL_AFTER_PAYMENTS',
                  context: {
                    toMail: hostDue.hostEmail,
                    hostName: hostDue.hostName,
                    hostPhone: hostDue.hostPhone,
                    hostEmail: hostDue?.hostEmail,
                    planType: '0% Commission + Channel Manager (Subscription)',
                  },
                }),
              );
            } catch (error) {
              // ignore notification errors
            }
          }

          if (isExitingUser && hostDue.dueType !== DueTypes.CHANNEL_MANAGER_DUE) {
            try {
              await lastValueFrom(
                this.notificationService.send('triggerActivity', {
                  activity: 'EXITING_USER_SUBSCRIPTION_AFTER_PAYMENT',
                  context: {
                    toMail: hostDue.hostEmail,
                    hostName: hostDue.hostName,
                    totalAmount: hostDue.totalAmount,
                    billingDate: hostDue.billDate,
                  },
                }),
              );

              // Log autopay success payment
              await this.hostItYourselfAdminService.addPaymentLogToDue(hostDue._id, {
                timestamp: new Date(),
                status: 'autopay_success',
                paymentId: paymentId,
                paymentMethod: 'razorpay_autopay',
                amount: body.payload.payment.entity.amount / 100,
                transactionId: body.payload.payment.entity.order_id,
                gatewayResponse: paymentData,
                notes: 'Autopay successful for existing user',
              });

              // Log notification
              await this.hostItYourselfAdminService.addNotificationLogToDue(hostDue._id, {
                timestamp: new Date(),
                type: 'email',
                channel: 'payment_success',
                recipient: hostDue.hostEmail,
                status: 'sent',
                templateName: 'EXITING_USER_SUBSCRIPTION_AFTER_PAYMENT',
                content: {
                  totalAmount: hostDue.totalAmount,
                  billingDate: hostDue.billDate,
                },
              });
            } catch (error) {
              // Log failed notification
              await this.hostItYourselfAdminService.addNotificationLogToDue(hostDue._id, {
                timestamp: new Date(),
                type: 'email',
                channel: 'payment_success',
                recipient: hostDue.hostEmail,
                status: 'failed',
                errorMessage: error.message,
              });
            }
          }

          // ── Analytics: Fire Subscribe event via TCP (fire-and-forget) ──
          try {
            const subscriptionAmount = (body.payload.payment.entity.amount || 0) / 100;
            this.bookingClient.emit('analytics.track', {
              event_name: 'Subscribe',
              event_id: `evt_sub_${paymentId}_${Date.now()}`,
              event_time: Math.floor(Date.now() / 1000),
              action_source: 'website',
              params: {
                value: subscriptionAmount,
                currency: body.payload.payment.entity.currency || 'INR',
                content_category: 'subscription',
                content_name: planType || 'Host Subscription',
                transaction_id: paymentId,
                items: [
                  {
                    item_id: hostPlanSettingId,
                    item_name: planType || 'Host Subscription',
                    item_category: 'subscription',
                    item_brand: 'HomeyHuts',
                    price: subscriptionAmount,
                    quantity: 1,
                  },
                ],
              },
              user_data: {
                email: hostDue?.hostEmail,
                phone: hostDue?.hostPhone,
                first_name: hostDue?.hostName,
                external_id: String(userId || ''),
                country: 'in',
              },
              ga4_client_id: userId ? `server.${userId}` : undefined,
            });
          } catch (analyticsError) {
            // Never block webhook for analytics
            this.logger.warn(`Analytics emit failed (non-blocking): ${analyticsError?.message}`);
          }
        }
      } catch (error) {
        // ignore payment.authorized handling errors
      }

      if (razorpaySubscriptionStatus === RazorpaySubscriptionStatus.CHARGED) {
        try {
          const hostDue =
            await this.hostItYourselfWebhookService.getLatestHostDueByRazorpaySubscriptionId(
              razorpaySubscriptionId,
            );
          await this.hostItYourselfWebhookService.updateHostDuePayment(
            hostDue._id,
            DueStatus.PAID,
            paymentId,
            new Date(),
            paymentData,
            paymentStatus,
          );
        } catch (error) {
          // ignore charged status errors
        }
        return {
          status: 200,
          message: 'Webhook received successfully',
        };
      }
      if (razorpaySubscriptionStatus === 'token.confirmed') {
        try {
          const tokenEntity = body?.payload?.token?.entity || {};
          const tokenId = tokenEntity?.id;
          const tokenData = tokenEntity || {};
          const hostPlanSettingId = body?.payload?.payment?.entity?.notes?.hostRequestFormId;

          let plan: any = null;
          if (hostPlanSettingId) {
            plan = await this.hostItYourselfAdminService.getHostPlanSettingById(hostPlanSettingId);
          }

          // Set token to expire in 1 year for recurring payments (UPI autopay tokens need long validity)
          const expiresAt = new Date();
          expiresAt.setFullYear(expiresAt.getFullYear() + 1); // Token valid for 1 year

          await this.hostItYourselfWebhookService.hostSettingTokenAndPaymentUpdate(
            razorpaySubscriptionId,
            tokenId,
            tokenData,
            'recurring',
            undefined,
            undefined,
            undefined,
            UPIAutoPayFrequency,
            undefined,
            '',
            expiresAt,
          );
        } catch (error) {
          // ignore to keep webhook idempotent
        }
        return {
          status: 200,
          message: 'Webhook received successfully',
        };
      }

      // Handle payment failure scenarios
      if (
        razorpaySubscriptionStatus === 'payment.authorization_failed' ||
        razorpaySubscriptionStatus === 'payment.failed'
      ) {
        try {
          const p = body?.payload?.payment?.entity || {};
          const errorMessage = p?.error_description || p?.notes?.error || 'Payment failed';
          await this.hostItYourselfWebhookService.hostSettingTokenAndPaymentUpdate(
            p?.id || razorpaySubscriptionId,
            undefined as any,
            {},
            'recurring',
            p?.id,
            p,
            p?.status || 'failed',
            '',
            p?.amount,
            errorMessage,
          );
        } catch (error) {
          // ignore errors to not fail webhook
        }
        return {
          status: 200,
          message: 'Webhook received successfully',
        };
      }

      // Handle token failure/cancel scenarios
      if (
        razorpaySubscriptionStatus === 'token.failed' ||
        razorpaySubscriptionStatus === 'token.cancelled'
      ) {
        try {
          const t = body?.payload?.token?.entity || {};
          const errorMessage = t?.error_description || 'Token operation failed';
          await this.hostItYourselfWebhookService.hostSettingTokenAndPaymentUpdate(
            razorpaySubscriptionId,
            t?.id,
            t,
            'recurring',
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            errorMessage,
          );
        } catch (error) {
          // ignore to keep webhook idempotent
        }
        return {
          status: 200,
          message: 'Webhook received successfully',
        };
      }

      // Handle other payment statuses
      if (
        razorpaySubscriptionStatus === 'payment.refunded' ||
        razorpaySubscriptionStatus === 'payment.captured' ||
        razorpaySubscriptionStatus === 'payment.pending'
      ) {
        try {
          const p = body?.payload?.payment?.entity || {};
          await this.hostItYourselfWebhookService.hostSettingTokenAndPaymentUpdate(
            p?.id || razorpaySubscriptionId,
            undefined as any,
            {},
            'recurring',
            p?.id,
            p,
            p?.status,
            '',
            p?.amount,
            '',
          );
        } catch (error) {
          // ignore to keep webhook idempotent
        }
        return {
          status: 200,
          message: 'Webhook received successfully',
        };
      }

      // Handle downtime statuses
      if (
        razorpaySubscriptionStatus === RazorpaySubscriptionPaymentStatus.DOWNTIME_STARTED ||
        razorpaySubscriptionStatus === RazorpaySubscriptionPaymentStatus.DOWNTIME_RESOLVED ||
        razorpaySubscriptionStatus === RazorpaySubscriptionPaymentStatus.DOWNTIME_UPDATED ||
        razorpaySubscriptionStatus === 'downtime.started' ||
        razorpaySubscriptionStatus === 'downtime.resolved' ||
        razorpaySubscriptionStatus === 'downtime.updated'
      ) {
        try {
          const p = body?.payload?.payment?.entity || {};
          // await this.hostItYourselfWebhookService.hostSettingTokenAndPaymentUpdate(
          //   p?.id || razorpaySubscriptionId,
          //   undefined as any,
          //   {},
          //   'recurring',
          //   p?.id,
          //   p,
          //   p?.status || razorpaySubscriptionStatus,
          //   '',
          //   p?.amount,
          //   `Downtime event: ${razorpaySubscriptionStatus}`,
          // );
        } catch (error) {
          // ignore to keep webhook idempotent
        }
        return {
          status: 200,
          message: 'Webhook received successfully',
        };
      }

      // Handle subscription status changes
      if (
        razorpaySubscriptionStatus === RazorpaySubscriptionStatus.PAUSED ||
        razorpaySubscriptionStatus === RazorpaySubscriptionStatus.CANCELLED ||
        razorpaySubscriptionStatus === RazorpaySubscriptionStatus.COMPLETED ||
        razorpaySubscriptionStatus === RazorpaySubscriptionStatus.HALTED ||
        razorpaySubscriptionStatus === RazorpaySubscriptionStatus.UPDATED ||
        razorpaySubscriptionStatus === RazorpaySubscriptionStatus.PENDING ||
        razorpaySubscriptionStatus === RazorpaySubscriptionStatus.ACTIVATED ||
        razorpaySubscriptionStatus === RazorpaySubscriptionStatus.AUTHENTICATED ||
        razorpaySubscriptionStatus === RazorpaySubscriptionStatus.CREATED ||
        razorpaySubscriptionStatus === RazorpaySubscriptionStatus.RESUMED
      ) {
        try {
          // You can add specific handling logic here if needed
        } catch (error) {
          // ignore to keep webhook idempotent
        }
        return {
          status: 200,
          message: 'Webhook received successfully',
        };
      }

      // Default return for any other unhandled status
      // Always return success to prevent Razorpay retries
      return {
        status: 200,
        message: 'Webhook received successfully',
      };
    } catch (error) {
      // Always return success even on error to prevent Razorpay retries
      return {
        status: 200,
        message: 'Webhook received successfully',
      };
    }
  }
}
