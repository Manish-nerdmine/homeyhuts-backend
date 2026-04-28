import { Injectable, Inject } from '@nestjs/common';
import { CronJobInstanceRepository } from './schedule.repository';
import { ClientProxy } from '@nestjs/microservices';
import { CronExpression, Cron } from '@nestjs/schedule';
import {
  CrontEventType,
  NOTIFICATIONS_SERVICE,
  PROPERTY_SERVICE,
  BOOKING_SERVICE,
  UPIAutoPayFrequency,
  UPIAutoPayPaymentMethod,
  DueStatus,
  TRIAL_AUTO_SUBSCRIPTION_DAYS_BEFORE,
  RazorpaySubscriptionStatus,
  AUTH_SERVICE,
  DueTypes,
} from '@app/common';
import { lastValueFrom } from 'rxjs';
import { SubscriptionPlanRepository } from '@app/common/repositories/hostItYourself/subscriptionPlan.repository';
import { HostPlanSettingRepository } from '@app/common/repositories/hostItYourself/hostPlanSetting.repository';
import { HostDueRepository } from '@app/common/repositories/hostItYourself/hostDue.repository';
import { HostInvoiceAndReceiptCounterRepository } from '@app/common/repositories/hostItYourself/hostInvoiceAndReceiptCounter.repository';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';
import { Types } from 'mongoose';

@Injectable()
export class ScheduleService {
  constructor(
    private readonly cronJobInstanceRepository: CronJobInstanceRepository,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(PROPERTY_SERVICE) private readonly propertyService: ClientProxy,
    @Inject(BOOKING_SERVICE) private readonly bookingService: ClientProxy,
    @Inject(AUTH_SERVICE) private readonly authService: ClientProxy,
    private readonly hostPlanSettingRepository: HostPlanSettingRepository,
    private readonly hostDueRepository: HostDueRepository,
    private readonly subscriptionPlanRepository: SubscriptionPlanRepository,
    private readonly hostInvoiceAndReceiptCounterRepository: HostInvoiceAndReceiptCounterRepository,
    private readonly razorpayService: RazorpayService,
  ) { }

  async addCronJobs(data: any) {
    return await this.cronJobInstanceRepository.addCronJobs({
      jobName: CrontEventType.NOTIFICATION_SERVICE_SYNC,
      jobStatus: 'pending',
      meta_data: data.data,
      scheduleAt: new Date(data.data.scheduledDateTime),
    });
  }

  async addNotifications(element: any): Promise<void> {
    await this.cronJobInstanceRepository.updateJobStatus({
      _id: element._id,
      jobStatus: 'InProgress',
    });

    switch (element.jobName) {
      case 'sync.notification.service':
        try {
          const scheduleMils = this.notificationService.send('triggerActivity', {
            activity: element.meta_data.activity,
            context: element.meta_data.context,
          });
          await lastValueFrom(scheduleMils);
        } catch (error) {
          console.log('error', error);
        }
        await this.cronJobInstanceRepository.updateJobStatus({
          _id: element._id, // Changed _id to id for consistency
          jobstatus: 'completed',
        });
        break;
      // Add other cases if needed
    }
  }

  async addPropertyCronJobs(data: any, element: any) {
    if (data?.bookingId) {
      const bookingInfo = await lastValueFrom(
        this.bookingService.send('getBookingDetailsByBooking', data?.bookingId),
      );
      if (bookingInfo || bookingInfo.length > 0) {
        if (bookingInfo?.ConfirmationPipeline[0].requestStatus === 'PENDING') {
          const sendData = {
            propertyId: data.propertyId,
            checkInDate: data.checkInDate,
            checkOutDate: data.checkOutDate,
            bookingId: data.bookingId,
          };

          try {
            await lastValueFrom(this.bookingService.send('bookingRequestExpired', sendData));
          } catch (error) {
            console.log('error', error);
          }
        }
        await this.cronJobInstanceRepository.updateJobStatus({
          _id: element._id, // Changed _id to id for consistency
          jobstatus: 'completed',
        });
      }
      console.log('changes');
    }
  }

  notificationsArray(array: any[], chunkSize: number) {
    const notifications = [];
    for (let i = 0; i < array.length; i += chunkSize) {
      notifications.push(array.slice(i, i + chunkSize));
    }
    return notifications;
  }



  /**
   * Cron job to create recurring monthly dues 7 days before the due date
   * Runs daily at midnight to check if any hosts need a new monthly bill
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async createRecurringMonthlyDues(): Promise<void> {
    console.log('createRecurringMonthlyDues');
    try {
      const today = new Date();
      const cutoff = new Date(today);
      cutoff.setDate(cutoff.getDate() + 7);

      let successCount = 0;
      let skipCount = 0;
      let errorCount = 0;

      // ── STEP 1: Existing hosts needing next-cycle billing ─────────────────
      const hostsDue = await this.hostDueRepository.getHostsNeedingBilling(cutoff);
      console.log(`Found ${hostsDue.length} existing hosts needing billing`);

      // ── STEP 2: All active plan settings ──────────────────────────────────
      const allActivePlanSettings = await this.hostPlanSettingRepository.getActiveHostsForRecurringBilling();

      // ✅ Filter null hosts before building the map
      const planSettingMap = new Map(
        allActivePlanSettings
          .filter(ps => ps.host != null)
          .map(ps => [ps.host.toString(), ps])
      );

      // ── STEP 3: New hosts — active plan but ZERO due records ──────────────
      const hostsWithAnyDue = new Set(
        hostsDue
          .filter(h => h.host != null)
          .map(h => h.host.toString())
      );

      const hostsWithExistingDues = await this.hostDueRepository.getHostIdsWithAnyDue(
        allActivePlanSettings.filter(ps => ps.host != null).map(ps => ps.host)
      );
      const hostsWithExistingDuesSet = new Set([
        ...hostsWithAnyDue,
        ...hostsWithExistingDues.map(id => id.toString()),
      ]);

      // ✅ Filter null hosts before processing
      const newPaidHosts = allActivePlanSettings.filter(ps =>
        ps.host != null &&
        !ps.isTrialPeriod &&
        !hostsWithExistingDuesSet.has(ps.host.toString())
      );
      console.log(`Found ${newPaidHosts.length} new paid hosts needing first due`);

      // ── STEP 4: Process existing hosts ───────────────────────────────────
      for (const item of hostsDue) {
        // ✅ Skip entries with null/undefined host
        if (!item?.host) {
          console.warn(`Skipping hostDue entry with null host — latestDueToDate: ${item?.latestDueToDate}`);
          skipCount++;
          continue;
        }

        const planSetting = planSettingMap.get(item.host.toString());
        if (!planSetting || planSetting.isTrialPeriod) {
          skipCount++;
          continue;
        }

        const result = await this.processBillingForHost(
          planSetting, new Date(item.latestDueToDate), cutoff, true
        );
        successCount += result.created;
        if (result.created === 0) skipCount++;
        errorCount += result.errors;
      }

      // ── STEP 5: Process new paid hosts ───────────────────────────────────
      for (const planSetting of newPaidHosts) {
        const result = await this.processBillingForHost(
          planSetting, new Date(planSetting.startDate), cutoff, false
        );
        successCount += result.created;
        if (result.created === 0) skipCount++;
        errorCount += result.errors;
      }

      console.log(`Monthly billing complete. Created: ${successCount}, Skipped: ${skipCount}, Errors: ${errorCount}`);
    } catch (error) {
      console.error('Monthly recurring due creation job error:', error);
    }
  }

  /**
   * Public test method — runs billing for a single host by ID.
   * Useful for testing without waiting for the cron.
   */
  async testBillingForHost(hostId: string): Promise<{ created: number; errors: number }> {
    const today = new Date();
    const cutoff = new Date(today);
    cutoff.setDate(cutoff.getDate() + 7);

    const { Types } = require('mongoose');
    const hostObjectId = new Types.ObjectId(hostId);

    // Get the planSetting for this host
    const allActive = await this.hostPlanSettingRepository.getActiveHostsForRecurringBilling();
    const planSetting = allActive.find(ps => ps.host?.toString() === hostId);

    if (!planSetting) {
      console.log(`No active planSetting found for host ${hostId}`);
      return { created: 0, errors: 1 };
    }

    // Determine cycle start from latest due
    const lastDue = await this.hostDueRepository.getLatestDueByHost(hostObjectId);
    const cycleStart = lastDue ? new Date(lastDue.dueToDate) : new Date(planSetting.startDate);

    console.log(`Test billing for host ${hostId} — cycleStart: ${cycleStart.toDateString()}, cutoff: ${cutoff.toDateString()}`);
    return await this.processBillingForHost(planSetting, cycleStart, cutoff, false);
  }

