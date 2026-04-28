# Existing User Autopay & Notification System - Status & Implementation

## Current Status: ⚠️ PARTIALLY IMPLEMENTED

### ✅ What EXISTS:

#### 1. **Recurring Billing Service** (Manual Trigger Only)
**File:** `apps/hostItYourself/src/hostItYourself.recurring.service.ts`

```typescript
// ✅ Service exists but NO CRON JOB triggering it!
async processRecurringBilling(hostPlanSettingId: Types.ObjectId) {
  // Gets host plan setting
  // Gets latest due
  // Creates UPI autopay order with token
  // Updates due status to 'PROCESSING'
  // Returns order details
}
```

**What it does:**
- ✅ Creates Razorpay order with saved token (autopay)
- ✅ Updates host due to 'PROCESSING' status
- ✅ Stores order ID
- ❌ NO automatic trigger (commented out cron job)
- ❌ NO notification sent to user

#### 2. **Cron Job** (COMMENTED OUT!)
**File:** `apps/schedule/src/schedule.service.ts` (Lines 328-428)

```typescript
// ❌ COMMENTED OUT - NOT RUNNING
// @Cron(CronExpression.EVERY_DAY_AT_9AM)
// async runRecurringBillingJob(): Promise<void> {
//   // Find all hosts with tokens
//   // Check if it's month 2+ (skip promotional month 1)
//   // Check if there's pending due
//   // Call processRecurringBilling()
// }
```

**Status:** NOT ACTIVE - needs to be uncommented and updated

#### 3. **Payment Success Notification** (EXISTS)
**File:** `apps/hostItYourself/src/hostItYourself.webhook.controller.ts`

```typescript
// ✅ Webhook handler exists for existing users
if(isExitingUser && hostDue.dueType !== DueTypes.CHANNEL_MANAGER_DUE){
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
}
```

**Status:** ✅ WORKING - sends email after payment succeeds

#### 4. **Payment Link Notification** (EXISTS)
**File:** `apps/hostItYourself/src/hostItYourself.admin.service.ts`

```typescript
// ✅ Manual payment link notification
activity: 'EXITING_USER_SUBSCRIPTION_LINK'
```

### ❌ What's MISSING:

#### 1. **Autopay Order Creation Notification**
When autopay order is created, user should be notified:
```
"Your subscription payment of ₹X will be automatically charged on [date]"
```

#### 2. **Autopay Failure Notification** 
If autopay fails, notify user:
```
"Autopay failed. Please pay manually: [payment link]"
```

#### 3. **Due Reminder Before Autopay**
2-3 days before autopay, remind user:
```
"Your subscription of ₹X will be charged on [date]"
```

#### 4. **Recurring Billing Cron Job Not Active**
The cron job is commented out - not running automatically!

## 🚀 Complete Implementation Needed

### Step 1: Enable Recurring Billing Cron Job

**Update:** `apps/schedule/src/schedule.service.ts`

```typescript
@Cron(CronExpression.EVERY_DAY_AT_9AM) // ← Uncomment this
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

        // Only process if it's month 2 or later
        if (monthsDiff >= 1) {
          // Check if there's a pending due for this month
          const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
          
          const pendingDue = await this.hostDueRepository.getHostDueByDateRange(
            planSetting._id,
            currentMonth,
          );

          if (pendingDue && pendingDue.dueStatus !== DueStatus.PAID) {
            // ✅ ADD: Send reminder before attempting autopay
            await this.sendAutopayReminder(planSetting, pendingDue);
            
            // Process recurring billing via recurring service
            const recurringService = new HostItYourselfRecurringService(
              {
                hostPlanSettingRepository: this.hostPlanSettingRepository,
                hostDueRepository: this.hostDueRepository
              },
              this.razorpayService
            );
            
            await recurringService.processRecurringBilling(planSetting._id);
            
            // ✅ ADD: Send autopay order created notification
            await this.sendAutopayOrderNotification(planSetting, pendingDue);
            
            // ✅ ADD: Log autopay attempt
            await this.hostDueRepository.addPaymentLog(pendingDue._id, {
              timestamp: new Date(),
              status: 'autopay_initiated',
              paymentMethod: 'razorpay_autopay',
              amount: pendingDue.totalAmount,
              notes: 'Autopay order created for existing user'
            });
            
            console.log(`Processed recurring billing for: ${planSetting._id}`);
          }
        }
      } catch (error) {
        console.error(`Error processing recurring billing for ${planSetting._id}:`, error);
        
        // ✅ ADD: Send autopay failure notification
        await this.sendAutopayFailureNotification(planSetting, error);
      }
    }

    console.log('Recurring billing job completed.');
  } catch (error) {
    console.error('Recurring billing job error:', error);
  }
}

// ✅ ADD: Helper method for autopay reminder
private async sendAutopayReminder(planSetting: any, due: any) {
  const hostData = await lastValueFrom(
    this.authService.send('getHostById', planSetting.host)
  );
  
  await lastValueFrom(
    this.notificationService.send('triggerActivity', {
      activity: 'AUTOPAY_REMINDER',
      context: {
        toMail: hostData.email,
        hostName: hostData.fullName,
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
}

// ✅ ADD: Helper method for autopay order notification
private async sendAutopayOrderNotification(planSetting: any, due: any) {
  const hostData = await lastValueFrom(
    this.authService.send('getHostById', planSetting.host)
  );
  
  await lastValueFrom(
    this.notificationService.send('triggerActivity', {
      activity: 'AUTOPAY_ORDER_CREATED',
      context: {
        toMail: hostData.email,
        hostName: hostData.fullName,
        amount: due.totalAmount,
        chargeDate: due.dueDate,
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
      chargeDate: due.dueDate
    }
  });
}

// ✅ ADD: Helper method for autopay failure notification
private async sendAutopayFailureNotification(planSetting: any, error: any) {
  const hostData = await lastValueFrom(
    this.authService.send('getHostById', planSetting.host)
  );
  
  const hostDueList = await this.hostDueRepository.getLatestHostDue(planSetting._id);
  const due = hostDueList?.[0];
  
  if (!due) return;
  
  // Create manual payment link
  const paymentLink = await this.razorpayService.createPaymentLinkAutoPay(
    {
      name: hostData.fullName,
      email: hostData.email,
      phone: hostData.mobile
    },
    {
      amount: due.totalAmount,
      description: 'Subscription Payment - Autopay Failed',
      receipt: `AUTOPAY_FAIL_${due._id}_${Date.now()}`,
      notes: {
        dueId: due._id.toString(),
        autopayFailed: true
      }
    },
    due.totalAmount
  );
  
  await lastValueFrom(
    this.notificationService.send('triggerActivity', {
      activity: 'AUTOPAY_FAILED',
      context: {
        toMail: hostData.email,
        hostName: hostData.fullName,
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
}
```

