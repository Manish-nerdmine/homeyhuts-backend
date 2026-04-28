# Payment & Notification Logging System

## Overview

Added comprehensive logging system to track all payment attempts and notifications sent for each host due record. This creates a complete audit trail for troubleshooting and analysis.

## Schema Changes

### 1. Payment Log
Tracks all payment-related activities:

```typescript
paymentLog: Array<{
  timestamp: Date;           // When the payment attempt occurred
  status: string;            // 'success' | 'failed' | 'pending' | 'refunded'
  paymentId?: string;        // Payment gateway ID
  paymentMethod?: string;    // 'razorpay' | 'manual' | 'bank_transfer'
  amount?: number;          // Payment amount
  transactionId?: string;    // Transaction reference
  gatewayResponse?: object;  // Full gateway response
  errorMessage?: string;     // Error if payment failed
  notes?: string;           // Additional notes
}>
```

### 2. Notification Log
Tracks all notifications sent:

```typescript
notificationLog: Array<{
  timestamp: Date;          // When notification was sent
  type: string;            // 'email' | 'whatsapp' | 'sms'
  channel: string;         // 'reminder' | 'payment_success' | 'payment_failed' | 'trial_ending'
  recipient: string;       // Email/phone receiving the notification
  status: string;          // 'sent' | 'failed' | 'delivered' | 'read'
  messageId?: string;      // Message ID from provider
  templateName?: string;   // Template used
  content?: object;        // Message content/variables
  errorMessage?: string;   // Error if notification failed
}>
```

## Repository Methods

### Add Payment Log Entry
```typescript
await hostDueRepository.addPaymentLog(dueId, {
  timestamp: new Date(),
  status: 'success',
  paymentId: 'pay_abc123',
  paymentMethod: 'razorpay',
  amount: 1180,
  transactionId: 'txn_xyz789',
  gatewayResponse: razorpayResponse,
  notes: 'Payment successful via UPI'
});
```

### Add Notification Log Entry
```typescript
await hostDueRepository.addNotificationLog(dueId, {
  timestamp: new Date(),
  type: 'email',
  channel: 'payment_success',
  recipient: 'john@example.com',
  status: 'sent',
  messageId: 'msg_abc123',
  templateName: 'payment_success_template',
  content: {
    hostName: 'John Doe',
    amount: '₹1,180',
    invoiceId: 'HHINV000123'
  }
});
```

## Use Cases

### 1. Payment Processing Flow

```typescript
// Example: Processing a payment
async function processPayment(dueId, paymentData) {
  try {
    // Attempt payment
    const paymentResult = await razorpayService.capturePayment(paymentData);
    
    // Log successful payment
    await hostDueRepository.addPaymentLog(dueId, {
      timestamp: new Date(),
      status: 'success',
      paymentId: paymentResult.id,
      paymentMethod: 'razorpay',
      amount: paymentResult.amount / 100,
      transactionId: paymentResult.order_id,
      gatewayResponse: paymentResult,
      notes: `Payment captured via ${paymentResult.method}`
    });
    
    // Send success notification
    await sendPaymentSuccessNotification(dueId, paymentResult);
    
    // Log notification
    await hostDueRepository.addNotificationLog(dueId, {
      timestamp: new Date(),
      type: 'email',
      channel: 'payment_success',
      recipient: due.hostEmail,
      status: 'sent',
      templateName: 'payment_success',
      content: { amount: paymentResult.amount, invoiceId: due.invoiceId }
    });
    
  } catch (error) {
    // Log failed payment
    await hostDueRepository.addPaymentLog(dueId, {
      timestamp: new Date(),
      status: 'failed',
      paymentMethod: 'razorpay',
      amount: paymentData.amount,
      errorMessage: error.message,
      notes: 'Payment gateway error'
    });
    
    // Send failed notification
    await hostDueRepository.addNotificationLog(dueId, {
      timestamp: new Date(),
      type: 'email',
      channel: 'payment_failed',
      recipient: due.hostEmail,
      status: 'sent',
      templateName: 'payment_failed',
      errorMessage: error.message
    });
  }
}
```

### 2. Reminder Notification Flow