  private async processBillingForHost(
    planSetting: any,
    cycleStart: Date,
    cutoff: Date,
    skipFirstCycleCheck: boolean, // ✅ avoids redundant DB call on first iteration for existing hosts
  ): Promise<{ created: number; errors: number }> {
    let created = 0;
    let errors = 0;

    try {
      console.log(`Processing host ${planSetting.host} - cycle starts ${cycleStart.toDateString()}`);

      // ── Fetch host data & properties in parallel ──────────────────────────
      // Both calls use planSetting.host (same ObjectId) — independent, safe to run in parallel
      const [hostDataRaw] = await Promise.all([
        lastValueFrom(this.authService.send('get-host-user-with-host-id', planSetting.host)),
      ]);

      // auth returns an array of host user objects
      const host = Array.isArray(hostDataRaw) ? hostDataRaw[0] : hostDataRaw;
      console.log('Host data:', JSON.stringify(host, null, 2));
      const propertyCountData = await lastValueFrom(this.propertyService.send('getPropertyUserForPayment', host._id));
      console.log('Property count data:', JSON.stringify(propertyCountData, null, 2));

      if (!host) {
        console.log(`Host data not found for ${planSetting.host}`);
        return { created: 0, errors: 1 };
      }

      const propertyCount = propertyCountData?.totalCount || 0;
      if (propertyCount === 0) {
        console.log(`Skipping host ${planSetting.host} - no active properties`);
        return { created: 0, errors: 0 };
      }

      // ── Subscription plan & pricing ───────────────────────────────────────
      const subscriptionPlan = planSetting.subscriptionAsPlans?.[0];
      if (!subscriptionPlan) {
        console.log(`No subscription plan for host ${planSetting.host}`);
        return { created: 0, errors: 1 };
      }

      const subscriptionAsPlanId = typeof subscriptionPlan.subscriptionAsPlan === 'object'
        ? subscriptionPlan.subscriptionAsPlan._id
        : subscriptionPlan.subscriptionAsPlan;

      let planDetails = await this.subscriptionPlanRepository.getSubscriptionPlanByHost(subscriptionAsPlanId);

      // ── Check if plan needs to be migrated to NEW_UPDATE_PLAN ────────────
      // If plan is missing OR current plan code is 'EBP', upgrade to NEW_UPDATE_PLAN
      let shouldUpdateToNewPlan = false;
      let updateReason = '';

      if (!planDetails?.length) {
        shouldUpdateToNewPlan = true;
        updateReason = `Plan details not found for ${subscriptionAsPlanId}`;
      } else if (planDetails[0]?.code === 'EBP') {
        shouldUpdateToNewPlan = true;
        updateReason = `Current plan is EBP for ${planSetting._id}`;
      }

      console.log(`Host ${planSetting.host} — current plan code: "${planDetails?.[0]?.code}", shouldMigrate: ${shouldUpdateToNewPlan}`);

      if (shouldUpdateToNewPlan) {
        console.log(`${updateReason}, attempting migration to NEW_UPDATE_PLAN`);
        const newPlan = await this.subscriptionPlanRepository.getDefaultPlanByCode('NEW_UPDATE_PLAN');

        if (!newPlan) {
          console.log('NEW_UPDATE_PLAN not found in system');
          if (!planDetails?.length) {
            console.log(`Cannot proceed without any plan for host ${planSetting.host}, skipping`);
            return { created: 0, errors: 1 };
          }
          console.log('Falling back to existing EBP plan for billing');
        } else {
          // Migrate the host's planSetting to NEW_UPDATE_PLAN
          await this.hostPlanSettingRepository.updateHostPlanSettingSubscriptionPlan(
            planSetting._id,
            newPlan._id,
          );
          planDetails = [newPlan];
          console.log(`✅ Plan migrated to NEW_UPDATE_PLAN for host ${planSetting.host}`);
        }
      }

      if (!planDetails?.length) {
        console.log(`No usable plan for host ${planSetting.host}, skipping`);
        return { created: 0, errors: 1 };
      }


      const priceRule = planDetails[0].priceRules?.find(r =>
        propertyCount >= r.quantityFrom && propertyCount <= r.quantityTo
      );
      const baseRule = planDetails[0].priceRules[0];
      const amount = propertyCount * Number(priceRule?.amount ?? baseRule.amount);
      const tax = propertyCount * Number(priceRule?.gstAmount ?? baseRule.gstAmount);
      const totalAmount = amount;

      const customerData = {
        name: host.fullName || `${host.firstName} ${host.lastName}`,
        email: host.email,
        phone: host.mobile || host.phone,
      };

      // ── While loop: create all missing monthly dues up to cutoff ──────────
      let cyclePointer = new Date(cycleStart);
      let isFirstCycle = true;

      while (cyclePointer <= cutoff) {
        const dueFromDate = new Date(cyclePointer);
        const dueToDate = new Date(dueFromDate);
        dueToDate.setMonth(dueToDate.getMonth() + 1);
        const dueDate = new Date(dueFromDate);
        dueDate.setDate(dueDate.getDate() + 7);
        const billDate = new Date(dueFromDate);

        // ✅ Skip the DB check on the first iteration for existing hosts —
        // getHostsNeedingBilling already guaranteed no next-cycle due exists.
        // Always check on subsequent iterations (catch-up) and for new hosts.
        const shouldCheck = !isFirstCycle || !skipFirstCycleCheck;
        if (shouldCheck) {
          const existingDue = await this.hostDueRepository.checkNextCycleExists(planSetting.host, dueFromDate);
          if (existingDue) {
            console.log(`Host ${planSetting.host} - due exists from ${dueFromDate.toDateString()}, advancing`);
            cyclePointer = new Date(existingDue.dueToDate);
            isFirstCycle = false;
            continue;
          }
        }

        // ── Generate IDs in parallel ──────────────────────────────────────
        // ✅ invoice and receipt generation are independent
        const [invoiceId, receiptId] = await Promise.all([
          this.hostInvoiceAndReceiptCounterRepository.generateInvoiceNumber(),
          this.hostInvoiceAndReceiptCounterRepository.generateReceiptNumber(),
        ]);

        const createdDue = await this.hostDueRepository.createHostDue(
          planSetting.host, customerData.name, customerData.email, customerData.phone,
          DueStatus.PENDING, host.address || '',
          invoiceId, planSetting._id, DueTypes.PLAN_DUE,
          dueToDate, dueDate, dueFromDate, billDate,
          amount, tax, totalAmount, receiptId,
          0, 0, propertyCount, null,
        );

        console.log(`✅ Created due for host ${planSetting.host}: ${dueFromDate.toDateString()} → ${dueToDate.toDateString()}`);
        created++;

        // ── Fire-and-forget notifications ─────────────────────────────────
        // ✅ Do NOT await — notifications must never block billing
        this.sendDueNotifications(createdDue._id, customerData, dueDate, billDate, totalAmount, propertyCount, invoiceId);

        cyclePointer = new Date(dueToDate);
        isFirstCycle = false;
      }

      console.log(`Host ${planSetting.host} - ${created === 0 ? 'all dues up to date' : `created ${created} due(s)`}`);
    } catch (error) {
      console.error(`Error processing billing for host ${planSetting.host}:`, error);
      errors++;
    }

    return { created, errors };
  }

