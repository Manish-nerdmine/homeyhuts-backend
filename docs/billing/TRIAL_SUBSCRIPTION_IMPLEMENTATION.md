# Trial Period & Subscription Reminder Implementation

## Overview
This document describes the implementation of the trial period and subscription reminder system for Homeyhuts hosts.

## Implementation Timeline

### Trial Period Flow:
1. **Day 0**: Host signs up → Trial starts (14 days)
2. **Day 1-11**: Free trial period (FREE_TRIAL status)
3. **Day 12 (2 days before end)**: 
   - System creates Razorpay payment link
   - Creates TRIAL_DUE record with actual subscription amount
   - Sends Email + WhatsApp notifications
4. **Day 14**: Trial ends
5. **Day 14+**: If unpaid → System sends overdue reminders (to be implemented)

---

## Changes Implemented

### 1. Enhanced Enums & Constants
**File**: `libs/common/src/constants/services.ts`

#### Added to `DueTypes` enum:
```typescript
TRIAL_DUE = 'TRIAL_DUE'
```

#### Added to `DueStatus` enum:
```typescript
FREE_TRIAL = 'FREE_TRIAL'
```

**Purpose**: 
- `TRIAL_DUE`: Tracks trial period dues specifically
- `FREE_TRIAL`: Marks the initial trial period due (Day 1-14) with ₹0 amount

---

### 2. Notification Templates
**File**: `libs/common/src/constants/config.ts`

#### Email Templates Added:
```typescript
trialEndingReminder: {
  name: 'trial-ending-reminder.hbs',
  subject: 'Your Homeyhuts Trial Period Ends Soon - Complete Payment to Continue',
},
trialOverdueReminder: {
  name: 'trial-overdue-reminder.hbs',
  subject: 'Action Required: Your Homeyhuts Channel Manager Subscription Payment is Overdue',
}
```

#### WhatsApp Templates Added:
```typescript
trial_ending_reminder: {
  templateName: 'trial_ending_reminder',
},
trial_overdue_reminder: {
  templateName: 'trial_overdue_reminder',
}
```

**Note**: WhatsApp templates need to be configured on Meta Business Suite.

---

### 3. HostDue Schema Updates
**File**: `libs/common/src/models/hostItYourself/hostDue.schema.ts`

#### New Fields Added:
```typescript
@Prop({ type: String, required: false })
paymentLink?: string;

@Prop({ type: String, required: false })
razorpayPaymentLinkId?: string;
```

**Purpose**: Store Razorpay payment link URLs and IDs for easy retrieval.

---

### 4. HostDue Repository Updates
**File**: `libs/common/src/repositories/hostItYourself/hostDue.repository.ts`

#### Updated Method:
```typescript
async createHostDue(
  // ... existing parameters
  paymentLink?: string,
  razorpayPaymentLinkId?: string,
)
```

**Purpose**: Support storing payment links when creating dues.

---

### 5. Trial Period Due Creation
**File**: `apps/hostItYourself/src/hostItYourself.admin.service.ts`

#### Updated `planCreate` method:
- Creates initial due with status: `FREE_TRIAL`
- Uses `DueTypes.TRIAL_DUE`
- Sets `dueFromDate` = Trial Start Date (Day 1)
- Sets `dueToDate` = Trial End Date (Day 14)
- Amount = ₹0 during trial period

**Purpose**: Properly track the trial period with correct dates and status.

---

### 6. Cron Job - Trial Ending Reminder
**File**: `apps/schedule/src/schedule.service.ts`

#### New Method: `sendTrialEndingReminders()`
- **Runs**: Daily at 9 AM (`@Cron(CronExpression.EVERY_DAY_AT_9AM)`)
- **Triggers**: 2 days before trial expiration

#### Process Flow:
1. Find all hosts whose trial ends in exactly 2 days
2. For each host:
   a. Get host details from auth service
   b. Get property count for the host
   c. Fetch subscription plan with price rules
   d. Calculate amount based on property count and price rules
   e. Create Razorpay payment link (valid 15 days)
   f. Create `TRIAL_DUE` record with actual subscription amount
   g. Send email notification with payment link
   h. Send WhatsApp notification (commented out, awaiting template)
   i. Mark `trialAutoSubscriptionCreated = true`

#### Amount Calculation Logic:
```typescript
// Find matching price rule based on property count
const priceRule = planDetails[0].priceRules?.find(rule => 
  propertyCount >= rule.quantityFrom && propertyCount <= rule.quantityTo
);

// Calculate amounts
const amount = priceRule 
  ? (propertyCount * Number(priceRule.amount)) 
  : Number(planDetails[0].priceRules[0].amount);

const tax = priceRule 
  ? (propertyCount * Number(priceRule.gstAmount)) 
  : Number(planDetails[0].priceRules[0].gstAmount);

const totalAmount = amount + tax;
```

