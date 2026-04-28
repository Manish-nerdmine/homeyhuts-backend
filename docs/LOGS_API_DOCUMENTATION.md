# Payment & Notification Logs API

## Overview
Single API endpoint to view complete payment and notification logs for any host due record.

## Endpoint

```
GET /host-it-yourself/api/v1/admin/host-dues/:dueId/logs
```

## Request

**Parameters:**
- `dueId` (path parameter) - The host due ID

**Example:**
```http
GET /host-it-yourself/api/v1/admin/host-dues/675a1b2c3d4e5f6a7b8c9d0e/logs
```

## Response

```json
{
  "status": true,
  "data": {
    "dueInfo": {
      "id": "675a1b2c3d4e5f6a7b8c9d0e",
      "hostName": "John Doe",
      "hostEmail": "john@example.com",
      "dueStatus": "PAID",
      "totalAmount": 1180,
      "dueDate": "2025-01-15T00:00:00.000Z",
      "billDate": "2024-12-17T00:00:00.000Z"
    },
    "stats": {
      "paymentAttempts": 2,
      "successfulPayments": 1,
      "failedPayments": 1,
      "totalNotifications": 5,
      "sentNotifications": 5,
      "failedNotifications": 0,
      "notificationsByType": {
        "email": 4,
        "whatsapp": 1,
        "sms": 0
      },
      "notificationsByChannel": {
        "reminder": 1,
        "payment_success": 1,
        "payment_failed": 0,
        "trial_ending": 0,
        "autopay_reminder": 1,
        "autopay_order_created": 1,
        "autopay_failed": 1
      }
    },
    "paymentLogs": [
      {
        "timestamp": "2024-12-17T10:30:00.000Z",
        "status": "autopay_success",
        "paymentId": "pay_abc123xyz",
        "paymentMethod": "razorpay_autopay",
        "amount": 1180,
        "transactionId": "txn_abc123",
        "gatewayResponse": {...},
        "notes": "Autopay successful for existing user"
      },
      {
        "timestamp": "2024-12-17T09:00:00.000Z",
        "status": "autopay_initiated",
        "paymentId": "order_abc123",
        "paymentMethod": "razorpay_autopay",
        "amount": 1180,
        "transactionId": "Receipt_675a1b2c_1734423600",
        "notes": "Autopay order created for existing user"
      }
    ],
    "notificationLogs": [
      {
        "timestamp": "2024-12-17T10:35:00.000Z",
        "type": "email",
        "channel": "payment_success",
        "recipient": "john@example.com",
        "status": "sent",
        "templateName": "EXITING_USER_SUBSCRIPTION_AFTER_PAYMENT",
        "content": {
          "totalAmount": 1180,
          "billingDate": "2024-12-17T00:00:00.000Z"
        }
      },
      {
        "timestamp": "2024-12-17T09:05:00.000Z",
        "type": "email",
        "channel": "autopay_order_created",
        "recipient": "john@example.com",
        "status": "sent",
        "templateName": "AUTOPAY_ORDER_CREATED",
        "content": {
          "amount": 1180,
          "chargeDate": "2025-01-15T00:00:00.000Z",
          "orderId": "order_abc123"
        }
      },
      {
        "timestamp": "2024-12-17T08:55:00.000Z",
        "type": "email",
        "channel": "autopay_reminder",
        "recipient": "john@example.com",
        "status": "sent",
        "templateName": "AUTOPAY_REMINDER",
        "content": {
          "amount": 1180,
          "dueDate": "2025-01-15T00:00:00.000Z"
        }
      },
      {
        "timestamp": "2024-12-10T09:00:00.000Z",
        "type": "email",
        "channel": "trial_ending",
        "recipient": "john@example.com",
        "status": "sent",
        "templateName": "TRIAL_ENDING_REMINDER",
        "content": {
          "hostName": "John Doe",
          "trialEndDate": "2024-12-17",
          "paymentLink": "https://rzp.io/l/abc123",
          "amount": 1180
        }
      },
      {
        "timestamp": "2024-12-15T08:00:00.000Z",
        "type": "whatsapp",
        "channel": "reminder",
        "recipient": "+919876543210",
        "status": "sent",
        "templateName": "host_due_reminder"
      }
    ]
  }
}
```