  // ✅ Extracted notification logic — keeps processBillingForHost clean
  private sendDueNotifications(
    dueId: any,
    customerData: { name: string; email: string; phone: string },
    dueDate: Date,
    billDate: Date,
    totalAmount: number,
    propertyCount: number,
    invoiceId: string,
  ): void {
    // Email
    lastValueFrom(this.notificationService.send('triggerActivity', {
      // activity: 'MONTHLY_DUE_CREATED',
      // context: {
      //   toMail: customerData.email,
      //   hostName: customerData.name,
      //   dueDate: dueDate.toLocaleDateString(),
      //   billDate: billDate.toLocaleDateString(),
      //   amount: totalAmount,
      //   propertyCount,
      //   invoiceId,
      // },
    }))
      .then(() => this.hostDueRepository.addNotificationLog(dueId, {
        timestamp: new Date(), type: 'email', channel: 'monthly_due_created',
        recipient: customerData.email, status: 'sent', templateName: 'MONTHLY_DUE_CREATED',
        content: { hostName: customerData.name, dueDate: dueDate.toLocaleDateString(), amount: totalAmount, propertyCount, invoiceId },
      }))
      .catch(e => console.error(`Email notification failed for due ${dueId}:`, e));

    // WhatsApp
    lastValueFrom(this.notificationService.send('triggerActivity', {
      // activity: 'MONTHLY_DUE_CREATED_WA',
      // context: {
      //   toGuestWANumber: customerData.phone,
      //   hostName: customerData.name,
      //   dueDate: dueDate.toLocaleDateString(),
      //   amount: totalAmount,
      // },
    }))
      .then(() => this.hostDueRepository.addNotificationLog(dueId, {
        timestamp: new Date(), type: 'whatsapp', channel: 'monthly_due_created',
        recipient: customerData.phone, status: 'sent', templateName: 'MONTHLY_DUE_CREATED_WA',
        content: { hostName: customerData.name, dueDate: dueDate.toLocaleDateString(), amount: totalAmount },
      }))
      .catch(e => console.error(`WhatsApp notification failed for due ${dueId}:`, e));
  }





  //     console.log('today', today);

  //     // Calculate target due date (7 days from today)
  //     const targetDueDate = new Date(today);
  //     targetDueDate.setDate(today.getDate() + 7);

  //     // Calculate the target month for billing
  //     const targetMonth = new Date(targetDueDate.getFullYear(), targetDueDate.getMonth(), 1);


  //     console.log(`Creating dues for target date: ${targetDueDate.toDateString()}, target month: ${targetMonth.toDateString()}`);

  //     // Get all active paid hosts (not in trial, not expired)
  //     const activeHosts = await this.hostPlanSettingRepository.getActiveHostsForRecurringBilling();

  //     console.log(`Found ${activeHosts.length} active paid hosts to process`);

  //     let successCount = 0;
  //     let skipCount = 0;
  //     let errorCount = 0;

  //     for (const planSetting of activeHosts) {
  //       try {
  //         // Skip if still in trial period
  //         if (planSetting.isTrialPeriod) {
  //           console.log(`Skipping host ${planSetting.host} - still in trial period`);
  //           skipCount++;
  //           continue;
  //         }

  //         console.log(`Processing host ${planSetting.host} - checking billing cycle`);

  //         // ── Fetch host info & properties once per host ───────────────────
  //         const hostData = await lastValueFrom(
  //           this.authService.send('get-host-user-with-host-id', planSetting.host)
  //         );
  //         const propertyCountData = await lastValueFrom(
  //           this.propertyService.send('getPropertyUserForPayment', planSetting.host)
  //         );
  //         console.log('propertyCountData', propertyCountData);
  //         // getPropertyUserForPayment returns array of { _id, propertySerialId }
  //         // getPropertyUserForPayment returns { totalCount: N }
  //         const propertyCount = propertyCountData?.totalCount || 0;
  //         console.log('propertyCount', propertyCount);
  //         if(propertyCount > 0){

  //         console.log('hostData', hostData);
  //         console.log('propertyCount', propertyCount);
  //         }
  //         if (!hostData) {
  //           console.log(`Host data not found for ${planSetting.host}`);
  //           errorCount++;
  //           continue;
  //         }



  //         if (propertyCount === 0) {
  //           console.log(`Skipping host ${planSetting.host} - no active properties`);
  //           skipCount++;
  //           continue;
  //         }

  //         // ── Determine billing anchor ──────────────────────────────────────
  //         // Get the most recent due; if none, use the plan's startDate
  //         let anchorDue = await this.hostDueRepository.getLatestDueByHost(planSetting.host);
  //         let cycleStart: Date;

  //         if (!anchorDue) {
  //           // Brand new paid host — first cycle anchored to plan startDate
  //           cycleStart = new Date(planSetting.startDate);
  //         } else {
  //           cycleStart = new Date(anchorDue.dueToDate);
  //         }

  //         // ── Subscription plan & pricing (fetched once) ────────────────────
  //         const subscriptionPlan = planSetting.subscriptionAsPlans?.[0];
  //         if (!subscriptionPlan) {
  //           console.log(`No subscription plan found for host ${planSetting.host}`);
  //           errorCount++;
  //           continue;
  //         }

  //         const subscriptionAsPlanId = typeof subscriptionPlan.subscriptionAsPlan === 'object'
  //           ? subscriptionPlan.subscriptionAsPlan._id
  //           : subscriptionPlan.subscriptionAsPlan;

  //         const planDetails = await this.subscriptionPlanRepository.getSubscriptionPlanByHost(subscriptionAsPlanId);
  //         if (!planDetails || planDetails.length === 0) {
  //           console.log(`Plan details not found for ${subscriptionAsPlanId}`);
  //           errorCount++;
  //           continue;
  //         }

  //         const priceRule = planDetails[0].priceRules?.find(rule =>
  //           propertyCount >= rule.quantityFrom && propertyCount <= rule.quantityTo
  //         );
  //         const amount = priceRule
  //           ? propertyCount * Number(priceRule.amount)
  //           : propertyCount * Number(planDetails[0].priceRules[0].amount);
  //         const tax = priceRule
  //           ? propertyCount * Number(priceRule.gstAmount)
  //           : propertyCount * Number(planDetails[0].priceRules[0].gstAmount);
  //         const totalAmount = amount + tax;

  //         const customerData = {
  //           name: hostData.fullName || hostData.firstName + ' ' + hostData.lastName,
  //           email: hostData.email,
  //           phone: hostData.mobile || hostData.phone,
  //         };

  //         // ── While loop: catch up ALL missing months in one pass ───────────
  //         // Create dues for every month where cycleStart is <= today + 7 days
  //         const cutoff = new Date(today);
  //         cutoff.setDate(cutoff.getDate() + 7);

  //         let monthsCreated = 0;

  //         while (cycleStart <= cutoff) {
  //           const dueFromDate = new Date(cycleStart);
  //           const dueToDate = new Date(dueFromDate);
  //           dueToDate.setMonth(dueToDate.getMonth() + 1);
  //           const dueDate = new Date(dueFromDate);
  //           dueDate.setDate(dueDate.getDate() + 7);
  //           const billDate = new Date();

  //           // Check if this cycle's due already exists
  //           const existingDue = await this.hostDueRepository.checkNextCycleExists(
  //             planSetting.host,
  //             dueFromDate
  //           );
  //           if (existingDue) {
  //             console.log(`Host ${planSetting.host} - due already exists from ${dueFromDate.toDateString()}, advancing cycle`);
  //             // Advance to the next uncreated cycle
  //             cycleStart = new Date(existingDue.dueToDate);
  //             continue;
  //           }

  //           // Create Razorpay payment link
  //           const paymentPlanDetails = {
  //             amount: totalAmount,
  //             description: 'Homeyhuts Channel Manager Monthly Subscription',
  //             receipt: `MONTHLY_${planSetting._id}_${Date.now()}`,
  //             notes: {
  //               planType: 'MONTHLY_RECURRING',
  //               hostPlanSettingId: planSetting._id.toString(),
  //               hostId: planSetting.host.toString(),
  //               propertyCount,
  //               billingMonth: dueFromDate.toISOString(),
  //             }
  //           };

  //           const paymentLink = await this.razorpayService.createPaymentLinkAutoPay(
  //             customerData,
  //             paymentPlanDetails,
  //             totalAmount
  //           );

  //           // Generate invoice/receipt IDs
  //           const invoiceId = await this.hostInvoiceAndReceiptCounterRepository.generateInvoiceNumber();
  //           const receiptId = await this.hostInvoiceAndReceiptCounterRepository.generateReceiptNumber();

  //           // Create the due record
  //           const createdDue = await this.hostDueRepository.createHostDue(
  //             planSetting.host,
  //             customerData.name,
  //             customerData.email,
  //             customerData.phone,
  //             DueStatus.PENDING,
  //             hostData.address || '',
  //             invoiceId,
  //             planSetting._id,
  //             DueTypes.PLAN_DUE,
  //             dueToDate,
  //             dueDate,
  //             dueFromDate,
  //             billDate,
  //             amount,
  //             tax,
  //             totalAmount,
  //             receiptId,
  //             0, // channelManagerAmount
  //             0, // channelManagerTax
  //             propertyCount,
  //             null,
  //             paymentLink.short_url,
  //             paymentLink.id,
  //           );

