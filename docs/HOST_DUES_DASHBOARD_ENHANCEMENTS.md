# Host Dues Dashboard & Filter Enhancement

## Summary
Added dashboard summary API and date filter functionality to the host dues management system. The system now provides:
1. **Dashboard Summary Statistics** - Total paid, overdue amounts, and free trial counts
2. **Preset Date Filters** - Today, Last 7 Days, Last 30 Days, Custom
3. **Property Count** - Display property count for each due record (especially useful for free trial users)

## New Features

### 1. Dashboard Summary API

**Endpoint:**
```
GET /host-it-yourself/api/v1/admin/host-dues-dashboard/
```

**Response Example:**
```json
{
  "totalPaid": {
    "amount": 71800,
    "invoiceCount": 127
  },
  "overdue": {
    "amount": 0,
    "count": 0
  },
  "freeTrial": {
    "amount": 0,
    "count": 51
  }
}
```

**Description:**
- `totalPaid.amount`: Total amount paid across all paid invoices
- `totalPaid.invoiceCount`: Number of paid invoices
- `overdue.amount`: Total overdue amount (dues with PENDING/CREATED status past due date)
- `overdue.count`: Number of overdue invoices
- `freeTrial.amount`: Total amount from free trial users
- `freeTrial.count`: Number of users on free trial

### 2. Enhanced Date Filtering

**Endpoint:**
```
GET /host-it-yourself/api/v1/admin/host-dues/?dateFilter=last7days
```

**New Query Parameter:** `dateFilter`

**Accepted Values:**
- `today` - Shows dues from today only
- `last7days` - Shows dues from the last 7 days
- `last30days` - Shows dues from the last 30 days
- `custom` - Use custom startDate and endDate parameters

**Examples:**

#### Get Today's Dues
```http
GET /host-it-yourself/api/v1/admin/host-dues/?dateFilter=today&page=1&pageSize=10
```

#### Get Last 7 Days with Free Trial Filter
```http
GET /host-it-yourself/api/v1/admin/host-dues/?dateFilter=last7days&dueStatus=FREE_TRIAL&page=1&pageSize=10
```

#### Get Last 30 Days Paid Invoices
```http
GET /host-it-yourself/api/v1/admin/host-dues/?dateFilter=last30days&dueStatus=PAID&page=1&pageSize=20
```

#### Custom Date Range
```http
GET /host-it-yourself/api/v1/admin/host-dues/?dateFilter=custom&startDate=2025-12-01&endDate=2025-12-17&page=1&pageSize=10
```

### 3. Property Count in Response

The `propertyListCount` field is now included in the host dues list response:

```json
{
  "totalCount": 51,
  "page": 1,
  "pageSize": 10,
  "data": [
    {
      "id": "...",
      "hostName": "John Doe",
      "hostEmail": "john@example.com",
      "dueStatus": "FREE_TRIAL",
      "propertyListCount": 3,  // ← Number of properties
      "amount": 1000,
      "totalAmount": 1180,
      ...
    }
  ]
}
```

## Full API Reference

### Get Host Dues List

**Endpoint:** `GET /host-it-yourself/api/v1/admin/host-dues/`

**Query Parameters:**
- `page` (number, optional): Page number for pagination (default: 1)
- `pageSize` (number, optional): Number of records per page (default: 10)
- **`dateFilter`** (string, optional): Preset date filter - 'today' | 'last7days' | 'last30days' | 'custom'
- `startDate` (Date, optional): Start date for filtering (used with dateFilter=custom)
- `endDate` (Date, optional): End date for filtering (used with dateFilter=custom)
- `host` (ObjectId, optional): Filter by host ID
- `dueType` (string, optional): Filter by due type
- **`dueStatus`** (string, optional): Filter by status - 'CREATED' | 'PENDING' | 'PAID' | 'FREE_TRIAL' | 'EXPIRED' | 'CANCELLED'
- `dueFromDate` (Date, optional): Filter by due from date
- `dueToDate` (Date, optional): Filter by due to date
- `dueDate` (Date, optional): Filter by specific due date
- `billDate` (Date, optional): Filter by bill date
- `paymentId` (string, optional): Filter by payment ID
- `paymentStatus` (string, optional): Filter by payment status
- `search` (string, optional): Search by host name, email, phone, or address

**Response:**
```json
{
  "totalCount": 51,
  "page": 1,
  "pageSize": 10,
  "data": [
    {
      "id": "...",
      "host": "...",
      "hostName": "string",
      "hostEmail": "string",
      "hostPhone": "string",
      "hostAddress": "string",
      "invoiceId": "string",
      "receiptId": "string",
      "hostPlanSetting": "ObjectId",
      "propertiesUnderSubscription": [],
      "dueType": "string",
      "dueStatus": "string",
      "dueFromDate": "Date",
      "dueToDate": "Date",
      "dueDate": "Date",
      "billDate": "Date",
      "amount": "number",
      "tax": "number",
      "totalAmount": "number",
      "paymentId": "string",
      "paymentDate": "Date",
      "paymentData": {},
      "paymentStatus": "string",
      "paymentTimeline": [],
      "propertyListCount": "number",
      "createdAt": "Date",
      "updatedAt": "Date"
    }
  ]
}
```

