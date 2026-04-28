# Property Count Addition to Host Dues API

## Summary
Added `propertyListCount` field to the host dues list API response to display the number of properties associated with users on free trial.

## Changes Made

### 1. Updated Repository Query Projection
**File:** `/libs/common/src/repositories/hostItYourself/hostDue.repository.ts`

**Change:** Added `propertyListCount: 1` to the `$project` stage in the `getHostDueList` method (line 117).

**Impact:** The API now returns the property count for each host due record, which is particularly useful for tracking free trial users and their property counts.

## How to Use

### API Endpoint
```
GET /host-it-yourself/api/v1/admin/host-dues/
```

### Query Parameters
- `page` (optional): Page number for pagination
- `pageSize` (optional): Number of records per page
- `startDate` (optional): Filter by start date
- `endDate` (optional): Filter by end date
- `host` (optional): Filter by host ID
- `dueType` (optional): Filter by due type
- **`dueStatus`** (optional): Filter by due status (e.g., 'FREE_TRIAL', 'CREATED', 'PAID', etc.)
- `dueFromDate` (optional): Filter by due from date
- `dueToDate` (optional): Filter by due to date
- `dueDate` (optional): Filter by specific due date
- `billDate` (optional): Filter by bill date
- `paymentId` (optional): Filter by payment ID
- `paymentStatus` (optional): Filter by payment status
- `search` (optional): Search by host name, email, phone, or address

### Example Usage

#### Get Free Trial Users with Property Count
```http
GET /host-it-yourself/api/v1/admin/host-dues/?dueStatus=FREE_TRIAL&page=1&pageSize=10
```

#### Response Format
```json
{
  "totalCount": 51,
  "page": 1,
  "pageSize": 10,
  "data": [
    {
      "id": "...",
      "host": "...",
      "hostName": "John Doe",
      "hostEmail": "john@example.com",
      "hostPhone": "+91XXXXXXXXXX",
      "hostAddress": "...",
      "dueStatus": "FREE_TRIAL",
      "dueType": "CHANNEL_MANAGER_DUE",
      "propertyListCount": 3,  // <-- NEW FIELD
      "amount": 1000,
      "tax": 180,
      "totalAmount": 1180,
      "dueDate": "2025-12-31T00:00:00.000Z",
      "billDate": "2025-12-17T00:00:00.000Z",
      ...
    }
  ]
}
```

## Available DueStatus Values
Based on the `DueStatus` enum:
- `CREATED` - Due created but not yet paid
- `PENDING` - Due is pending
- `PAID` - Due has been paid
- `EXPIRED` - Due has expired
- `CANCELLED` - Due has been cancelled
- **`FREE_TRIAL`** - User is in free trial period

## Key Points

1. **Property Count Field**: The `propertyListCount` field shows how many properties a host has under their subscription/plan
2. **Free Trial Filtering**: You can filter specifically for free trial users using `dueStatus=FREE_TRIAL`
3. **Backward Compatible**: This change is backward compatible - existing API calls will work the same way and will now additionally receive the property count

## Testing

To test the changes:
1. Query the API with `dueStatus=FREE_TRIAL` parameter
2. Check that the response includes `propertyListCount` for each record
3. Verify the count matches the actual number of properties for the host

## Notes

- The `propertyListCount` field is stored in the database when a due is created (see line 371 in the repository)
- This field is optional and may be `null` or `0` for older records created before this field was added
- The field is particularly useful for tracking users on the free trial and understanding their property portfolio size