  //           console.log(`Created due for host ${planSetting.host}: ${dueFromDate.toDateString()} → ${dueToDate.toDateString()} (due ${dueDate.toDateString()})`);
  //           monthsCreated++;
  //           successCount++;

  //           // Send email notification (non-blocking)
  //           try {
  //             await lastValueFrom(
  //               this.notificationService.send('triggerActivity', {
  //                 activity: 'MONTHLY_DUE_CREATED',
  //                 context: {
  //                   toMail: customerData.email,
  //                   hostName: customerData.name,
  //                   dueDate: dueDate.toLocaleDateString(),
  //                   billDate: billDate.toLocaleDateString(),
  //                   paymentLink: paymentLink.short_url,
  //                   amount: totalAmount,
  //                   propertyCount,
  //                   invoiceId,
  //                 },
  //               })
  //             );
  //             await this.hostDueRepository.addNotificationLog(createdDue._id, {
  //               timestamp: new Date(),
  //               type: 'email',
  //               channel: 'monthly_due_created',
  //               recipient: customerData.email,
  //               status: 'sent',
  //               templateName: 'MONTHLY_DUE_CREATED',
  //               content: { hostName: customerData.name, dueDate: dueDate.toLocaleDateString(), paymentLink: paymentLink.short_url, amount: totalAmount, propertyCount, invoiceId },
  //             });
  //           } catch (emailError) {
  //             console.error(`Email notification failed for due ${createdDue._id}:`, emailError);
  //           }

  //           // Send WhatsApp notification (non-blocking)
  //           try {
  //             await lastValueFrom(
  //               this.notificationService.send('triggerActivity', {
  //                 activity: 'MONTHLY_DUE_CREATED_WA',
  //                 context: {
  //                   toGuestWANumber: customerData.phone,
  //                   hostName: customerData.name,
  //                   dueDate: dueDate.toLocaleDateString(),
  //                   amount: totalAmount,
  //                   paymentLink: paymentLink.short_url,
  //                 },
  //               })
  //             );
  //             await this.hostDueRepository.addNotificationLog(createdDue._id, {
  //               timestamp: new Date(),
  //               type: 'whatsapp',
  //               channel: 'monthly_due_created',
  //               recipient: customerData.phone,
  //               status: 'sent',
  //               templateName: 'MONTHLY_DUE_CREATED_WA',
  //               content: { hostName: customerData.name, dueDate: dueDate.toLocaleDateString(), amount: totalAmount, paymentLink: paymentLink.short_url },
  //             });
  //           } catch (waError) {
  //             console.error(`WhatsApp notification failed for due ${createdDue._id}:`, waError);
  //           }

  //           // Advance to next cycle
  //           cycleStart = new Date(dueToDate);
  //         }

  //         if (monthsCreated === 0) {
  //           console.log(`Host ${planSetting.host} - all dues up to date, nothing to create`);
  //           skipCount++;
  //         } else {
  //           console.log(`Host ${planSetting.host} - created ${monthsCreated} due(s) in catch-up`);
  //         }

  //       } catch (error) {
  //         console.error(`Error processing monthly due for host ${planSetting.host}:`, error);
  //         errorCount++;
  //       }
  //     }

  //     console.log(`Monthly recurring due creation completed. Success: ${successCount}, Skipped: ${skipCount}, Errors: ${errorCount}`);
  //   } catch (error) {
  //     console.error('Monthly recurring due creation job error:', error);
  //   }
  // }
  // async createRecurringMonthlyDues(): Promise<void> {
  //   console.log('createRecurringMonthlyDues');

  //   try {
  //     console.log('Starting monthly recurring due creation job...');

  //     const today = new Date();
  //     console.log('today', today);

  //     // Calculate target due date (7 days from today)
  //     const targetDueDate = new Date(today);
  //     targetDueDate.setDate(today.getDate() + 7);

  //     // Calculate the target month for billing
  //     const targetMonth = new Date(targetDueDate.getFullYear(), targetDueDate.getMonth(), 1);

  //     console.log(`Creating dues for target date: ${targetDueDate.toDateString()}, target month: ${targetMonth.toDateString()}`);

  //     // Get all active paid hosts (not in trial, not expired)
  //     const activeHosts = await this.hostPlanSettingRepository.getActiveHostsForRecurringBilling();

  //     console.log(`Found ${activeHosts.length} active paid hosts to process`);

  //     let successCount = 0;
  //     let skipCount = 0;
  //     let errorCount = 0;

  //     for (const planSetting of activeHosts) {
  //       try {
  //         // Skip if still in trial period
  //         if (planSetting.isTrialPeriod) {
  //           console.log(`Skipping host ${planSetting.host} - still in trial period`);
  //           skipCount++;
  //           continue;
  //         }

  //         console.log(`Processing host ${planSetting.host} - checking billing cycle`);

  //         // Fetch the most recent due for this host to know the last cycle end
  //         const lastDue = await this.hostDueRepository.getLatestDueByHost(planSetting.host);

  //         let dueFromDate: Date;
  //         let dueToDate: Date;
  //         let dueDate: Date;

  //         if (!lastDue) {
  //           // ✅ FIX 1: Was incorrectly accessing lastDue.dueToDate when lastDue is null.
  //           // Use planSetting.startDate as the anchor for the first due instead.
  //           const startDate = new Date(planSetting.startDate); // ✅ FIX 2: startDate was never declared

  //           dueFromDate = new Date(startDate);       // ✅ FIX 3: was reading lastDue.dueToDate (null ref)

  //           dueToDate = new Date(dueFromDate);        // ✅ FIX 4: dueToDate was used before initialization
  //           dueToDate.setMonth(dueToDate.getMonth() + 1);

  //           dueDate = new Date(dueFromDate);          // ✅ FIX 5: dueDate was used before initialization
  //           dueDate.setDate(dueDate.getDate() + 7);

  //           // Check duplicate — in case first due was already created
  //           const firstDueExists = await this.hostDueRepository.checkNextCycleExists(
  //             planSetting.host,
  //             dueFromDate
  //           );
  //           if (firstDueExists) {
  //             console.log(`Skipping host ${planSetting.host} - first due already exists`);
  //             skipCount++;
  //             continue;
  //           }
  //           console.log(`Creating first due for new host ${planSetting.host} - startDate: ${startDate.toDateString()}`);
  //         } else {
  //           // Returning host — next cycle starts where the previous one ended
  //           dueFromDate = new Date(lastDue.dueToDate);
  //           dueToDate = new Date(dueFromDate);
  //           dueToDate.setMonth(dueToDate.getMonth() + 1);
  //           dueDate = new Date(dueFromDate);
  //           dueDate.setDate(dueDate.getDate() + 7);

  //           // Only create the next due if the current cycle is ending within 7 days (or already past)
  //           const daysUntilLastDueEnds = Math.ceil(
  //             (new Date(lastDue.dueToDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  //           );
  //           if (daysUntilLastDueEnds > 7) {
  //             console.log(
  //               `Skipping host ${planSetting.host} - current cycle ends in ${daysUntilLastDueEnds} days (more than 7)`
  //             );
  //             skipCount++;
  //             continue;
  //           }

  //           // Prevent duplicate: check if the NEXT cycle's due has already been created
  //           const existingDue = await this.hostDueRepository.checkNextCycleExists(
  //             planSetting.host,
  //             dueFromDate
  //           );
  //           if (existingDue) {
  //             console.log(
  //               `Skipping host ${planSetting.host} - next cycle due already exists (starts ${new Date(existingDue.dueFromDate).toDateString()})`
  //             );
  //             skipCount++;
  //             continue;
  //           }
  //         }

  //         const billDate = new Date();

  //         const hostData = await lastValueFrom(
  //           this.authService.send('get-host-user-with-host-id', planSetting.host)
  //         );
  //         console.log('hostData');

  //         if (!hostData) {
  //           console.log(`Host data not found for ${planSetting.host}`);
  //           errorCount++;
  //           continue;
  //         }