## Implementation Details

### Files Modified:

1. **Controller**
   - `/apps/hostItYourself/src/hostItYourself.admin.controller.ts`
   - Added `getDashboardSummaryAPI()` endpoint
   - Enhanced `getHostDueListAPI()` with `dateFilter` parameter

2. **Service**
   - `/apps/hostItYourself/src/hostItYourself.admin.service.ts`
   - Added `getDashboardSummary()` method

3. **Repository**
   - `/libs/common/src/repositories/hostItYourself/hostDue.repository.ts`
   - Added `getDashboardSummary()` aggregation method
   - Enhanced `getHostDueList()` to include `propertyListCount` in projection

### Date Filter Logic:

The date filter is processed in the controller before calling the service:

```typescript
if (dateFilter) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  switch (dateFilter.toLowerCase()) {
    case 'today':
      filterStartDate = new Date(today);
      filterEndDate = new Date(today.getTime() + 24 * 60 * 60 * 1000 - 1);
      break;
    case 'last7days':
      filterStartDate = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
      filterEndDate = new Date(now);
      break;
    case 'last30days':
      filterStartDate = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
      filterEndDate = new Date(now);
      break;
    case 'custom':
      // Use provided startDate and endDate
      break;
  }
}
```

### Dashboard Aggregation Logic:

The dashboard summary uses MongoDB aggregation with `$facet` to calculate multiple statistics in a single query:

```typescript
const result = await this.hostDue.aggregate([
  {
    $match: { status: true, deleted: false }
  },
  {
    $facet: {
      totalPaid: [
        { $match: { dueStatus: DueStatus.PAID } },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: { $toDouble: '$totalAmount' } },
            invoiceCount: { $sum: 1 }
          }
        }
      ],
      overdue: [
        {
          $match: {
            dueStatus: { $in: [DueStatus.PENDING, DueStatus.CREATED] },
            dueDate: { $lt: new Date() }
          }
        },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: { $toDouble: '$totalAmount' } },
            count: { $sum: 1 }
          }
        }
      ],
      freeTrial: [
        { $match: { dueStatus: DueStatus.FREE_TRIAL } },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: { $toDouble: '$totalAmount' } },
            count: { $sum: 1 }
          }
        }
      ]
    }
  }
]);
```

## UI Integration Guide

### Frontend Implementation Example:

```typescript
// Fetch dashboard summary
const fetchDashboard = async () => {
  const response = await fetch('/host-it-yourself/api/v1/admin/host-dues-dashboard/');
  const data = await response.json();
  
  // Update UI with:
  // - Total Paid: ₹${data.totalPaid.amount} (${data.totalPaid.invoiceCount} Invoices)
  // - Overdue Amount: ₹${data.overdue.amount} (${data.overdue.count} Overdue)
  // - Free Trial: ${data.freeTrial.count} (₹${data.freeTrial.amount} Amount Users)
};

// Fetch filtered list
const fetchDues = async (dateFilter, dueStatus) => {
  const params = new URLSearchParams({
    dateFilter: dateFilter,
    dueStatus: dueStatus,
    page: 1,
    pageSize: 20
  });
  
  const response = await fetch(`/host-it-yourself/api/v1/admin/host-dues/?${params}`);
  const data = await response.json();
  
  // Display data.data array in table
};
```

## Testing

### Test Dashboard Summary:
```bash
curl -X GET "http://localhost:3000/host-it-yourself/api/v1/admin/host-dues-dashboard/"
```

### Test Date Filters:
```bash
# Today's dues
curl -X GET "http://localhost:3000/host-it-yourself/api/v1/admin/host-dues/?dateFilter=today"

# Last 7 days free trial users
curl -X GET "http://localhost:3000/host-it-yourself/api/v1/admin/host-dues/?dateFilter=last7days&dueStatus=FREE_TRIAL"

# Last 30 days paid invoices
curl -X GET "http://localhost:3000/host-it-yourself/api/v1/admin/host-dues/?dateFilter=last30days&dueStatus=PAID"
```

## Benefits

1. **Performance**: Dashboard summary uses a single aggregation query instead of multiple separate queries
2. **User Experience**: Preset date filters eliminate the need for frontend date calculations
3. **Flexibility**: Supports both preset and custom date ranges
4. **Comprehensive**: Property count helps track free trial users' portfolio size
5. **Backward Compatible**: All existing API calls continue to work as before

## Notes

- All amounts are stored as Decimal128 in MongoDB but returned as numbers in the API
- The overdue calculation uses the current date as the comparison point
- Free trial status is determined by the `dueStatus` field being set to `FREE_TRIAL`
- Property count is optional and may be null/0 for older records