```typescript
// Example: Sending reminder
async function sendDueReminder(dueId) {
  const due = await hostDueRepository.getHostDueById(dueId);
  
  try {
    // Send email reminder
    await notificationService.sendEmail({
      to: due.hostEmail,
      template: 'due_reminder',
      data: { hostName: due.hostName, dueAmount: due.totalAmount }
    });
    
    // Log email notification
    await hostDueRepository.addNotificationLog(dueId, {
      timestamp: new Date(),
      type: 'email',
      channel: 'reminder',
      recipient: due.hostEmail,
      status: 'sent',
      templateName: 'due_reminder',
      content: {
        hostName: due.hostName,
        dueAmount: due.totalAmount,
        dueDate: due.dueDate
      }
    });
    
    // Send WhatsApp reminder
    const waResult = await notificationService.sendWhatsApp({
      to: due.hostPhone,
      template: 'due_reminder_wa'
    });
    
    // Log WhatsApp notification
    await hostDueRepository.addNotificationLog(dueId, {
      timestamp: new Date(),
      type: 'whatsapp',
      channel: 'reminder',
      recipient: due.hostPhone,
      status: 'sent',
      messageId: waResult.messageId,
      templateName: 'due_reminder_wa'
    });
    
  } catch (error) {
    // Log failed notification
    await hostDueRepository.addNotificationLog(dueId, {
      timestamp: new Date(),
      type: 'email',
      channel: 'reminder',
      recipient: due.hostEmail,
      status: 'failed',
      errorMessage: error.message
    });
  }
}
```

### 3. Trial Ending Notification

```typescript
// Example: Trial ending notification
async function sendTrialEndingNotification(dueId) {
  const due = await hostDueRepository.getHostDueById(dueId);
  
  // Send email
  await notificationService.sendEmail({
    to: due.hostEmail,
    template: 'trial_ending',
    data: {
      hostName: due.hostName,
      trialEndDate: due.dueDate,
      paymentLink: due.paymentLink
    }
  });
  
  // Log notification
  await hostDueRepository.addNotificationLog(dueId, {
    timestamp: new Date(),
    type: 'email',
    channel: 'trial_ending',
    recipient: due.hostEmail,
    status: 'sent',
    templateName: 'trial_ending',
    content: {
      hostName: due.hostName,
      trialEndDate: due.dueDate,
      paymentLink: due.paymentLink
    }
  });
  
  // Send WhatsApp
  await notificationService.sendWhatsApp({
    to: due.hostPhone,
    template: 'trial_ending_wa'
  });
  
  // Log WhatsApp
  await hostDueRepository.addNotificationLog(dueId, {
    timestamp: new Date(),
    type: 'whatsapp',
    channel: 'trial_ending',
    recipient: due.hostPhone,
    status: 'sent',
    templateName: 'trial_ending_wa'
  });
}
```

## Query Examples

### Get Payment History for a Due
```typescript
const due = await hostDueRepository.getHostDueById(dueId);
const paymentHistory = due.paymentLog || [];

console.log('Payment Attempts:', paymentHistory.length);
paymentHistory.forEach(log => {
  console.log(`${log.timestamp}: ${log.status} - ${log.paymentMethod} - ₹${log.amount}`);
});
```

### Get Notification History for a Due
```typescript
const due = await hostDueRepository.getHostDueById(dueId);
const notificationHistory = due.notificationLog || [];

// Group by type
const emailNotifications = notificationHistory.filter(n => n.type === 'email');
const whatsappNotifications = notificationHistory.filter(n => n.type === 'whatsapp');

console.log('Emails sent:', emailNotifications.length);
console.log('WhatsApp sent:', whatsappNotifications.length);
```

### Check Last Payment Attempt
```typescript
const due = await hostDueRepository.getHostDueById(dueId);
const lastPayment = due.paymentLog?.[due.paymentLog.length - 1];

if (lastPayment?.status === 'failed') {
  console.log('Last payment failed:', lastPayment.errorMessage);
}
```

### Check How Many Reminders Sent
```typescript
const due = await hostDueRepository.getHostDueById(dueId);
const reminders = due.notificationLog?.filter(n => n.channel === 'reminder') || [];

console.log(`${reminders.length} reminders sent`);
```

## Integration with Existing Code

### Update sendDueReminder in Service
```typescript
async sendDueReminder(dueId: Types.ObjectId) {
  const host = await this.repositories.hostDueRepository.getHostDueById(dueId);
  if (!host) {
    throw new NotFoundException('Host not found');
  }

  try {
    // Send reminder
    await lastValueFrom(
      this.notificationService.send('triggerActivity', {
        activity: 'HOST_DUE_REMINDER',
        context: {
          toMail: host.hostEmail,
          toHostWANumber: host.hostPhone,
          hostName: host.hostName,
          dueAmount: host.totalAmount,
          dueDate: host.dueDate,
          template: { /* ... */ }
        },
      }),
    );
    
    // Log email notification
    await this.repositories.hostDueRepository.addNotificationLog(dueId, {
      timestamp: new Date(),
      type: 'email',
      channel: 'reminder',
      recipient: host.hostEmail,
      status: 'sent',
      templateName: 'host_due_reminder',
      content: {
        hostName: host.hostName,
        dueAmount: host.totalAmount,
        dueDate: host.dueDate
      }
    });
    
    // Log WhatsApp notification
    await this.repositories.hostDueRepository.addNotificationLog(dueId, {
      timestamp: new Date(),
      type: 'whatsapp',
      channel: 'reminder',
      recipient: host.hostPhone,
      status: 'sent',
      templateName: 'host_due_reminder_wa'
    });
    
  } catch (error) {
    // Log failed notification
    await this.repositories.hostDueRepository.addNotificationLog(dueId, {
      timestamp: new Date(),
      type: 'email',
      channel: 'reminder',
      recipient: host.hostEmail,
      status: 'failed',
      errorMessage: error.message
    });
    console.log(error);
  }
}
```