## Response Structure

### dueInfo
Basic information about the due:
- `id` - Due ID
- `hostName` - Host name
- `hostEmail` - Host email
- `dueStatus` - Current status (PAID, PENDING, etc.)
- `totalAmount` - Total amount
- `dueDate` - Due date
- `billDate` - Bill date

### stats
Statistics about all logs:

**Payment Stats:**
- `paymentAttempts` - Total payment attempts
- `successfulPayments` - Number of successful payments
- `failedPayments` - Number of failed payments

**Notification Stats:**
- `totalNotifications` - Total notifications sent
- `sentNotifications` - Successfully sent
- `failedNotifications` - Failed to send

**By Type:**
- `email` - Email count
- `whatsapp` - WhatsApp count
- `sms` - SMS count

**By Channel:**
- `reminder` - Manual reminders
- `payment_success` - Payment success notifications
- `payment_failed` - Payment failure notifications
- `trial_ending` - Trial ending reminders
- `autopay_reminder` - Autopay reminders
- `autopay_order_created` - Autopay order notifications
- `autopay_failed` - Autopay failure notifications

### paymentLogs
Array of all payment attempts (sorted newest first):
- `timestamp` - When payment was attempted
- `status` - Payment status
  - `success` - Manual payment success
  - `autopay_success` - Autopay success
  - `failed` - Payment failed
  - `autopay_failed` - Autopay failed
  - `autopay_initiated` - Autopay order created
  - `pending` - Payment pending
- `paymentId` - Razorpay payment/order ID
- `paymentMethod` - Payment method used
- `amount` - Payment amount
- `transactionId` - Transaction/receipt ID
- `gatewayResponse` - Full Razorpay response (optional)
- `errorMessage` - Error message if failed (optional)
- `notes` - Additional notes

### notificationLogs
Array of all notifications (sorted newest first):
- `timestamp` - When notification was sent
- `type` - Notification type (email, whatsapp, sms)
- `channel` - Notification purpose
  - `reminder` - Manual reminder
  - `payment_success` - Payment success
  - `payment_failed` - Payment failed
  - `trial_ending` - Trial ending
  - `autopay_reminder` - Before autopay
  - `autopay_order_created` - After autopay order
  - `autopay_failed` - Autopay failure
- `recipient` - Email or phone number
- `status` - Delivery status (sent, failed, delivered)
- `templateName` - Email template used (optional)
- `messageId` - Provider message ID (optional)
- `content` - Template variables used (optional)
- `errorMessage` - Error if failed (optional)

## Use Cases

### 1. Customer Support
**Scenario:** User says "I didn't receive the reminder email"

**Solution:**
```http
GET /host-dues/:dueId/logs
```

**Check:**
```json
"notificationLogs": [
  {
    "type": "email",
    "channel": "reminder",
    "recipient": "john@example.com",
    "status": "sent",
    "timestamp": "2024-12-15T08:00:00.000Z"
  }
]
```

**Result:** Email was sent on Dec 15 at 8 AM. Can show proof to customer.

### 2. Payment Investigation
**Scenario:** "Payment failed but money was deducted"

**Solution:**
```http
GET /host-dues/:dueId/logs
```

**Check:**
```json
"paymentLogs": [
  {
    "status": "autopay_success",
    "paymentId": "pay_abc123",
    "transactionId": "txn_abc123",
    "amount": 1180,
    "timestamp": "2024-12-17T10:30:00.000Z"
  }
]
```

**Result:** Payment was successful. Can verify with Razorpay using `paymentId`.

### 3. Debugging Autopay
**Scenario:** Why didn't autopay work?

**Solution:**
```http
GET /host-dues/:dueId/logs
```

**Check stats:**
```json
"stats": {
  "paymentAttempts": 2,
  "successfulPayments": 0,
  "failedPayments": 2
}
```

**Check logs:**
```json
"paymentLogs": [
  {
    "status": "autopay_failed",
    "errorMessage": "Insufficient funds",
    "timestamp": "2024-12-17T09:00:00.000Z"
  }
]
```

**Result:** Autopay failed due to insufficient funds.

### 4. Tracking Communication
**Scenario:** How many reminders were sent?

**Solution:**
```http
GET /host-dues/:dueId/logs
```