  //         // Fetch current property count from property service
  //         const propertyCountData = await lastValueFrom(
  //           this.propertyService.send('getPropertyUserForPayment', planSetting.host)
  //         );
  //         const propertyCount = propertyCountData.totalCount;
  //         console.log('propertyCount', propertyCount);

  //         // Skip if no properties
  //         if (!propertyCount || propertyCount === 0) {
  //           console.log(`Skipping host ${planSetting.host} - no active properties`);
  //           skipCount++;
  //           continue;
  //         }

  //         // Get subscription plan details with price rules
  //         const subscriptionPlan = planSetting.subscriptionAsPlans?.[0];
  //         if (!subscriptionPlan) {
  //           console.log(`No subscription plan found for host ${planSetting.host}`);
  //           errorCount++;
  //           continue;
  //         }

  //         const subscriptionAsPlanId = typeof subscriptionPlan.subscriptionAsPlan === 'object'
  //           ? subscriptionPlan.subscriptionAsPlan._id
  //           : subscriptionPlan.subscriptionAsPlan;

  //         const planDetails = await this.subscriptionPlanRepository.getSubscriptionPlanByHost(
  //           subscriptionAsPlanId
  //         );

  //         if (!planDetails || planDetails.length === 0) {
  //           console.log(`Plan details not found for ${subscriptionAsPlanId}`);
  //           errorCount++;
  //           continue;
  //         }

  //         // Calculate pricing based on property count and price rules
  //         const priceRule = planDetails[0].priceRules?.find(rule =>
  //           propertyCount >= rule.quantityFrom && propertyCount <= rule.quantityTo
  //         );

  //         const amount = priceRule
  //           ? (propertyCount * Number(priceRule.amount))
  //           : (propertyCount * Number(planDetails[0].priceRules[0].amount));
  //         const tax = priceRule
  //           ? (propertyCount * Number(priceRule.gstAmount))
  //           : (propertyCount * Number(planDetails[0].priceRules[0].gstAmount));
  //         const totalAmount = amount + tax;

  //         // Generate invoice and receipt IDs
  //         const invoiceId = await this.hostInvoiceAndReceiptCounterRepository.generateInvoiceNumber();
  //         const receiptId = await this.hostInvoiceAndReceiptCounterRepository.generateReceiptNumber();

  //         // Create Razorpay payment link (valid for 15 days)
  //         const customerData = {
  //           name: hostData.fullName || hostData.firstName + ' ' + hostData.lastName,
  //           email: hostData.email,
  //           phone: hostData.mobile || hostData.phone,
  //         };

  //         const paymentPlanDetails = {
  //           amount: totalAmount,
  //           description: 'Homeyhuts Channel Manager Monthly Subscription',
  //           receipt: `MONTHLY_${planSetting._id}_${Date.now()}`,
  //           notes: {
  //             planType: 'MONTHLY_RECURRING',
  //             hostPlanSettingId: planSetting._id.toString(),
  //             hostId: planSetting.host.toString(),
  //             propertyCount,
  //             billingMonth: dueFromDate.toISOString(),
  //           }
  //         };

  //         const paymentLink = await this.razorpayService.createPaymentLinkAutoPay(
  //           customerData,
  //           paymentPlanDetails,
  //           totalAmount
  //         );

  //         // Create the monthly due record
  //         const createdDue = await this.hostDueRepository.createHostDue(
  //           planSetting.host,
  //           customerData.name,
  //           customerData.email,
  //           customerData.phone,
  //           DueStatus.PENDING,
  //           hostData.address || '',
  //           invoiceId,
  //           planSetting._id,
  //           DueTypes.PLAN_DUE,
  //           dueToDate,
  //           dueDate,
  //           dueFromDate,
  //           billDate,
  //           amount,
  //           tax,
  //           totalAmount,
  //           receiptId,
  //           0, // channelManagerAmount
  //           0, // channelManagerTax
  //           propertyCount,
  //           null,
  //           paymentLink.short_url,
  //           paymentLink.id,
  //         );

  //         console.log(`Created monthly due for host ${planSetting.host}: ${createdDue._id}`);

  //         // Send email notification
  //         try {
  //           await lastValueFrom(
  //             this.notificationService.send('triggerActivity', {
  //               activity: 'MONTHLY_DUE_CREATED',
  //               context: {
  //                 toMail: customerData.email,
  //                 hostName: customerData.name,
  //                 dueDate: dueDate.toLocaleDateString(),
  //                 billDate: billDate.toLocaleDateString(),
  //                 paymentLink: paymentLink.short_url,
  //                 amount: totalAmount,
  //                 propertyCount,
  //                 invoiceId,
  //               },
  //             })
  //           );

  //           await this.hostDueRepository.addNotificationLog(createdDue._id, {
  //             timestamp: new Date(),
  //             type: 'email',
  //             channel: 'monthly_due_created',
  //             recipient: customerData.email,
  //             status: 'sent',
  //             templateName: 'MONTHLY_DUE_CREATED',
  //             content: {
  //               hostName: customerData.name,
  //               dueDate: dueDate.toLocaleDateString(),
  //               paymentLink: paymentLink.short_url,
  //               amount: totalAmount,
  //               propertyCount,
  //               invoiceId,
  //             }
  //           });

  //           console.log(`Email notification sent to ${customerData.email}`);
  //         } catch (emailError) {
  //           console.error(`Failed to send email notification for due ${createdDue._id}:`, emailError);
  //         }

  //         // Send WhatsApp notification
  //         try {
  //           await lastValueFrom(
  //             this.notificationService.send('triggerActivity', {
  //               activity: 'MONTHLY_DUE_CREATED_WA',
  //               context: {
  //                 toGuestWANumber: customerData.phone,
  //                 hostName: customerData.name,
  //                 dueDate: dueDate.toLocaleDateString(),
  //                 amount: totalAmount,
  //                 paymentLink: paymentLink.short_url,
  //               },
  //             })
  //           );

  //           await this.hostDueRepository.addNotificationLog(createdDue._id, {
  //             timestamp: new Date(),
  //             type: 'whatsapp',
  //             channel: 'monthly_due_created',
  //             recipient: customerData.phone,
  //             status: 'sent',
  //             templateName: 'MONTHLY_DUE_CREATED_WA',
  //             content: {
  //               hostName: customerData.name,
  //               dueDate: dueDate.toLocaleDateString(),
  //               amount: totalAmount,
  //               paymentLink: paymentLink.short_url,
  //             }
  //           });

  //           console.log(`WhatsApp notification sent to ${customerData.phone}`);
  //         } catch (waError) {
  //           console.error(`Failed to send WhatsApp notification for due ${createdDue._id}:`, waError);
  //         }

  //         successCount++;
  //       } catch (error) {
  //         console.error(`Error processing monthly due for host ${planSetting.host}:`, error);
  //         errorCount++;
  //       }
  //     }

  //     console.log(`Monthly recurring due creation completed. Success: ${successCount}, Skipped: ${skipCount}, Errors: ${errorCount}`);
  //   } catch (error) {
  //     console.error('Monthly recurring due creation job error:', error);
  //   }
  // }


  isSameDay(date1: Date, date2: Date) {
    return (
      date1.getUTCFullYear() === date2.getUTCFullYear() &&
      date1.getUTCMonth() === date2.getUTCMonth() &&
      date1.getUTCDate() === date2.getUTCDate()
    );
  }

  getPropertyPrice(propertyCount, priceRules) {
    let price = 0,
      tax = 0,
      totalPrice = 0,
      perDayPrice = 0,
      perDayTax = 0,
      perDayTotalPrice = 0;
    for (let i = 0; i < priceRules.length; i++) {
      if (
        propertyCount >= priceRules[i].quantityFrom &&
        propertyCount <= priceRules[i].quantityTo
      ) {
        price = Number(priceRules[i].amount);
        tax = Number(priceRules[i].gstAmount);
        totalPrice = Number(priceRules[i].totalAmount);
        perDayPrice = Number(priceRules[i].perDayAmount);
        perDayTax = Number(priceRules[i].perDayGstAmount);
        perDayTotalPrice = Number(priceRules[i].perDayTotalAmount);
        break;
      }
    }
    return { price, tax, totalPrice, perDayPrice, perDayTax, perDayTotalPrice };
  }

