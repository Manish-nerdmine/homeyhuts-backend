# Admin Alert System for Booking Failures — Complete Documentation

> **Document Version:** 1.0  
> **Last Updated:** $(date)  
> **Service:** Booking Microservice / Schedule Microservice  
> **Priority:** HIGH  
> **Status:** Proposed

---

## Table of Contents

1. [Overview](#1-overview)
2. [Current Booking Flow Analysis](#2-current-booking-flow-analysis)
3. [Failure Scenarios & Detection Logic](#3-failure-scenarios--detection-logic)
4. [Proposed Architecture](#4-proposed-architecture)
5. [Schema Changes](#5-schema-changes)
6. [New Files & Modules](#6-new-files--modules)
7. [Scheduler Implementation](#7-scheduler-implementation)
8. [Alert Templates](#8-alert-templates)
9. [Admin Dashboard API](#9-admin-dashboard-api)
10. [Implementation Phases](#10-implementation-phases)
11. [Testing Strategy](#11-testing-strategy)
12. [Environment Variables](#12-environment-variables)
13. [Existing Code References](#13-existing-code-references)

---

## 1. Overview

### 1.1 Problem Statement

The HomeyHuts booking system involves a multi-step pipeline:

```
Guest Initiates Booking → Razorpay Order Created → Payment → Webhook Received →
Status Updated → Dates Blocked → Notifications Sent → Channel Manager Synced
```

If **any step** in this pipeline fails silently, it can result in:
- Guest charged but booking not confirmed
- Dates not blocked → **double bookings**
- Host/guest not notified → **bad experience**
- Channel manager not synced → **OTA overbooking**
- Failed payment with no refund initiated

Currently, there is **no automated monitoring** for these intermediate failure states. This document proposes a comprehensive Admin Alert System to detect and report all booking pipeline failures.

### 1.2 Objectives

| Objective | Description |
|-----------|-------------|
| **Real-time detection** | Identify stuck/failed bookings within 5–10 minutes |
| **Multi-channel alerts** | Send alerts via Email + WhatsApp to admin team |
| **Failure classification** | Categorize failures by type for targeted resolution |
| **Dashboard visibility** | Provide admin API endpoints for monitoring |
| **Audit trail** | Log all alert history for debugging |

---

## 2. Current Booking Flow Analysis

### 2.1 Booking Creation (`booking.service.ts`)

**File:** `apps/booking/src/booking.service.ts` → `createBooking()` (Line ~140)

```
Step 1: Validate user phone/email → authClient.send('update-phone'/'update-email')
Step 2: Validate check-in date (must be today or future)
Step 3: Validate promo code (if any)
Step 4: Resolve property by serialId → propertyClient.send('bookingPropertyId')
Step 5: Get property details for booking → propertyClient.send('propertyDetailsForBooking')
Step 6: Validate instant booking, availability, cancellation policy
Step 7: Calculate commissions (half-service, TDS, service-fee-tax, razorpay-fee/tax)
Step 8: Calculate payout details → getPayoutDetails()
Step 9: Create booking record → bookingRespository.createBooking()
         → bookingStatus: 'created' (default)
         → bookingType: 'HH_BOOKING' (default)
Step 10: Create booking commission → bookingCommissionService.createBookingCommission()
Step 11: Create Razorpay order → razorpayService.createOrder()
Step 12: Save order data → updateBooking({ bookingData: order })
Step 13: Return { orderId, bookingNumber, formattedBookingId, bookingId, ... }
```

**Return to Frontend:** Guest receives `orderId` + `bookingId` to proceed with Razorpay checkout.

**🔴 Failure Point 1:** If Razorpay order creation fails at Step 11, booking record exists with `bookingStatus: 'created'` but no `bookingData` (no orderId).

### 2.2 Payment Webhook Processing (`webHook.service.ts`)

**File:** `apps/booking/src/webHook/webHook.service.ts` → `createWebHook()` (Line ~85)

#### 2.2.1 Event: `payment.authorized`

For **REQUESTED_BOOKING** (`bookingType === 'REQUESTED_BOOKING'`):
```
Step 1: Update booking → bookingStatus: 'created', ConfirmationPipeline: [PENDING], paymentStatus/paymentData/paymentId
Step 2: Block dates → propertyClient.send('blockBookingDate', { blockType: 'BOOKING_REQUEST' })
Step 3: Send booking request notification → sendBookingRequestNotification()
Step 4: Handle cluster properties → block dates on affected properties
Step 5: Sync channel manager → channelManagerXClient.send('hhAvailability')
```

For **Regular Booking** (`bookingType !== 'REQUESTED_BOOKING'`):
```
Step 1: Block dates → propertyClient.send('blockBookingDate', { blockType: 'BOOKING' })
Step 2: If block returns FALSE (overlap detected):
   → Create refund → razorpayService.createRefund()
   → Create refund record → bookingRefundService.createBookingRefund()
   → Update booking → bookingStatus: 'cancelled' + cancellationDetail
Step 3: If block returns TRUE (success):
   → Update booking → bookingStatus: 'success', paymentStatus, paymentData, bookingDate, paymentId
   → Cancel overlapping payment links
   → Update confirmation pipeline
Step 4: Handle cluster properties → block dates on affected properties
Step 5: Sync channel manager → channelManagerXClient.send('hhAvailability')
Step 6: Send confirmation notifications:
   → Email to guest (with booking receipt PDF)
   → WhatsApp to guest (USER_STAY_DETAILS)
   → WhatsApp to host/property-owner (OWNER_BOOKING_WHATAPP_NOTIFICATION)
   → WhatsApp to sales team (SALES_BOOKING_WHATAPP_NOTIFICATION)
   → Schedule check-in reminder (48h before)
   → Schedule rating reminder (1h after checkout)
```

#### 2.2.2 Event: `payment.captured`
```
→ Update paymentStatus, paymentData, paymentMode, paymentType
→ Cancel overlapping payment links
```

#### 2.2.3 Event: `payment.failed`
```
→ Skip if already SUCCESS or different paymentId
→ Update bookingStatus: 'failed', ConfirmationPipeline: [FAILED]
```

#### 2.2.4 Events: `refund.created / refund.processed / refund.failed`
```
→ Update bookingStatus: 'cancelled', paymentStatus: 'refund'
→ Create booking refund record
```

#### 2.2.5 Events: `payment_link.paid / payment_link.expired / payment_link.cancelled`
```
→ Update paymentData, update payment link status
```

### 2.3 Key Enums

| Enum | Values |
|------|--------|
| `BookingStatus` | `created`, `success`, `failed`, `cancelled`, `BDC-Removed` |
| `BookingType` | `REQUESTED_BOOKING`, `HH_BOOKING`, `CHANNEL_BOOKING`, `AI_BOOKING` |
| `PaymentStatus` | `success`, `failed`, `refund` |
| `PaymentType` | `razorpay`, `admin` |
| `BlockType` | `BOOKING`, `BOOKING_REQUEST`, `BLOCK` |

---

## 3. Failure Scenarios & Detection Logic

### 3.1 Scenario 1: Order Created → No Payment (Abandoned Checkout)

| Field | Detail |
|-------|--------|
| **Description** | Razorpay order created, guest didn't complete payment within timeout |
| **Detection Query** | `bookingStatus === 'created' AND bookingData exists AND paymentId === null AND bookingDate > (now - 10min)` |
| **Timeout** | 10 minutes after booking creation |
| **Severity** | ⚠️ MEDIUM |
| **Action** | Alert admin + optionally expire the Razorpay order |

```javascript
// Detection Logic
{
  bookingStatus: 'created',
  bookingData: { $exists: true, $ne: null },    // Razorpay order was created
  paymentId: { $exists: false },                 // No payment made
  bookingType: { $in: ['HH_BOOKING', 'AI_BOOKING'] },
  createdAt: { 
    $lte: new Date(Date.now() - 10 * 60 * 1000),  // Older than 10 min
    $gte: new Date(Date.now() - 60 * 60 * 1000),  // Within last 1 hour (avoid stale)
  }
}
```

### 3.2 Scenario 2: Payment Done → Webhook Not Received

| Field | Detail |
|-------|--------|
| **Description** | Guest paid on Razorpay but webhook never arrived |
| **Detection Query** | `bookingStatus === 'created' AND bookingData exists AND paymentData === null AND createdAt > (now - 15min)` |
| **Timeout** | 15 minutes after order creation |
| **Severity** | 🔴 HIGH |
| **Action** | Verify payment on Razorpay API → if paid, trigger manual webhook processing |

```javascript
// Detection Logic - Cross-check with Razorpay
{
  bookingStatus: 'created',
  bookingData: { $exists: true, $ne: null },
  paymentData: { $exists: false },               // No webhook data
  paymentId: { $exists: false },                  // No payment recorded
  bookingType: { $in: ['HH_BOOKING', 'REQUESTED_BOOKING'] },
  createdAt: {
    $lte: new Date(Date.now() - 15 * 60 * 1000),  // Older than 15 min
    $gte: new Date(Date.now() - 2 * 60 * 60 * 1000), // Within last 2 hours
  }
}
// THEN: Call razorpayService to check order status via Razorpay API
// If order.status === 'paid' → CRITICAL ALERT (webhook missed)
```

### 3.3 Scenario 3: Webhook Received → Status Not Updated to SUCCESS

| Field | Detail |
|-------|--------|
| **Description** | Payment webhook arrived but booking status remains 'created' (not updated to 'success') |
| **Detection Query** | `bookingStatus === 'created' AND paymentData exists AND paymentId exists` |
| **Timeout** | 5 minutes after payment |
| **Severity** | 🔴 CRITICAL |
| **Action** | Immediate admin alert — possible code error in webhook processing |

```javascript
// Detection Logic
{
  bookingStatus: 'created',
  paymentData: { $exists: true, $ne: null },      // Webhook data received
  paymentId: { $exists: true, $ne: null },         // Payment ID recorded
  bookingType: { $ne: 'REQUESTED_BOOKING' },       // Exclude booking requests (they stay 'created')
  createdAt: {
    $lte: new Date(Date.now() - 5 * 60 * 1000),
    $gte: new Date(Date.now() - 2 * 60 * 60 * 1000),
  }
}
```

### 3.4 Scenario 4: Booking SUCCESS → Dates Not Blocked

| Field | Detail |
|-------|--------|
| **Description** | Booking marked as success but block date API failed silently |
| **Detection Query** | `bookingStatus === 'success' AND check block dates collection for property+date range` |
| **Timeout** | 10 minutes after success status |
| **Severity** | 🔴 CRITICAL — Risk of double booking |
| **Action** | Immediate alert + auto-retry block date API |

```javascript
// Detection Logic (Two-step)
// Step 1: Get successful bookings from last 30 minutes
const recentSuccessBookings = await bookingModel.find({
  bookingStatus: 'success',
  updatedAt: { 
    $gte: new Date(Date.now() - 30 * 60 * 1000),
    $lte: new Date(Date.now() - 5 * 60 * 1000),
  }
});

// Step 2: For each, verify block dates exist
for (const booking of recentSuccessBookings) {
  const blockExists = await propertyClient.send('checkBlockDateExists', {
    propertyId: booking.propertyId,
    startDate: booking.checkInDate,
    endDate: booking.checkOutDate,
    bookingId: booking._id,
  });
  if (!blockExists) {
    // CRITICAL ALERT - dates not blocked
  }
}
```

### 3.5 Scenario 5: Booking SUCCESS → Notifications Not Sent

| Field | Detail |
|-------|--------|
| **Description** | Booking confirmed but email/WhatsApp notifications failed |
| **Detection Logic** | Check notification logs / activity logs for the bookingId |
| **Timeout** | 15 minutes after success |
| **Severity** | ⚠️ MEDIUM |
| **Action** | Alert admin + optionally retry notification |

```javascript
// Detection Logic (requires notification tracking)
// Option A: Add a 'notificationsSent' flag to booking schema
{
  bookingStatus: 'success',
  notificationsSent: { $ne: true },
  updatedAt: {
    $lte: new Date(Date.now() - 15 * 60 * 1000),
    $gte: new Date(Date.now() - 2 * 60 * 60 * 1000),
  }
}

// Option B: Query notification service for booking activity logs
```

### 3.6 Scenario 6: Payment Failed → No Refund Initiated (Block Overlap)

| Field | Detail |
|-------|--------|
| **Description** | Block date returned false (overlap), payment made, but refund not created |
| **Detection Query** | `bookingStatus !== 'cancelled' AND blockDateOverlap flag AND no refundData` |
| **Timeout** | 10 minutes |
| **Severity** | 🔴 CRITICAL — Guest money stuck |
| **Action** | Immediate alert + auto-retry refund |

```javascript
// Detection Logic
// Bookings where payment was authorized but block date failed and no refund was issued
{
  paymentId: { $exists: true, $ne: null },
  paymentData: { $exists: true, $ne: null },
  bookingStatus: { $nin: ['success', 'cancelled', 'failed'] },
  refundData: { $exists: false },
  createdAt: {
    $lte: new Date(Date.now() - 10 * 60 * 1000),
    $gte: new Date(Date.now() - 2 * 60 * 60 * 1000),
  }
}
```

### 3.7 Scenario 7: Channel Manager Sync Failed

| Field | Detail |
|-------|--------|
| **Description** | Booking confirmed + dates blocked but channex availability not synced |
| **Detection Logic** | Check channex sync logs or add `channelManagerSynced` flag |
| **Timeout** | 15 minutes after success |
| **Severity** | 🔴 HIGH — Risk of OTA overbooking |
| **Action** | Alert admin + auto-retry channex sync |

```javascript
// Detection Logic (requires channelManagerSynced tracking field)
{
  bookingStatus: 'success',
  channelManagerSynced: { $ne: true },
  updatedAt: {
    $lte: new Date(Date.now() - 15 * 60 * 1000),
    $gte: new Date(Date.now() - 2 * 60 * 60 * 1000),
  }
}
```

---

## 4. Proposed Architecture

### 4.1 High-Level Design

```
┌─────────────────────────────────────────────────────────────────┐
│                    SCHEDULE MICROSERVICE                         │
│                                                                 │
│  ┌──────────────────────────────────┐                           │
│  │  @Cron(EVERY_5_MINUTES)          │                           │
│  │  BookingAlertScheduler           │                           │
│  │                                  │                           │
│  │  1. Query stuck bookings         │──── TCP ───► BOOKING_SVC  │
│  │  2. Classify failure type        │                           │
│  │  3. Check if alert already sent  │──── TCP ───► PROPERTY_SVC │
│  │  4. Send alerts (Email+WA)       │                           │
│  │  5. Log alert history            │──── TCP ───► NOTIF_SVC    │
│  │  6. Auto-retry (if applicable)   │                           │
│  └──────────────────────────────────┘                           │
│                                                                 │
│  ┌──────────────────────────────────┐                           │
│  │  BookingAlertRepository          │                           │
│  │  - bookingAlerts collection      │                           │
│  │  - alertHistory + deduplication  │                           │
│  └──────────────────────────────────┘                           │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    BOOKING MICROSERVICE                          │
│                                                                 │
│  ┌──────────────────────────────────┐                           │
│  │  BookingAlertService             │                           │
│  │                                  │                           │
│  │  TCP Handlers:                   │                           │
│  │  - getStuckBookings              │                           │
│  │  - getPaymentMismatchBookings    │                           │
│  │  - getUnblockedBookings          │                           │
│  │  - verifyRazorpayOrderStatus     │                           │
│  │  - retryBlockDates               │                           │
│  │  - retryNotifications            │                           │
│  └──────────────────────────────────┘                           │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 Alert Flow

```
Cron Trigger (Every 5 min)
    │
    ▼
Query Booking DB for each failure scenario
    │
    ▼
For each stuck booking:
    │
    ├── Check BookingAlert collection (deduplication)
    │   └── If alert already sent within last 30 min → SKIP
    │
    ├── Classify failure type + severity
    │
    ├── Send Email Alert → NOTIFICATIONS_SERVICE ('triggerActivity' → 'BOOKING_FAILURE_ALERT')
    │
    ├── Send WhatsApp Alert → NOTIFICATIONS_SERVICE ('triggerActivity' → 'BOOKING_FAILURE_ALERT_WA')
    │
    ├── Auto-retry (if applicable):
    │   ├── Retry block dates → PROPERTY_SERVICE
    │   ├── Retry notifications → NOTIFICATIONS_SERVICE
    │   └── Retry channel sync → CHANNEL_MANAGER_X_SERVICE
    │
    └── Save alert record → BookingAlertRepository
```

---

## 5. Schema Changes

### 5.1 New Schema: `BookingAlert`

**File:** `libs/common/src/models/bookingAlert.schema.ts`

```typescript
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum AlertType {
  PAYMENT_TIMEOUT = 'PAYMENT_TIMEOUT',           // Scenario 1
  WEBHOOK_NOT_RECEIVED = 'WEBHOOK_NOT_RECEIVED',  // Scenario 2
  STATUS_NOT_UPDATED = 'STATUS_NOT_UPDATED',       // Scenario 3
  DATES_NOT_BLOCKED = 'DATES_NOT_BLOCKED',         // Scenario 4
  NOTIFICATIONS_FAILED = 'NOTIFICATIONS_FAILED',   // Scenario 5
  REFUND_NOT_INITIATED = 'REFUND_NOT_INITIATED',   // Scenario 6
  CHANNEL_SYNC_FAILED = 'CHANNEL_SYNC_FAILED',     // Scenario 7
}

export enum AlertSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum AlertStatus {
  OPEN = 'OPEN',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  RESOLVED = 'RESOLVED',
  AUTO_RESOLVED = 'AUTO_RESOLVED',
}

@Schema({ timestamps: true, collection: 'bookingAlerts' })
export class BookingAlert extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Booking', required: true, index: true })
  bookingId: Types.ObjectId;

  @Prop({ type: String })
  formattedBookingId: string;

  @Prop({ type: String, enum: Object.values(AlertType), required: true })
  alertType: string;

  @Prop({ type: String, enum: Object.values(AlertSeverity), required: true })
  severity: string;

  @Prop({ type: String, enum: Object.values(AlertStatus), default: 'OPEN' })
  status: string;

  @Prop({ type: String })
  description: string;

  @Prop({ type: Object })
  bookingSnapshot: Record<string, any>; // Snapshot of booking state at alert time

  @Prop({ type: Object })
  razorpayVerification: Record<string, any>; // Razorpay API check result

  @Prop({ type: [Object], default: [] })
  alertHistory: Array<{
    timestamp: Date;
    channel: string;    // 'email' | 'whatsapp'
    recipient: string;
    status: string;     // 'sent' | 'failed'
  }>;

  @Prop({ type: [Object], default: [] })
  retryHistory: Array<{
    timestamp: Date;
    action: string;     // 'block_dates' | 'send_notification' | 'channel_sync' | 'refund'
    status: string;     // 'success' | 'failed'
    error?: string;
  }>;

  @Prop({ type: Number, default: 0 })
  alertCount: number; // Number of times alert was sent

  @Prop({ type: Number, default: 0 })
  retryCount: number;

  @Prop({ type: Date })
  resolvedAt: Date;

  @Prop({ type: String })
  resolvedBy: string; // 'system' | admin userId

  @Prop({ type: String })
  resolutionNote: string;

  @Prop({ type: Types.ObjectId, ref: 'Property' })
  propertyId: Types.ObjectId;

  @Prop({ type: String })
  propertyName: string;

  @Prop({ type: Types.ObjectId })
  userId: Types.ObjectId; // Guest userId

  @Prop({ type: String })
  guestName: string;

  @Prop({ type: String })
  guestPhone: string;

  @Prop({ type: String })
  guestEmail: string;
}

export const BookingAlertSchema = SchemaFactory.createForClass(BookingAlert);

// Indexes for efficient querying
BookingAlertSchema.index({ alertType: 1, status: 1 });
BookingAlertSchema.index({ bookingId: 1, alertType: 1 }, { unique: true });
BookingAlertSchema.index({ createdAt: 1 });
BookingAlertSchema.index({ severity: 1, status: 1 });
```

### 5.2 Booking Schema Additions (Optional Tracking Fields)

Add these fields to `libs/common/src/models/booking.schema.ts`:

```typescript
// Add to existing Booking schema for better tracking
@Prop({ type: Boolean, default: false })
notificationsSent: boolean;

@Prop({ type: Boolean, default: false })
channelManagerSynced: boolean;

@Prop({ type: Boolean, default: false })
datesBlocked: boolean;

@Prop({ type: Date })
webhookReceivedAt: Date;

@Prop({ type: [Object], default: [] })
pipelineTimeline: Array<{
  step: string;        // 'order_created' | 'payment_authorized' | 'dates_blocked' | 'status_updated' | 'notifications_sent' | 'channel_synced'
  timestamp: Date;
  status: string;      // 'success' | 'failed'
  error?: string;
}>;
```

---

## 6. New Files & Modules

### 6.1 File Structure

```
apps/
  booking/
    src/
      bookingAlert/
        bookingAlert.module.ts         # Module definition
        bookingAlert.service.ts        # TCP handlers for alert queries
        bookingAlert.repository.ts     # DB operations for BookingAlert
        bookingAlert.controller.ts     # TCP message patterns
        dto/
          getAlerts.dto.ts             # Query DTOs
          updateAlert.dto.ts           # Resolve/acknowledge DTOs

  schedule/
    src/
      bookingAlertScheduler/
        bookingAlertScheduler.module.ts
        bookingAlertScheduler.service.ts   # Main cron job + alert logic

libs/
  common/
    src/
      models/
        bookingAlert.schema.ts         # New schema (see Section 5.1)
      constants/
        services.ts                    # Add AlertType, AlertSeverity, AlertStatus enums
```

### 6.2 Module Registration

**In `apps/booking/src/booking.module.ts`:**
```typescript
import { BookingAlertModule } from './bookingAlert/bookingAlert.module';

@Module({
  imports: [
    // ... existing imports
    BookingAlertModule,
  ],
})
```

**In `apps/schedule/src/schedule.module.ts`:**
```typescript
import { BookingAlertSchedulerModule } from './bookingAlertScheduler/bookingAlertScheduler.module';

@Module({
  imports: [
    // ... existing imports
    BookingAlertSchedulerModule,
  ],
})
```

---

## 7. Scheduler Implementation

### 7.1 Main Scheduler Service

**File:** `apps/schedule/src/bookingAlertScheduler/bookingAlertScheduler.service.ts`

**Pattern follows existing crons in `schedule.service.ts`** (e.g., `runRecurringBillingJob`, `sendTrialEndingReminders`)

```typescript
@Injectable()
export class BookingAlertSchedulerService {
  constructor(
    @Inject(BOOKING_SERVICE) private readonly bookingService: ClientProxy,
    @Inject(PROPERTY_SERVICE) private readonly propertyService: ClientProxy,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(AUTH_SERVICE) private readonly authService: ClientProxy,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Runs every 5 minutes to detect stuck bookings
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkBookingFailures(): Promise<void> {
    console.log(`[${new Date().toISOString()}] [BOOKING_ALERT] Starting booking failure check...`);
    
    try {
      // Run all checks in parallel
      await Promise.allSettled([
        this.checkPaymentTimeouts(),        // Scenario 1
        this.checkMissedWebhooks(),         // Scenario 2
        this.checkStatusNotUpdated(),       // Scenario 3
        this.checkDatesNotBlocked(),        // Scenario 4
        this.checkNotificationsFailed(),    // Scenario 5
        this.checkRefundNotInitiated(),     // Scenario 6
        this.checkChannelSyncFailed(),      // Scenario 7
      ]);
      
      console.log(`[${new Date().toISOString()}] [BOOKING_ALERT] Booking failure check complete`);
    } catch (error) {
      console.error(`[${new Date().toISOString()}] [BOOKING_ALERT] Error in booking failure check:`, error);
    }
  }

  /**
   * Scenario 1: Order created but no payment within 10 minutes
   */
  private async checkPaymentTimeouts(): Promise<void> {
    const stuckBookings = await lastValueFrom(
      this.bookingService.send('getStuckBookings', {
        type: 'PAYMENT_TIMEOUT',
        timeoutMinutes: 10,
        maxAgeHours: 1,
      })
    );

    for (const booking of stuckBookings) {
      await this.createAndSendAlert(booking, 'PAYMENT_TIMEOUT', 'MEDIUM');
    }
  }

  /**
   * Scenario 2: Payment done but webhook not received
   * Cross-checks with Razorpay API
   */
  private async checkMissedWebhooks(): Promise<void> {
    const stuckBookings = await lastValueFrom(
      this.bookingService.send('getStuckBookings', {
        type: 'WEBHOOK_NOT_RECEIVED',
        timeoutMinutes: 15,
        maxAgeHours: 2,
      })
    );

    for (const booking of stuckBookings) {
      // Verify with Razorpay if payment was actually made
      const razorpayStatus = await lastValueFrom(
        this.bookingService.send('verifyRazorpayOrderStatus', {
          orderId: booking.bookingData?.id,
        })
      );

      if (razorpayStatus?.status === 'paid') {
        // CRITICAL: Payment made but webhook missed
        await this.createAndSendAlert(
          booking, 'WEBHOOK_NOT_RECEIVED', 'CRITICAL',
          { razorpayVerification: razorpayStatus }
        );
      }
    }
  }

  /**
   * Scenario 3: Webhook received but status not updated
   */
  private async checkStatusNotUpdated(): Promise<void> { ... }

  /**
   * Scenario 4: Booking success but dates not blocked
   */
  private async checkDatesNotBlocked(): Promise<void> { ... }

  /**
   * Scenario 5: Notifications not sent
   */
  private async checkNotificationsFailed(): Promise<void> { ... }

  /**
   * Scenario 6: Payment received but refund not initiated on overlap
   */
  private async checkRefundNotInitiated(): Promise<void> { ... }

  /**
   * Scenario 7: Channel manager not synced
   */
  private async checkChannelSyncFailed(): Promise<void> { ... }

  /**
   * Core method: Create alert record + send notifications
   */
  private async createAndSendAlert(
    booking: any,
    alertType: string,
    severity: string,
    extra?: Record<string, any>,
  ): Promise<void> {
    // 1. Check deduplication (alert already sent for this booking+type)
    const existingAlert = await lastValueFrom(
      this.bookingService.send('getExistingAlert', {
        bookingId: booking._id,
        alertType,
      })
    );

    if (existingAlert && existingAlert.alertCount >= 3) {
      return; // Max 3 alerts per booking per failure type
    }

    if (existingAlert && (Date.now() - new Date(existingAlert.updatedAt).getTime()) < 30 * 60 * 1000) {
      return; // Don't re-alert within 30 minutes
    }

    // 2. Get property + guest details for alert context
    const propertyDetail = await lastValueFrom(
      this.propertyService.send('getPropertySerialId', booking.propertyId)
    );

    // 3. Create/update alert record
    const alert = await lastValueFrom(
      this.bookingService.send('upsertBookingAlert', {
        bookingId: booking._id,
        formattedBookingId: booking.formattedBookingId,
        alertType,
        severity,
        description: this.getAlertDescription(alertType, booking),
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
        propertyName: propertyDetail?.title,
        guestName: `${booking.bookingContactDetail?.firstName} ${booking.bookingContactDetail?.lastName}`,
        guestPhone: booking.bookingContactDetail?.phone,
        guestEmail: booking.bookingContactDetail?.email,
        ...extra,
      })
    );

    // 4. Send Email Alert to Admin
    try {
      await lastValueFrom(
        this.notificationService.send('triggerActivity', {
          activity: 'BOOKING_FAILURE_ALERT',
          context: {
            toMail: this.configService.get('ADMIN_ALERT_EMAIL'),
            alertType,
            severity,
            bookingId: booking.formattedBookingId || booking._id,
            propertyName: propertyDetail?.title,
            guestName: `${booking.bookingContactDetail?.firstName} ${booking.bookingContactDetail?.lastName}`,
            guestPhone: booking.bookingContactDetail?.phone,
            checkInDate: booking.checkInDate,
            checkOutDate: booking.checkOutDate,
            description: this.getAlertDescription(alertType, booking),
            currentStatus: booking.bookingStatus,
            paymentStatus: booking.paymentStatus || 'N/A',
            createdAt: booking.createdAt,
            dashboardLink: `${this.configService.get('ADMIN_DASHBOARD_URL')}/alerts/${alert._id}`,
          },
        })
      );
    } catch (err) {
      console.error(`[BOOKING_ALERT] Email send failed:`, err.message);
    }

    // 5. Send WhatsApp Alert to Admin
    try {
      await lastValueFrom(
        this.notificationService.send('triggerActivity', {
          activity: 'BOOKING_FAILURE_ALERT_WA',
          context: {
            toAdminWANumber: this.configService.get('ADMIN_NUMBER'),
            alertType,
            severity,
            bookingId: booking.formattedBookingId || booking._id,
            propertyName: propertyDetail?.title,
            guestPhone: booking.bookingContactDetail?.phone,
            description: this.getAlertDescription(alertType, booking),
          },
        })
      );
    } catch (err) {
      console.error(`[BOOKING_ALERT] WhatsApp send failed:`, err.message);
    }
  }

  private getAlertDescription(alertType: string, booking: any): string {
    const descriptions = {
      PAYMENT_TIMEOUT: `Booking ${booking.formattedBookingId} - Razorpay order created but no payment received within 10 minutes. Guest may have abandoned checkout.`,
      WEBHOOK_NOT_RECEIVED: `CRITICAL: Booking ${booking.formattedBookingId} - Payment was completed on Razorpay but webhook was never received. Guest has been charged but booking is not confirmed.`,
      STATUS_NOT_UPDATED: `CRITICAL: Booking ${booking.formattedBookingId} - Webhook received and payment data exists, but booking status was not updated to success. Possible code error in webhook processing.`,
      DATES_NOT_BLOCKED: `CRITICAL: Booking ${booking.formattedBookingId} - Booking is marked as success but dates are NOT blocked on property. Risk of DOUBLE BOOKING.`,
      NOTIFICATIONS_FAILED: `Booking ${booking.formattedBookingId} - Booking confirmed but confirmation notifications (email/WhatsApp) were not sent to guest/host.`,
      REFUND_NOT_INITIATED: `CRITICAL: Booking ${booking.formattedBookingId} - Payment was received but block date had overlap. Refund was NOT initiated. Guest money is stuck.`,
      CHANNEL_SYNC_FAILED: `Booking ${booking.formattedBookingId} - Booking confirmed but channel manager (Channex) sync failed. Risk of OTA overbooking.`,
    };
    return descriptions[alertType] || `Unknown alert for booking ${booking.formattedBookingId}`;
  }
}
```

### 7.2 Booking Alert TCP Handlers

**File:** `apps/booking/src/bookingAlert/bookingAlert.controller.ts`

```typescript
@Controller()
export class BookingAlertController {
  constructor(private readonly bookingAlertService: BookingAlertService) {}

  @MessagePattern('getStuckBookings')
  async getStuckBookings(data: { type: string; timeoutMinutes: number; maxAgeHours: number }) {
    return this.bookingAlertService.getStuckBookings(data);
  }

  @MessagePattern('verifyRazorpayOrderStatus')
  async verifyRazorpayOrderStatus(data: { orderId: string }) {
    return this.bookingAlertService.verifyRazorpayOrderStatus(data.orderId);
  }

  @MessagePattern('upsertBookingAlert')
  async upsertBookingAlert(data: any) {
    return this.bookingAlertService.upsertBookingAlert(data);
  }

  @MessagePattern('getExistingAlert')
  async getExistingAlert(data: { bookingId: string; alertType: string }) {
    return this.bookingAlertService.getExistingAlert(data.bookingId, data.alertType);
  }

  @MessagePattern('getAlertsDashboard')
  async getAlertsDashboard(data: { page: number; limit: number; status?: string; severity?: string }) {
    return this.bookingAlertService.getAlertsDashboard(data);
  }

  @MessagePattern('resolveAlert')
  async resolveAlert(data: { alertId: string; resolvedBy: string; note: string }) {
    return this.bookingAlertService.resolveAlert(data);
  }
}
```

---

## 8. Alert Templates

### 8.1 Email Template: `BOOKING_FAILURE_ALERT`

**Subject:** `🚨 [{{severity}}] Booking Alert: {{alertType}} — {{bookingId}}`

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚨 BOOKING FAILURE ALERT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Alert Type:    {{alertType}}
Severity:      {{severity}}
Booking ID:    {{bookingId}}
Property:      {{propertyName}}
Guest:         {{guestName}} ({{guestPhone}})
Check-in:      {{checkInDate}}
Check-out:     {{checkOutDate}}

Current Status:   {{currentStatus}}
Payment Status:   {{paymentStatus}}
Created At:       {{createdAt}}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
DESCRIPTION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{{description}}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

[View in Dashboard]({{dashboardLink}})
```

### 8.2 WhatsApp Template: `BOOKING_FAILURE_ALERT_WA`

Template name: `booking_failure_alert`

```
🚨 *BOOKING ALERT*

*Type:* {{alertType}}
*Severity:* {{severity}}
*Booking:* {{bookingId}}
*Property:* {{propertyName}}
*Guest:* {{guestPhone}}

{{description}}
```

### 8.3 Activity Configuration

Add to notification service activity configuration:

```json
{
  "BOOKING_FAILURE_ALERT": {
    "channels": ["email"],
    "emailTemplate": "booking-failure-alert",
    "recipients": ["admin"]
  },
  "BOOKING_FAILURE_ALERT_WA": {
    "channels": ["whatsapp"],
    "whatsappTemplate": "booking_failure_alert",
    "recipients": ["admin"]
  }
}
```

---

## 9. Admin Dashboard API

### 9.1 REST Endpoints (via API Gateway)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/booking-alerts` | List all alerts (paginated, filterable) |
| `GET` | `/api/admin/booking-alerts/:id` | Get alert details |
| `GET` | `/api/admin/booking-alerts/summary` | Get alert counts by type + severity |
| `PATCH` | `/api/admin/booking-alerts/:id/acknowledge` | Mark alert as acknowledged |
| `PATCH` | `/api/admin/booking-alerts/:id/resolve` | Mark alert as resolved |
| `POST` | `/api/admin/booking-alerts/:id/retry` | Manual retry (block dates / notification / sync) |

### 9.2 Query Parameters for List Endpoint

```
GET /api/admin/booking-alerts?page=1&limit=20&status=OPEN&severity=CRITICAL&alertType=DATES_NOT_BLOCKED&from=2024-01-01&to=2024-01-31
```

### 9.3 Summary Response

```json
{
  "total": 45,
  "byType": {
    "PAYMENT_TIMEOUT": 20,
    "WEBHOOK_NOT_RECEIVED": 3,
    "STATUS_NOT_UPDATED": 1,
    "DATES_NOT_BLOCKED": 2,
    "NOTIFICATIONS_FAILED": 15,
    "REFUND_NOT_INITIATED": 0,
    "CHANNEL_SYNC_FAILED": 4
  },
  "bySeverity": {
    "CRITICAL": 6,
    "HIGH": 4,
    "MEDIUM": 35,
    "LOW": 0
  },
  "byStatus": {
    "OPEN": 12,
    "ACKNOWLEDGED": 5,
    "RESOLVED": 25,
    "AUTO_RESOLVED": 3
  }
}
```

---

## 10. Implementation Phases

### Phase 1: Foundation (Week 1) — HIGHEST PRIORITY

| Task | Files | Description |
|------|-------|-------------|
| Create BookingAlert schema | `libs/common/src/models/bookingAlert.schema.ts` | New MongoDB collection |
| Create alert enums | `libs/common/src/constants/services.ts` | AlertType, AlertSeverity, AlertStatus |
| Create BookingAlert module (Booking service) | `apps/booking/src/bookingAlert/*` | Repository, Service, Controller |
| Add tracking fields to Booking schema | `libs/common/src/models/booking.schema.ts` | notificationsSent, channelManagerSynced, datesBlocked, pipelineTimeline |

### Phase 2: Critical Detections (Week 1-2) — HIGH PRIORITY

| Task | Files | Description |
|------|-------|-------------|
| Implement Scenario 2 (Webhook not received) | Schedule service | Razorpay API cross-check |
| Implement Scenario 3 (Status not updated) | Schedule service | Simplest detection query |
| Implement Scenario 4 (Dates not blocked) | Schedule + Property service | Cross-check block dates collection |
| Implement Scenario 6 (Refund not initiated) | Schedule service | Payment + no refund detection |

### Phase 3: Webhook Pipeline Tracking (Week 2)

| Task | Files | Description |
|------|-------|-------------|
| Add pipeline tracking to webhook flow | `webHook.service.ts` | Set datesBlocked, notificationsSent, channelManagerSynced flags after each step |
| Add webhookReceivedAt timestamp | `webHook.service.ts` | Record when webhook was received |
| Add pipelineTimeline entries | `webHook.service.ts` | Log each pipeline step with timestamp + status |

### Phase 4: Medium Priority Detections (Week 2-3)

| Task | Files | Description |
|------|-------|-------------|
| Implement Scenario 1 (Payment timeout) | Schedule service | Abandoned checkout detection |
| Implement Scenario 5 (Notifications failed) | Schedule service | Requires notificationsSent flag |
| Implement Scenario 7 (Channel sync failed) | Schedule service | Requires channelManagerSynced flag |

### Phase 5: Admin Dashboard + Auto-retry (Week 3-4)

| Task | Files | Description |
|------|-------|-------------|
| Admin alert list/detail/summary APIs | Booking service + API Gateway | REST endpoints for dashboard |
| Alert acknowledge/resolve APIs | Booking service | Admin actions |
| Auto-retry: block dates | Schedule service | Automatic retry for failed block dates |
| Auto-retry: notifications | Schedule service | Automatic retry for failed notifications |
| Auto-retry: channel sync | Schedule service | Automatic retry for failed channex sync |
| WhatsApp template registration | Meta Business Manager | Register booking_failure_alert template |

---

## 11. Testing Strategy

### 11.1 Unit Tests

```
bookingAlert.service.spec.ts
  ✓ should detect payment timeout bookings (Scenario 1)
  ✓ should detect missed webhooks with Razorpay verification (Scenario 2)
  ✓ should detect status not updated (Scenario 3)
  ✓ should detect unblocked dates (Scenario 4)
  ✓ should deduplicate alerts (same booking + same type)
  ✓ should respect max alert count (3 alerts max)
  ✓ should respect 30-minute cooldown between alerts
```

### 11.2 Integration Tests

```
bookingAlertScheduler.integration.spec.ts
  ✓ should run cron and detect stuck bookings end-to-end
  ✓ should send email alert via notification service
  ✓ should send WhatsApp alert via notification service
  ✓ should auto-retry block dates and mark as AUTO_RESOLVED
  ✓ should handle Razorpay API failure gracefully
```

### 11.3 Manual Test Scenarios

| # | Scenario | How to Simulate |
|---|----------|-----------------|
| 1 | Payment timeout | Create booking, don't complete payment, wait 10 min |
| 2 | Missed webhook | Create booking, complete payment, block webhook endpoint |
| 3 | Status stuck | Inject error in webhook `updateBooking` call |
| 4 | Dates not blocked | Inject error in `propertyClient.send('blockBookingDate')` |
| 5 | Notifications failed | Kill notification service, complete booking |
| 6 | Refund stuck | Create booking where block date returns false, inject refund error |
| 7 | Channel sync failed | Kill channelManagerX service, complete booking |

---

## 12. Environment Variables

Add to relevant config files (`config/booking.yml`, `config/schedule.yml`):

```yaml
# Admin Alert Configuration
ADMIN_ALERT_EMAIL: "alerts@homeyhuts.com"          # Email for booking failure alerts
ADMIN_ALERT_EMAIL_CC: "ops@homeyhuts.com"          # CC for critical alerts
ADMIN_NUMBER: "+91XXXXXXXXXX"                       # WhatsApp number for alerts (already exists)
ADMIN_DASHBOARD_URL: "https://admin.homeyhuts.com"  # Dashboard base URL

# Alert Thresholds (in minutes)
PAYMENT_TIMEOUT_MINUTES: 10
WEBHOOK_TIMEOUT_MINUTES: 15
STATUS_UPDATE_TIMEOUT_MINUTES: 5
BLOCK_DATE_TIMEOUT_MINUTES: 10
NOTIFICATION_TIMEOUT_MINUTES: 15
REFUND_TIMEOUT_MINUTES: 10
CHANNEL_SYNC_TIMEOUT_MINUTES: 15

# Alert Limits
MAX_ALERTS_PER_BOOKING: 3
ALERT_COOLDOWN_MINUTES: 30
MAX_AUTO_RETRIES: 3
```

---

## 13. Existing Code References

### 13.1 Files That Will Be Modified

| File | Changes |
|------|---------|
| `libs/common/src/models/booking.schema.ts` | Add tracking fields (notificationsSent, channelManagerSynced, datesBlocked, pipelineTimeline) |
| `libs/common/src/constants/services.ts` | Add AlertType, AlertSeverity, AlertStatus enums |
| `apps/booking/src/webHook/webHook.service.ts` | Set tracking flags after each pipeline step |
| `apps/booking/src/booking.module.ts` | Import BookingAlertModule |
| `apps/schedule/src/schedule.module.ts` | Import BookingAlertSchedulerModule |

### 13.2 Existing Patterns to Follow

| Pattern | Example Location | Usage |
|---------|------------------|-------|
| Cron job setup | `schedule.service.ts` → `@Cron(CronExpression.EVERY_DAY_AT_9AM)` | Use `@Cron(CronExpression.EVERY_5_MINUTES)` |
| TCP client injection | `schedule.service.ts` → `@Inject(BOOKING_SERVICE)` | Same pattern for all service clients |
| Notification trigger | `schedule.service.ts` → `notificationService.send('triggerActivity', {...})` | Same pattern for alert emails/WhatsApp |
| Repository pattern | `booking.repository.ts` | Follow same pattern for BookingAlertRepository |
| Message pattern | `booking.controller.ts` → `@MessagePattern('...')` | Follow same pattern for alert TCP handlers |
| Razorpay integration | `webHook.service.ts` → `razorpayService.createRefund()` | Use `razorpayService` for order status verification |
| Logging pattern | `webHook.service.ts` → `console.log(\`[\${new Date().toISOString()}] [BOOKING_WEBHOOK]\`)` | Follow same structured logging |

### 13.3 Key Service Constants

```typescript
// From libs/common/src/constants/services.ts
export const BOOKING_SERVICE = 'BOOKING';
export const PROPERTY_SERVICE = 'PROPERTY';
export const NOTIFICATIONS_SERVICE = 'NOTIFICATIONS';
export const AUTH_SERVICE = 'AUTH';
export const CHANNEL_MANAGER_SERVICE_X = 'CHANNEL_MANAGER_X';
export const SECHEDULE_SERVICE = 'SCHEDULE';
```

---

## Summary: Priority Matrix

| Priority | Scenario | Severity | Effort | Impact |
|----------|----------|----------|--------|--------|
| **P0** | 🔴 Dates not blocked (Scenario 4) | CRITICAL | Medium | Prevents double bookings |
| **P0** | 🔴 Refund not initiated (Scenario 6) | CRITICAL | Medium | Guest money protection |
| **P0** | 🔴 Webhook not received (Scenario 2) | CRITICAL | High | Payment without confirmation |
| **P1** | 🔴 Status not updated (Scenario 3) | CRITICAL | Low | Data integrity |
| **P1** | 🟡 Channel sync failed (Scenario 7) | HIGH | Medium | Prevents OTA overbooking |
| **P2** | 🟡 Notifications failed (Scenario 5) | MEDIUM | Low | Guest/host experience |
| **P2** | 🟡 Payment timeout (Scenario 1) | MEDIUM | Low | Conversion tracking |

---

*This document should be updated as implementation progresses. Each phase completion should be recorded with date and developer name.*