**Check stats:**
```json
"stats": {
  "notificationsByChannel": {
    "reminder": 3,
    "autopay_reminder": 1,
    "autopay_failed": 1
  }
}
```

**Result:** 3 manual reminders + 1 autopay reminder + 1 failure notification = 5 total.

### 5. Complete Timeline
View complete chronological timeline of all events:

```javascript
// Combine and sort all logs
const allEvents = [
  ...data.paymentLogs.map(p => ({ ...p, type: 'payment' })),
  ...data.notificationLogs.map(n => ({ ...n, type: 'notification' }))
].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

// Display timeline
allEvents.forEach(event => {
  if (event.type === 'payment') {
    console.log(`${event.timestamp}: Payment ${event.status} - ₹${event.amount}`);
  } else {
    console.log(`${event.timestamp}: ${event.channel} email sent to ${event.recipient}`);
  }
});
```

**Output:**
```
2024-12-17 10:35: payment_success email sent to john@example.com
2024-12-17 10:30: Payment autopay_success - ₹1180
2024-12-17 09:05: autopay_order_created email sent to john@example.com
2024-12-17 09:00: Payment autopay_initiated - ₹1180
2024-12-17 08:55: autopay_reminder email sent to john@example.com
2024-12-15 08:00: reminder whatsapp sent to +919876543210
2024-12-10 09:00: trial_ending email sent to john@example.com
```

## Frontend Integration Example

```typescript
const DueLogsPage = ({ dueId }) => {
  const [logs, setLogs] = useState(null);

  useEffect(() => {
    fetch(`/host-it-yourself/api/v1/admin/host-dues/${dueId}/logs`)
      .then(res => res.json())
      .then(data => setLogs(data.data));
  }, [dueId]);

  if (!logs) return <Loading />;

  return (
    <div>
      {/* Due Info */}
      <Card>
        <h2>{logs.dueInfo.hostName}</h2>
        <p>Email: {logs.dueInfo.hostEmail}</p>
        <p>Status: {logs.dueInfo.dueStatus}</p>
        <p>Amount: ₹{logs.dueInfo.totalAmount}</p>
      </Card>

      {/* Statistics */}
      <StatsGrid>
        <Stat label="Payment Attempts" value={logs.stats.paymentAttempts} />
        <Stat label="Successful" value={logs.stats.successfulPayments} />
        <Stat label="Failed" value={logs.stats.failedPayments} />
        <Stat label="Notifications Sent" value={logs.stats.totalNotifications} />
      </StatsGrid>

      {/* Payment Timeline */}
      <Section title="Payment History">
        {logs.paymentLogs.map((payment, i) => (
          <TimelineItem key={i}>
            <Time>{new Date(payment.timestamp).toLocaleString()}</Time>
            <Status status={payment.status}>{payment.status}</Status>
            <Amount>₹{payment.amount}</Amount>
            <Method>{payment.paymentMethod}</Method>
            {payment.errorMessage && <Error>{payment.errorMessage}</Error>}
          </TimelineItem>
        ))}
      </Section>

      {/* Notification Timeline */}
      <Section title="Notification History">
        {logs.notificationLogs.map((notif, i) => (
          <TimelineItem key={i}>
            <Time>{new Date(notif.timestamp).toLocaleString()}</Time>
            <Channel>{notif.channel}</Channel>
            <Type>{notif.type}</Type>
            <Recipient>{notif.recipient}</Recipient>
            <Status status={notif.status}>{notif.status}</Status>
          </TimelineItem>
        ))}
      </Section>
    </div>
  );
};
```

## Benefits

✅ **Single API Call** - Get all logs in one request  
✅ **Complete History** - See every payment attempt  
✅ **Full Audit Trail** - Track all notifications sent  
✅ **Quick Stats** - Summary at a glance  
✅ **Sorted Results** - Newest first for easy access  
✅ **Customer Support** - Quickly resolve disputes  
✅ **Debugging** - Identify issues fast  
✅ **Analytics** - Track success/failure rates  

## Summary

This single API endpoint provides:
- Complete payment log history
- Complete notification log history
- Aggregated statistics
- Due information
- Sorted by timestamp (newest first)

Perfect for customer support, debugging, analytics, and compliance!