  async getAllJobs() {
    return await this.cronJobInstanceRepository.find({});
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async runDailyOverdueCheck(): Promise<void> {
    try {
      console.log('Starting daily overdue check...');
      const result = await this.hostDueRepository.markOverdueDues();
      console.log(`Daily overdue check completed. Marked ${result.modifiedCount} dues as OVERDUE.`);
    } catch (error) {
      console.error('Error running daily overdue check:', error);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async runRecurringBillingJob(): Promise<void> {
    try {
      console.log('Starting recurring billing job...');

      // Get all host plan settings that have customer and token data
      const hostPlanSettings = await this.hostPlanSettingRepository.getAllHostPlanSettingsWithTokens();

      for (const planSetting of hostPlanSettings) {
        try {
          // Check if it's time for recurring billing (month 2+)
          const startDate = new Date(planSetting.startDate);
          const today = new Date();
          const monthsDiff = (today.getFullYear() - startDate.getFullYear()) * 12 +
            (today.getMonth() - startDate.getMonth());

          // Only process if it's month 2 or later (skip promotional month 1)
          if (monthsDiff >= 1) {
            // Check if there's a pending due for this month
            const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);

            const hostDueList = await this.hostDueRepository.getLatestHostDue(planSetting._id);
            const pendingDue = hostDueList?.[0];

            if (pendingDue && pendingDue.dueStatus !== DueStatus.PAID) {
              // Send reminder before attempting autopay
              await this.sendAutopayReminder(planSetting, pendingDue);

              // Process recurring billing
              await this.processRecurringBilling(planSetting._id);

              console.log(`Processed recurring billing for host plan setting: ${planSetting._id}`);
            }
          }
        } catch (error) {
          console.error(`Error processing recurring billing for plan setting ${planSetting._id}:`, error);

          // Send autopay failure notification
          await this.sendAutopayFailureNotification(planSetting, error);
        }
      }

      console.log('Recurring billing job completed.');
    } catch (error) {
      console.error('Recurring billing job error:', error);
    }
  }

  private async processRecurringBilling(hostPlanSettingId: Types.ObjectId) {
    try {
      const hostPlanSetting = await this.hostPlanSettingRepository.getHostPlanSettingById(hostPlanSettingId);
      const { customerId } = hostPlanSetting.razorpayCustomer;

      // Get the latest due for this host plan setting
      const hostDueList = await this.hostDueRepository.getLatestHostDue(hostPlanSettingId);
      const hostDue = hostDueList?.[0];
      const fullAmount = Number(hostDue.totalAmount);
      const receipt = `${hostDue._id}_${Date.now()}`;
      const paymentAfter = Math.floor(Date.now() / 1000) + 300;

      // Create UPI order for autopay
      const order = await this.razorpayService.createOrderWithToken(
        fullAmount,
        'INR',
        customerId,
        UPIAutoPayPaymentMethod,
        fullAmount,
        paymentAfter,
        UPIAutoPayFrequency,
        receipt,
        {
          hostPlanSettingId: hostPlanSettingId.toString(),
          hostDueId: hostDue._id.toString(),
          billingCycle: UPIAutoPayFrequency,
          customerId,
          fullAmount,
          receipt,
        }
      );

      console.log(`UPI autopay order created: ${order.id} for amount: ${fullAmount}, customer: ${customerId}`);

      // Update the due status to indicate processing
      await this.hostDueRepository.updateHostDue(
        hostDue._id,
        DueStatus.PENDING,
        order.id,
        new Date(),
        { orderId: order.id, message: 'UPI autopay order created' },
        'processing',
      );

      // Log autopay order creation
      await this.hostDueRepository.addPaymentLog(hostDue._id, {
        timestamp: new Date(),
        status: 'autopay_initiated',
        paymentId: order.id,
        paymentMethod: 'razorpay_autopay',
        amount: fullAmount,
        transactionId: receipt,
        gatewayResponse: order,
        notes: 'Autopay order created for existing user'
      });

      // Send autopay order created notification
      await this.sendAutopayOrderNotification(hostPlanSetting, hostDue, order.id);

      return {
        success: true,
        orderId: order.id,
        amount: fullAmount,
        status: 'processing',
        message: 'UPI autopay order created successfully. Payment will be processed automatically via UPI mandate.',
      };

    } catch (error) {
      console.error('Error in processRecurringBilling:', error);
      throw error;
    }
  }

  private async sendAutopayReminder(planSetting: any, due: any) {
    try {
      const hostData = await lastValueFrom(
        this.authService.send('getHostById', planSetting.host)
      );

      if (!hostData) return;

      await lastValueFrom(
        this.notificationService.send('triggerActivity', {
          activity: 'AUTOPAY_REMINDER',
          context: {
            toMail: hostData.email,
            hostName: hostData.fullName || hostData.firstName,
            amount: due.totalAmount,
            dueDate: due.dueDate,
            billingDate: due.billDate,
          }
        })
      );

      // Log notification
      await this.hostDueRepository.addNotificationLog(due._id, {
        timestamp: new Date(),
        type: 'email',
        channel: 'autopay_reminder',
        recipient: hostData.email,
        status: 'sent',
        templateName: 'AUTOPAY_REMINDER',
        content: {
          amount: due.totalAmount,
          dueDate: due.dueDate
        }
      });
    } catch (error) {
      console.error('Error sending autopay reminder:', error);
    }
  }

  private async sendAutopayOrderNotification(planSetting: any, due: any, orderId: string) {
    try {
      const hostData = await lastValueFrom(
        this.authService.send('getHostById', planSetting.host)
      );

      if (!hostData) return;

      await lastValueFrom(
        this.notificationService.send('triggerActivity', {
          activity: 'AUTOPAY_ORDER_CREATED',
          context: {
            toMail: hostData.email,
            hostName: hostData.fullName || hostData.firstName,
            amount: due.totalAmount,
            chargeDate: due.dueDate,
            orderId: orderId,
          }
        })
      );

      // Log notification
      await this.hostDueRepository.addNotificationLog(due._id, {
        timestamp: new Date(),
        type: 'email',
        channel: 'autopay_order_created',
        recipient: hostData.email,
        status: 'sent',
        templateName: 'AUTOPAY_ORDER_CREATED',
        content: {
          amount: due.totalAmount,
          chargeDate: due.dueDate,
          orderId: orderId
        }
      });
    } catch (error) {
      console.error('Error sending autopay order notification:', error);
    }
  }

  private async sendAutopayFailureNotification(planSetting: any, error: any) {
    try {
      const hostData = await lastValueFrom(
        this.authService.send('getHostById', planSetting.host)
      );

      if (!hostData) return;

      const hostDueList = await this.hostDueRepository.getLatestHostDue(planSetting._id);
      const due = hostDueList?.[0];

      if (!due) return;

      // Create manual payment link as backup
      const paymentLink = await this.razorpayService.createPaymentLinkAutoPay(
        {
          name: hostData.fullName || hostData.firstName,
          email: hostData.email,
          phone: hostData.mobile || hostData.phone,
        },
        {
          amount: due.totalAmount,
          description: 'Subscription Payment - Autopay Failed',
          receipt: `AUTOPAY_FAIL_${due._id}_${Date.now()}`,
          notes: {
            dueId: due._id.toString(),
            autopayFailed: true,
            hostPlanSettingId: planSetting._id.toString(),
          }
        },
        due.totalAmount
      );

      await lastValueFrom(
        this.notificationService.send('triggerActivity', {
          activity: 'AUTOPAY_FAILED',
          context: {
            toMail: hostData.email,
            hostName: hostData.fullName || hostData.firstName,
            amount: due.totalAmount,
            errorMessage: error.message,
            paymentLink: paymentLink.short_url,
          }
        })
      );

      // Log notification
      await this.hostDueRepository.addNotificationLog(due._id, {
        timestamp: new Date(),
        type: 'email',
        channel: 'autopay_failed',
        recipient: hostData.email,
        status: 'sent',
        templateName: 'AUTOPAY_FAILED',
        content: {
          amount: due.totalAmount,
          paymentLink: paymentLink.short_url,
          errorMessage: error.message
        }
      });

      // Log failed payment
      await this.hostDueRepository.addPaymentLog(due._id, {
        timestamp: new Date(),
        status: 'autopay_failed',
        paymentMethod: 'razorpay_autopay',
        amount: due.totalAmount,
        errorMessage: error.message,
        notes: 'Autopay failed, manual payment link sent'
      });
    } catch (err) {
      console.error('Error sending autopay failure notification:', err);
    }
  }

  /**
   * Cron job to send trial ending reminders 2 days before trial expires
   * Runs daily at 9 AM
   */
  @Cron(CronExpression.EVERY_DAY_AT_1AM)

  async sendTrialEndingReminders(): Promise<void> {
    try {
      console.log('Starting trial ending reminder job...');

      const today = new Date();
      const reminderDate = new Date();
      reminderDate.setDate(today.getDate() + TRIAL_AUTO_SUBSCRIPTION_DAYS_BEFORE); // +2 days

      const startOfDay = new Date(reminderDate.setHours(0, 0, 0, 0));
      const endOfDay = new Date(reminderDate.setHours(23, 59, 59, 999));

      // Find hosts whose trial ends in 2 days and haven't received reminder yet
      const expiringHosts = await this.hostPlanSettingRepository.getAllTrialEndingHosts(
        startOfDay,
        endOfDay
      );

      console.log(`Found ${expiringHosts.length} hosts with expiring trials`);

      for (const hostPlanSetting of expiringHosts) {
        try {
          console.log('Processing trial reminder for',);
          // Get host details
          const hostData = await lastValueFrom(
            this.authService.send('get-host-user-with-host-id', hostPlanSetting.host)
          );

          if (!hostData) {
            console.log(`Host not found for plan setting ${hostPlanSetting._id}`);
            continue;
          }
          console.log('Host data:', hostData);

          // Get property count
          let propertyCount = 1;
          try {
            const propertyCountData = await lastValueFrom(
              this.propertyService.send('getPropertyUserForPayment', hostData[0]?._id)
            );
            console.log('Property count data:', propertyCountData);
            propertyCount = propertyCountData?.totalCount || 0;
            if (propertyCount === 0) {
              //not create due if property count is 0
              continue;
            }
          } catch (err) {
            console.log('Error getting property count:', err);
          }

          // Check if an active PAID due already covers this period (e.g., Yearly plan)
          const existingActiveDue = await this.hostDueRepository.checkActiveDueCoverage(
            hostPlanSetting.host,
            hostPlanSetting.trialEndDate
          );
          if (existingActiveDue) {
            console.log(`Skipping trial due creation: Active PAID due found covering this period for host ${hostPlanSetting.host}`);
            continue;
          }

          // Get subscription plan from hostPlanSetting
          const subscriptionPlan = hostPlanSetting.subscriptionAsPlans?.[0];
          if (!subscriptionPlan) {
            console.log(`No subscription plan found for ${hostPlanSetting._id}`);
            continue;
          }

          // Fetch full plan details with price rules
          const subscriptionAsPlanId = typeof subscriptionPlan.subscriptionAsPlan === 'object'
            ? subscriptionPlan.subscriptionAsPlan._id
            : subscriptionPlan.subscriptionAsPlan;

          let planDetails = await this.subscriptionPlanRepository.getSubscriptionPlanByHost(
            subscriptionAsPlanId
          );

          let shouldUpdateToNewPlan = false;
          let updateReason = '';

          if (!planDetails || planDetails.length === 0) {
            shouldUpdateToNewPlan = true;
            updateReason = `Plan details not found for ${subscriptionAsPlanId}`;
          } else if (planDetails[0]?.code === 'EBP') {
            shouldUpdateToNewPlan = true;
            updateReason = `Current plan is EBP for ${hostPlanSetting._id}`;
          }
          console.log("shouldUpdateToNewPlan", shouldUpdateToNewPlan)

          // Check if current plan is missing or EBP and update to NEW_UPDATE_PLAN
          if (shouldUpdateToNewPlan) {
            console.log(`${updateReason}, updating to NEW_UPDATE_PLAN`);

            // Get the NEW_UPDATE_PLAN
            const newPlan = await this.subscriptionPlanRepository.getDefaultPlanByCode('NEW_UPDATE_PLAN');

            if (!newPlan) {
              console.log('NEW_UPDATE_PLAN not found in the system');
              if (!planDetails || planDetails.length === 0) {
                console.log('Cannot proceed without any plan, skipping');
                continue;
              } else {
                console.log('Using existing EBP plan');
              }
            } else {
              // Create or get the subscription as plan for NEW_UPDATE_PLAN
              const newSubscriptionAsPlan = {
                subscriptionPlan: newPlan._id,
                subscriptionTenure: newPlan.tenures[0]._id,
                subscriptionPriceRule: newPlan.priceRules[0]._id,
              };

              // Update the host plan setting with the new plan
              await this.hostPlanSettingRepository.updateHostPlanSettingSubscriptionPlan(
                hostPlanSetting._id,
                newPlan._id
              );

              // Update planDetails with the new plan
              planDetails = [newPlan];

              console.log(`Plan updated to NEW_UPDATE_PLAN successfully for ${hostPlanSetting._id}`);

            }
          }

          // Calculate amount based on property count and price rules
          const priceRule = planDetails[0].priceRules?.find(rule =>

            propertyCount >= rule.quantityFrom && propertyCount <= rule.quantityTo

          );


          const amount = priceRule
            ? (propertyCount * Number(priceRule.amount))
            : Number(planDetails[0].priceRules[0].amount);
          const tax = priceRule
            ? (propertyCount * Number(priceRule.gstAmount))
            : Number(planDetails[0].priceRules[0].gstAmount);
          const totalAmount = Number(amount)




          // Create Razorpay payment link (valid for 15 days)
          const expireBy = Math.floor((Date.now() + 15 * 24 * 60 * 60 * 1000) / 1000);

          const customerData = {
            name: hostData[0].fullName || hostData[0].firstName + ' ' + hostData[0].lastName,
            email: hostData[0].email,
            phone: hostData[0].mobile || hostData[0].phone,
          };

          const paymentPlanDetails = {
            amount: totalAmount,
            description: 'Homeyhuts Channel Manager Subscription',
            receipt: `TRIAL_${hostPlanSetting._id}_${Date.now()}`,
            notes: {
              planType: 'TRIAL_TO_SUBSCRIPTION',
              hostPlanSettingId: hostPlanSetting._id.toString(),
              hostId: hostPlanSetting.host.toString(),
              propertyCount,
              trialEndDate: hostPlanSetting.trialEndDate,
            }
          };

          // const paymentLink = await this.razorpayService.createPaymentLinkAutoPay(
          //   customerData,
          //   paymentPlanDetails,
          //   totalAmount
          // );

          // Generate invoice and receipt IDs
          const invoiceId = await this.hostInvoiceAndReceiptCounterRepository.generateInvoiceNumber();
          const receiptId = await this.hostInvoiceAndReceiptCounterRepository.generateReceiptNumber();

          // Create DUE record with actual amount
          const billDate = new Date(hostPlanSetting.trialEndDate);
          const dueDate = new Date(billDate.getTime() + 7 * 24 * 60 * 60 * 1000);
          const dueFromDate = new Date(hostPlanSetting.trialEndDate);
          const dueToDate = new Date(dueFromDate);
          dueToDate.setMonth(dueToDate.getMonth() + 1);

          const createdDue = await this.hostDueRepository.createHostDue(
            hostPlanSetting.host,
            customerData.name,
            customerData.email,
            customerData.phone,
            DueStatus.PENDING,
            '',
            invoiceId,
            hostPlanSetting._id,
            DueTypes.PLAN_DUE,
            dueToDate, // dueToDate
            dueDate, // dueDate
            dueFromDate, // dueFromDate
            billDate,
            amount,
            tax,
            totalAmount,
            receiptId,
            0, // channelManagerAmount
            0, // channelManagerTax
            propertyCount,
            null,
            null,
            null,
          );


          // Send email notification
          // try {
          //   await lastValueFrom(
          //     this.notificationService.send('triggerActivity', {
          //       activity: 'TRIAL_ENDING_REMINDER',
          //       context: {
          //         toMail: customerData.email,
          //         hostName: customerData.name,
          //         trialEndDate: hostPlanSetting.trialEndDate.toLocaleDateString(),

          //       },
          //     })
          //   );
          // } catch (error) {
          //   console.log('error', error);
          // }

          // Log trial ending email notification

          if (createdDue) {
            const notificationLog = await this.hostDueRepository.addNotificationLog(createdDue._id, {
              timestamp: new Date(),
              type: 'email',
              channel: 'trial_ending',
              recipient: customerData.email,
              status: 'sent',
              templateName: 'TRIAL_ENDING_REMINDER',
              content: {
                hostName: customerData.name,
                trialEndDate: hostPlanSetting.trialEndDate.toLocaleDateString(),
                // paymentLink: paymentLink.short_url,
                amount: totalAmount,
                propertyCount
              }
            });
            console.log('notificationLog', notificationLog);
          }

          // Send WhatsApp notification (if template is configured)
          // await lastValueFrom(
          //   this.notificationService.send('triggerActivity', {
          //     activity: 'TRIAL_ENDING_REMINDER_WA',
          //     context: {
          //       toGuestWANumber: customerData.phone,
          //       hostName: customerData.name,
          //       trialEndDate: hostPlanSetting.trialEndDate.toLocaleDateString(),
          //       paymentLink: paymentLink.short_url,
          //       amount: totalAmount,
          //     },
          //   })
          // );
          console.log('Trial ending reminder sent to, Due Id', createdDue._id);
          // Mark trial auto subscription as created
          await this.hostPlanSettingRepository.updateHostPlanTrialStatus(
            hostPlanSetting._id,
            {
              trialAutoSubscriptionCreated: true,
              isTrialPeriod: false
            }
          );

          console.log(`Trial ending reminder sent to ${customerData.email}`);

        } catch (error) {
          console.error(`Error processing trial reminder for ${hostPlanSetting._id}:`, error);
        }
      }


      console.log('Trial ending reminder job completed.');
    } catch (error) {
      console.error('Trial ending reminder job error:', error);
    }
  }

  /**
   * Cron job to send overdue payment notifications (Day +7)
   * Runs daily at 10 AM to notify hosts whose payment is 7 days overdue
   */
  @Cron(CronExpression.EVERY_DAY_AT_10AM)
  async sendOverdueNotifications(): Promise<void> {
    try {
      console.log('Starting Day +7 overdue notification job...');

      // Get dues that are exactly 7 days overdue
      const overdueDues = await this.hostDueRepository.getOverdueDuesForNotification(7);

      console.log(`Found ${overdueDues.length} dues that are 7 days overdue`);

      for (const due of overdueDues) {
        try {
          // Get host details
          const hostData = await lastValueFrom(
            this.authService.send('getHostById', due.host)
          );

          if (!hostData) {
            console.log(`Host not found for due ${due._id}`);
            continue;
          }

          const daysOverdue = Math.floor(
            (new Date().getTime() - new Date(due.dueDate).getTime()) / (1000 * 60 * 60 * 24)
          );

          // Send email notification
          await lastValueFrom(
            this.notificationService.send('triggerActivity', {
              activity: 'OVERDUE_PAYMENT_REMINDER',
              context: {
                toMail: hostData.email,
                hostName: hostData.fullName || hostData.firstName,
                amount: due.totalAmount,
                dueDate: due.dueDate,
                billDate: due.billDate,
                daysOverdue: daysOverdue,
                paymentLink: due.paymentLink,
              }
            })
          );

          // Log email notification
          await this.hostDueRepository.addNotificationLog(due._id, {
            timestamp: new Date(),
            type: 'email',
            channel: 'overdue_7d',
            recipient: hostData.email,
            status: 'sent',
            templateName: 'OVERDUE_PAYMENT_REMINDER',
            content: {
              amount: due.totalAmount,
              dueDate: due.dueDate,
              daysOverdue: daysOverdue
            }
          });

          // Send WhatsApp notification
          try {
            await lastValueFrom(
              this.notificationService.send('triggerActivity', {
                activity: 'OVERDUE_PAYMENT_REMINDER_WA',
                context: {
                  toGuestWANumber: hostData.mobile || hostData.phone,
                  hostName: hostData.fullName || hostData.firstName,
                  amount: due.totalAmount,
                  daysOverdue: daysOverdue,
                  paymentLink: due.paymentLink,
                }
              })
            );

            // Log WhatsApp notification
            await this.hostDueRepository.addNotificationLog(due._id, {
              timestamp: new Date(),
              type: 'whatsapp',
              channel: 'overdue_7d',
              recipient: hostData.mobile || hostData.phone,
              status: 'sent',
              templateName: 'OVERDUE_PAYMENT_REMINDER_WA',
              content: {
                amount: due.totalAmount,
                daysOverdue: daysOverdue
              }
            });
          } catch (waError) {
            console.error(`WhatsApp notification failed for due ${due._id}:`, waError);
          }

          console.log(`Sent Day +7 overdue notifications to ${hostData.email}`);
        } catch (error) {
          console.error(`Error processing Day +7 notification for due ${due._id}:`, error);
        }
      }

      console.log('Day +7 overdue notification job completed.');
    } catch (error) {
      console.error('Day +7 overdue notification job error:', error);
    }
  }

  /**
   * Cron job to send ready-to-disconnect warnings (Day +21)
   * Runs daily at 11 AM to notify hosts and update status for dues 21+ days overdue
   */
  @Cron(CronExpression.EVERY_DAY_AT_11AM)
  async sendReadyToDisconnectNotifications(): Promise<void> {
    try {
      console.log('Starting Day +21 ready-to-disconnect notification job...');

      // Get dues that are 21+ days overdue
      const readyToDisconnectDues = await this.hostDueRepository.getReadyToDisconnectDues();

      console.log(`Found ${readyToDisconnectDues.length} dues ready for disconnection warning`);

      for (const due of readyToDisconnectDues) {
        try {
          // Update status to READY_TO_DISCONNECT
          await this.hostDueRepository.updateDueStatusToReadyToDisconnect(due._id);

          // Get host details
          const hostData = await lastValueFrom(
            this.authService.send('getHostById', due.host)
          );

          if (!hostData) {
            console.log(`Host not found for due ${due._id}`);
            continue;
          }

          const daysOverdue = Math.floor(
            (new Date().getTime() - new Date(due.dueDate).getTime()) / (1000 * 60 * 60 * 24)
          );

          // Send email notification
          await lastValueFrom(
            this.notificationService.send('triggerActivity', {
              activity: 'READY_TO_DISCONNECT_WARNING',
              context: {
                toMail: hostData.email,
                hostName: hostData.fullName || hostData.firstName,
                amount: due.totalAmount,
                dueDate: due.dueDate,
                billDate: due.billDate,
                daysOverdue: daysOverdue,
                disconnectionDays: 3, // Grace period before actual disconnection
                paymentLink: due.paymentLink,
              }
            })
          );

          // Log email notification
          await this.hostDueRepository.addNotificationLog(due._id, {
            timestamp: new Date(),
            type: 'email',
            channel: 'ready_to_disconnect',
            recipient: hostData.email,
            status: 'sent',
            templateName: 'READY_TO_DISCONNECT_WARNING',
            content: {
              amount: due.totalAmount,
              dueDate: due.dueDate,
              daysOverdue: daysOverdue,
              statusChange: 'READY_TO_DISCONNECT'
            }
          });

          // Send WhatsApp notification
          try {
            await lastValueFrom(
              this.notificationService.send('triggerActivity', {
                activity: 'READY_TO_DISCONNECT_WARNING_WA',
                context: {
                  toGuestWANumber: hostData.mobile || hostData.phone,
                  hostName: hostData.fullName || hostData.firstName,
                  amount: due.totalAmount,
                  daysOverdue: daysOverdue,
                  disconnectionDays: 3,
                }
              })
            );

            // Log WhatsApp notification
            await this.hostDueRepository.addNotificationLog(due._id, {
              timestamp: new Date(),
              type: 'whatsapp',
              channel: 'ready_to_disconnect',
              recipient: hostData.mobile || hostData.phone,
              status: 'sent',
              templateName: 'READY_TO_DISCONNECT_WARNING_WA',
              content: {
                amount: due.totalAmount,
                daysOverdue: daysOverdue
              }
            });
          } catch (waError) {
            console.error(`WhatsApp notification failed for due ${due._id}:`, waError);
          }

          console.log(`Sent Day +21 disconnect warning to ${hostData.email} and updated status`);
        } catch (error) {
          console.error(`Error processing Day +21 notification for due ${due._id}:`, error);
        }
      }

      console.log('Day +21 ready-to-disconnect notification job completed.');
    } catch (error) {
      console.error('Day +21 ready-to-disconnect notification job error:', error);
    }
  }
}