# Booking Alert System — Test Cases

---

## TC-01 · ORDER ID MISSING

**Trigger condition:** Booking created but Razorpay order was never generated.

**Setup in DB:**
- `bookingStatus` = `created`
- `bookingType` = `HH_BOOKING` or `AI_BOOKING` or `REQUESTED_BOOKING`
- `bookingData` = `null` OR missing entirely OR `bookingData` exists but has no `id` field
- `createdAt` = more than **5 minutes** ago, within last **2 hours**

**Expected:**
- Severity: `CRITICAL`
- Email sent to `BOOKING_ADMIN_ALERT_EMAIL`

---

## TC-02 · PAYMENT TIMEOUT

**Trigger condition:** Razorpay order created but guest never paid.

**Setup in DB:**
- `bookingStatus` = `created`
- `bookingData` = valid object with `id` (Razorpay order exists)
- `paymentId` = missing
- `createdAt` = more than **10 minutes** ago, within last **1 hour**

**Expected:**
- Severity: `MEDIUM`
- Email sent to `BOOKING_ADMIN_ALERT_EMAIL`
- If `PAYMENT_TIMEOUT_ALERT_EMAIL` is set in env → second email sent to that address too

---

## TC-03 · WEBHOOK NOT RECEIVED

**Trigger condition:** Guest paid on Razorpay but webhook never hit our server.

**Setup in DB:**
- `bookingStatus` = `created`
- `bookingData` = valid object with `id`
- `paymentData` = missing
- `paymentId` = missing
- `createdAt` = more than **15 minutes** ago, within last **2 hours**
- **Razorpay dashboard must show** that order is in `paid` status

**Expected:**
- Alert fires **only if** Razorpay confirms payment was made (cross-check)
- Severity: `CRITICAL`
- Email sent to `BOOKING_ADMIN_ALERT_EMAIL`

---

## TC-04 · STATUS NOT UPDATED

**Trigger condition:** Webhook received and payment saved, but `bookingStatus` never changed to `success`.

**Setup in DB:**
- `bookingStatus` = `created`
- `paymentData` = valid object (not null)
- `paymentId` = valid string (not null)
- `bookingType` ≠ `REQUESTED_BOOKING`
- `createdAt` = more than **5 minutes** ago, within last **2 hours**

**Expected:**
- Severity: `CRITICAL`
- Email sent to `BOOKING_ADMIN_ALERT_EMAIL`

---

## TC-05 · DATES NOT BLOCKED

**Trigger condition:** Booking is `success` but property dates were never blocked.

**Setup in DB:**
- `bookingStatus` = `success`
- `datesBlocked` = `false` or missing
- `updatedAt` = more than **10 minutes** ago, within last **2 hours**

**Expected:**
- System calls Property Service to cross-verify dates are actually not blocked
- If confirmed not blocked → Severity: `CRITICAL`, email sent
- System also **auto-retries** blocking the dates (max 3 retries)
- If Property Service is unreachable → alert fires anyway

---

## TC-06 · NOTIFICATIONS FAILED

**Trigger condition:** Booking succeeded but guest/host never got confirmation notifications.

**Setup in DB:**
- `bookingStatus` = `success`
- `notificationsSent` = `false` or missing
- `updatedAt` = more than **15 minutes** ago, within last **2 hours**

**Expected:**
- Severity: `MEDIUM`
- Email sent to `BOOKING_ADMIN_ALERT_EMAIL`

---

## TC-07 · REFUND NOT INITIATED

**Trigger condition:** Payment was received but booking failed/overlapped and refund was never triggered.

**Setup in DB:**
- `paymentId` = valid (not null)
- `paymentData` = valid (not null)
- `bookingStatus` = anything **except** `success`, `cancelled`, `failed`
- `refundData` = missing
- `createdAt` = more than **10 minutes** ago, within last **2 hours**

**Expected:**
- Severity: `CRITICAL`
- Email sent to `BOOKING_ADMIN_ALERT_EMAIL`

---

## TC-08 · CHANNEL SYNC FAILED

**Trigger condition:** Booking confirmed but channel manager (Channex/OTA) was never synced.

**Setup in DB:**
- `bookingStatus` = `success`
- `channelManagerSynced` = `false` or missing
- `updatedAt` = more than **15 minutes** ago, within last **2 hours**

**Expected:**
- Severity: `HIGH`
- Email sent to `BOOKING_ADMIN_ALERT_EMAIL`

---

## Deduplication Rules (applies to all TCs)

| Rule | Value |
|---|---|
| Same alert won't repeat within | **30 min** (env: `ALERT_COOLDOWN_MINUTES`) |
| Max alerts per booking per type | **3** (env: `MAX_ALERTS_PER_BOOKING`) |
| Scheduler runs every | **10 seconds** |