### Update Payment Webhook Handler
```typescript
async handlePaymentWebhook(paymentData: any) {
  const dueId = paymentData.notes.dueId;
  
  // Log incoming payment
  await this.repositories.hostDueRepository.addPaymentLog(dueId, {
    timestamp: new Date(),
    status: paymentData.status,
    paymentId: paymentData.id,
    paymentMethod: paymentData.method,
    amount: paymentData.amount / 100,
    transactionId: paymentData.order_id,
    gatewayResponse: paymentData,
    notes: `Webhook received: ${paymentData.event}`
  });
  
  if (paymentData.status === 'captured') {
    // Update due status
    await this.repositories.hostDueRepository.markDueAsPaid(dueId);
    
    // Send success notification
    const due = await this.repositories.hostDueRepository.getHostDueById(dueId);
    
    await this.notificationService.sendEmail({
      to: due.hostEmail,
      template: 'payment_success',
      data: { amount: paymentData.amount / 100, invoiceId: due.invoiceId }
    });
    
    // Log success notification
    await this.repositories.hostDueRepository.addNotificationLog(dueId, {
      timestamp: new Date(),
      type: 'email',
      channel: 'payment_success',
      recipient: due.hostEmail,
      status: 'sent',
      templateName: 'payment_success'
    });
  }
}
```

## Benefits

### 1. **Complete Audit Trail**
- Track every payment attempt (success, failed, pending)
- Know exactly when and how notifications were sent
- Debug payment and notification issues easily

### 2. **Troubleshooting**
```typescript
// Check why payment failed
const failedPayments = due.paymentLog.filter(p => p.status === 'failed');
console.log('Failed because:', failedPayments[0]?.errorMessage);

// Check if reminder was sent
const remindersSent = due.notificationLog.filter(n => n.channel === 'reminder');
console.log('Reminders sent:', remindersSent.length);
```

### 3. **Analytics**
- How many payment attempts before success?
- Whichnotification channel has best delivery rate?
- How many reminders before payment?

### 4. **Compliance**
- Proof of notification delivery
- Payment attempt history
- Regulatory compliance audit trail

## API Response

When you fetch a due, the logs are included:

```json
{
  "id": "675a1b2c3d4e5f6a7b8c9d0e",
  "hostName": "John Doe",
  "totalAmount": 1180,
  "dueStatus": "PAID",
  "paymentLog": [
    {
      "timestamp": "2025-12-15T10:30:00Z",
      "status": "failed",
      "paymentMethod": "razorpay",
      "amount": 1180,
      "errorMessage": "Insufficient funds"
    },
    {
      "timestamp": "2025-12-16T14:20:00Z",
      "status": "success",
      "paymentId": "pay_abc123",
      "paymentMethod": "razorpay",
      "amount": 1180,
      "transactionId": "txn_xyz789"
    }
  ],
  "notificationLog": [
    {
      "timestamp": "2025-12-10T09:00:00Z",
      "type": "email",
      "channel": "trial_ending",
      "recipient": "john@example.com",
      "status": "sent",
      "templateName": "trial_ending"
    },
    {
      "timestamp": "2025-12-15T08:00:00Z",
      "type": "whatsapp",
      "channel": "reminder",
      "recipient": "+919876543210",
      "status": "delivered",
      "messageId": "wamid.abc123"
    },
    {
      "timestamp": "2025-12-16T14:30:00Z",
      "type": "email",
      "channel": "payment_success",
      "recipient": "john@example.com",
      "status": "sent",
      "templateName": "payment_success"
    }
  ]
}
```

## Summary

✅ **Payment Log** - Track all payment attempts, successes, failures  
✅ **Notification Log** - Track all emails, WhatsApp, SMS sent  
✅ **Complete History** - Never lose track of what happened  
✅ **Easy Debugging** - See exact error messages and timestamps  
✅ **Analytics Ready** - Query logs for insights  
✅ **Audit Trail** - Compliance and proof of communication  

Now you have complete visibility into all payment and notification activities!