---

## Configuration Details

### Payment Link Settings
- **Validity**: 15 days from creation
- **Type**: Razorpay UPI AutoPay link
- **Description**: "Homeyhuts Channel Manager Subscription"
- **Receipt Format**: `TRIAL_{hostPlanSettingId}_{timestamp}`

### Notification Context
The email/WhatsApp notifications receive:
```typescript
{
  toMail: customerData.email,
  hostName: customerData.name,
  trialEndDate: 'DD/MM/YYYY',
  paymentLink: 'https://rzp.io/xxx',
  amount: totalAmount,
  propertyCount: count,
}
```

---

## Database Schema Changes

### HostDue Collection
```typescript
{
  // ... existing fields
  dueType: 'TRIAL_DUE',           // NEW: Identifies trial dues
  dueStatus: 'FREE_TRIAL',        // NEW: Marks trial period
  dueFromDate: trialStartDate,    // Trial period start
  dueToDate: trialEndDate,        // Trial period end
  paymentLink: 'https://...',     // NEW: Payment URL
  razorpayPaymentLinkId: 'plink_xxx', // NEW: Razorpay link ID
}
```

### HostPlanSetting Collection
```typescript
{
  isTrialPeriod: true,
  trialStartDate: Date,
  trialEndDate: Date,
  trialAutoSubscriptionCreated: false, // Set to true after reminder sent
}
```

---

## Next Steps (To Be Implemented)

### 1. Email Templates
Create the actual Handlebars templates:
- `apps/notifications/templates/trial-ending-reminder.hbs`
- `apps/notifications/templates/trial-overdue-reminder.hbs`

### 2. WhatsApp Template Approval
- Get `trial_ending_reminder` approved on Meta Business Suite
- Get `trial_overdue_reminder` approved on Meta Business Suite
- Update template parameters as per Meta's approval

### 3. Overdue Reminders (Optional)
Implement cron job for sending overdue reminders after trial expires:
- Day 14+ (after trial ends)
- Send 4 reminders: Before due date, on due date, 2 days after, 7 days after
- Use existing payment link from TRIAL_DUE

### 4. Channel Manager Disconnection (Optional)
- Decide on grace period after trial ends
- Implement automatic disconnection if payment not received
- Create manual admin controls for disconnection

---

## Testing Checklist

- [ ] Verify `FREE_TRIAL` status is set on trial start
- [ ] Confirm trial due dates (dueFrom = Day 1, dueTo = Day 14)
- [ ] Test cron job triggers 2 days before trial end
- [ ] Verify payment link creation with correct amount
- [ ] Check amount calculation based on property count
- [ ] Confirm email notification sent with payment link
- [ ] Verify `trialAutoSubscriptionCreated` flag update
- [ ] Test payment link validity (15 days)
- [ ] Verify all fields saved in HostDue

---

## API Integration Points

### Microservices Called:
1. **AUTH_SERVICE**:
   - `getHostById`: Get host details
   
2. **PROPERTY_SERVICE**:
   - `getPropertyCountByHost`: Get active property count
   
3. **NOTIFICATIONS_SERVICE**:
   - `triggerActivity('TRIAL_ENDING_REMINDER')`: Send email
   - `triggerActivity('TRIAL_ENDING_REMINDER_WA')`: Send WhatsApp (commented)

### External Services:
1. **Razorpay**:
   - `createPaymentLinkAutoPay()`: Create UPI autopay payment link

---

## Environment Variables
No new environment variables required. Uses existing Razorpay configuration.

---

## Logs & Monitoring
The cron job logs:
- Number of hosts found with expiring trials
- Success/failure for each host processed
- Payment link creation status
- Notification sending status
- Any errors encountered

**Sample Log Output**:
```
Starting trial ending reminder job...
Found 5 hosts with expiring trials
Trial ending reminder sent to host@example.com
Trial ending reminder job completed.
```

---

## Summary

This implementation provides a comprehensive trial period management system that:
1. ✅ Tracks trial periods with proper status (`FREE_TRIAL`)
2. ✅ Creates payment reminders 2 days before trial expiration
3. ✅ Generates Razorpay payment links automatically
4. ✅ Calculates subscription amounts based on property count
5. ✅ Sends email notifications to hosts
6. ✅ Maintains audit trail with TRIAL_DUE records
7. ✅ Prevents duplicate reminders with `trialAutoSubscriptionCreated` flag

**Status**: ✅ **Ready for Testing**

**Note**: WhatsApp notifications are commented out pending Meta Business Suite template approval.