### Step 2: Update Webhook to Log Autopay Success

**Update:** `apps/hostItYourself/src/hostItYourself.webhook.controller.ts`

```typescript
// In payment.authorized handler for existing users
if(isExitingUser && hostDue.dueType !== DueTypes.CHANNEL_MANAGER_DUE){
  try{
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
    
    // ✅ ADD: Log autopay success
    await this.hostItYourselfAdminService.addPaymentLogToDue(
      hostDue._id,
      {
        timestamp: new Date(),
        status: 'autopay_success',
        paymentId: paymentId,
        paymentMethod: 'razorpay_autopay',
        amount: paymentData.amount / 100,
        transactionId: body.payload.payment.entity.order_id,
        gatewayResponse: paymentData,
        notes: 'Autopay successful for existing user'
      }
    );
    
    // ✅ ADD: Log notification
    await this.hostItYourselfAdminService.addNotificationLogToDue(
      hostDue._id,
      {
        timestamp: new Date(),
        type: 'email',
        channel: 'payment_success',
        recipient: hostDue.hostEmail,
        status: 'sent',
        templateName: 'EXITING_USER_SUBSCRIPTION_AFTER_PAYMENT',
        content: {
          totalAmount: hostDue.totalAmount,
          billingDate: hostDue.billDate
        }
      }
    );
    
  }catch(error){
    // Log failed notification
    await this.hostItYourselfAdminService.addNotificationLogToDue(
      hostDue._id,
      {
        timestamp: new Date(),
        type: 'email',
        channel: 'payment_success',
        recipient: hostDue.hostEmail,
        status: 'failed',
        errorMessage: error.message
      }
    );
  }
}
```

## 📧 Required Email Templates

Add these to notification service:

### 1. **AUTOPAY_REMINDER**
```
Subject: Upcoming Payment - Your Subscription Renewal

Hi {hostName},

Your Homeyhuts subscription of ₹{amount} will be automatically charged on {dueDate}.

This payment will be processed using your saved UPI mandate.

Thank you!
```

### 2. **AUTOPAY_ORDER_CREATED**
```
Subject: Payment Order Created - Subscription Renewal

Hi {hostName},

We've created a payment order for your subscription renewal of ₹{amount}.

This will be automatically charged on {chargeDate} using your UPI autopay.

Thank you!
```

### 3. **AUTOPAY_FAILED**
```
Subject: Action Required - Autopay Failed

Hi {hostName},

We couldn't process your subscription payment of ₹{amount} automatically.

Please complete the payment manually: {paymentLink}

Error: {errorMessage}

Thank you!
```

## Summary

### Current State:
- ✅ Recurring billing service exists
- ✅ Payment webhook handles existing users
- ✅ Payment success notification exists
- ❌ Cron job is COMMENTED OUT (not running)
- ❌ No autopay order notification
- ❌ No autopay failure notification
- ❌ No logging for autopay events

### Needed Actions:
1. ✅ Uncomment and update recurring billing cron job
2. ✅ Add autopay reminder notification
3. ✅ Add autopay order created notification
4. ✅ Add autopay failure notification
5. ✅ Add payment logging for autopay
6. ✅ Add notification logging for all emails
7. ✅ Create email templates

Would you like me to implement these changes?
