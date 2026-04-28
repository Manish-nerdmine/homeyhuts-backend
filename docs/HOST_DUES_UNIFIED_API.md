# Host Dues - Combined API with Dashboard Summary

## Summary
Single unified API endpoint that returns both the paginated list of host dues AND dashboard summary statistics in one call. This reduces network requests and improves performance.

## API Endpoint

**Single Endpoint for Everything:**
```
GET /host-it-yourself/api/v1/admin/host-dues/
```

## Response Structure

```json
{
  "totalCount": 542,
  "page": 1,
  "pageSize": 20,
  "data": [
    {
      "id": "...",
      "hostName": "John Doe",
      "hostEmail": "john@example.com",
      "hostPhone": "+91XXXXXXXXXX",
      "dueStatus": "FREE_TRIAL",
      "dueType": "CHANNEL_MANAGER_DUE",
      "propertyListCount": 3,
      "amount": 1000,
      "tax": 180,
      "totalAmount": 1180,
      "dueDate": "2025-12-31T00:00:00.000Z",
      "billDate": "2025-12-17T00:00:00.000Z",
      ...
    }
  ],
  "dashboard": {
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
}
```

## Query Parameters

### Date Filtering
- **`dateFilter`** (string, optional): Preset date filters
  - `'today'` - Show today's records
  - `'last7days'` - Show last 7 days
  - `'last30days'` - Show last 30 days
  - `'custom'` - Use custom startDate/endDate
- **`startDate`** (Date, optional): Custom start date (use with `dateFilter=custom`)
- **`endDate`** (Date, optional): Custom end date (use with `dateFilter=custom`)

### Status Filtering
- **`dueStatus`** (string, optional): Filter by status
  - `'FREE_TRIAL'` - Free trial users
  - `'PAID'` - Paid invoices
  - `'CREATED'` - Created but not paid
  - `'PENDING'` - Pending payment
  - `'EXPIRED'` - Expired dues
  - `'CANCELLED'` - Cancelled dues

### Other Filters
- **`page`** (number, optional): Page number (default: 1)
- **`pageSize`** (number, optional): Items per page (default: 10)
- **`host`** (ObjectId, optional): Filter by specific host
- **`dueType`** (string, optional): Filter by due type
- **`search`** (string, optional): Search by name, email, phone, or address
- `dueFromDate`, `dueToDate`, `dueDate`, `billDate`, `paymentId`, `paymentStatus` - Additional filters

## Usage Examples

### Example 1: Get All Dues with Dashboard
```http
GET /host-it-yourself/api/v1/admin/host-dues/?page=1&pageSize=20
```

**Response:**
```json
{
  "totalCount": 542,
  "page": 1,
  "pageSize": 20,
  "data": [...],
  "dashboard": {
    "totalPaid": { "amount": 71800, "invoiceCount": 127 },
    "overdue": { "amount": 0, "count": 0 },
    "freeTrial": { "amount": 0, "count": 51 }
  }
}
```

### Example 2: Today's Free Trial Users
```http
GET /host-it-yourself/api/v1/admin/host-dues/?dateFilter=today&dueStatus=FREE_TRIAL&page=1&pageSize=10
```

**Use Case:** Display today's free trial signups with overall dashboard stats

### Example 3: Last 7 Days Paid Invoices
```http
GET /host-it-yourself/api/v1/admin/host-dues/?dateFilter=last7days&dueStatus=PAID&page=1&pageSize=20
```

**Use Case:** Show recent payments with dashboard summary

### Example 4: Last 30 Days All Status
```http
GET /host-it-yourself/api/v1/admin/host-dues/?dateFilter=last30days&page=1&pageSize=50
```

**Use Case:** Monthly overview with complete dashboard

### Example 5: Custom Date Range
```http
GET /host-it-yourself/api/v1/admin/host-dues/?dateFilter=custom&startDate=2025-12-01&endDate=2025-12-17&dueStatus=PAID&page=1&pageSize=20
```

**Use Case:** Specific date range analysis

### Example 6: Search with Dashboard
```http
GET /host-it-yourself/api/v1/admin/host-dues/?search=John&page=1&pageSize=10
```

**Use Case:** Search for specific host and see overall stats

## Frontend Integration

### React/TypeScript Example

```typescript
interface DashboardSummary {
  totalPaid: { amount: number; invoiceCount: number };
  overdue: { amount: number; count: number };
  freeTrial: { amount: number; count: number };
}

interface HostDue {
  id: string;
  hostName: string;
  hostEmail: string;
  dueStatus: string;
  propertyListCount: number;
  totalAmount: number;
  // ... other fields
}

interface HostDuesResponse {
  totalCount: number;
  page: number;
  pageSize: number;
  data: HostDue[];
  dashboard: DashboardSummary;
}

const fetchHostDues = async (
  dateFilter: string,
  dueStatus: string,
  page: number = 1
): Promise<HostDuesResponse> => {
  const params = new URLSearchParams({
    dateFilter,
    dueStatus,
    page: page.toString(),
    pageSize: '20'
  });

  const response = await fetch(
    `/host-it-yourself/api/v1/admin/host-dues/?${params}`
  );
  
  return await response.json();
};

// Usage in component
const HostDuesPage = () => {
  const [data, setData] = useState<HostDuesResponse | null>(null);
  const [dateFilter, setDateFilter] = useState('last7days');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    fetchHostDues(dateFilter, statusFilter).then(setData);
  }, [dateFilter, statusFilter]);

  return (
    <div>
      {/* Dashboard Cards */}
      <div className="dashboard-cards">
        <Card>
          <h3>Total Paid</h3>
          <p>₹{data?.dashboard.totalPaid.amount}</p>
          <small>{data?.dashboard.totalPaid.invoiceCount} Invoices</small>
        </Card>
        
        <Card>
          <h3>Overdue Amount</h3>
          <p>₹{data?.dashboard.overdue.amount}</p>
          <small>{data?.dashboard.overdue.count} Overdue</small>
        </Card>
        
        <Card>
          <h3>Free Trial</h3>
          <p>{data?.dashboard.freeTrial.count}</p>
          <small>₹{data?.dashboard.freeTrial.amount} Amount</small>
        </Card>
      </div>

      {/* Filter Buttons */}
      <div className="filters">
        <button onClick={() => setDateFilter('today')}>Today</button>
        <button onClick={() => setDateFilter('last7days')}>Last 7 Days</button>
        <button onClick={() => setDateFilter('last30days')}>Last 30 Days</button>
        
        <select onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Status</option>
          <option value="FREE_TRIAL">Free Trial</option>
          <option value="PAID">Paid</option>
          <option value="CREATED">Created</option>
        </select>
      </div>

      {/* Data Table */}
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Status</th>
            <th>Properties</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {data?.data.map(due => (
            <tr key={due.id}>
              <td>{due.hostName}</td>
              <td>{due.hostEmail}</td>
              <td>{due.dueStatus}</td>
              <td>{due.propertyListCount}</td>
              <td>₹{due.totalAmount}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Pagination */}
      <Pagination
        current={data?.page}
        total={data?.totalCount}
        pageSize={data?.pageSize}
      />
    </div>
  );
};
```

## Performance Benefits

### Single API Call
✅ **Before:** 2 separate API calls
- `/host-dues-dashboard/` - Get dashboard stats
- `/host-dues/` - Get list data

✅ **Now:** 1 combined API call
- `/host-dues/` - Get both dashboard stats AND list data

### Parallel Execution
The backend fetches both list and dashboard data in parallel using `Promise.all()`, so it's as fast as a single query.

```typescript
// Backend executes both queries simultaneously
const [listData, dashboardSummary] = await Promise.all([
  getHostDueList(...),
  getDashboardSummary()
]);
```

## Response Format Details

### Dashboard Object
```typescript
{
  dashboard: {
    totalPaid: {
      amount: number,        // Total amount paid (₹)
      invoiceCount: number   // Number of paid invoices
    },
    overdue: {
      amount: number,        // Total overdue amount (₹)
      count: number          // Number of overdue invoices
    },
    freeTrial: {
      amount: number,        // Total amount from free trial users (₹)
      count: number          // Number of free trial users
    }
  }
}
```

### List Data
Standard paginated list with:
- `totalCount` - Total number of matching records
- `page` - Current page number
- `pageSize` - Items per page
- `data[]` - Array of host due records including:
  - `propertyListCount` - Number of properties (useful for free trial users)
  - All standard due fields (amount, status, dates, etc.)

## Key Features

✅ **One API Call** - Dashboard + List in single request  
✅ **Date Filters** - Today, Last 7 Days, Last 30 Days, Custom  
✅ **Status Filters** - FREE_TRIAL, PAID, CREATED, PENDING, etc.  
✅ **Property Count** - Shows property count for each host  
✅ **Search** - Search by name, email, phone, address  
✅ **Pagination** - Efficient data loading  
✅ **Parallel Execution** - Fast backend performance  
✅ **Backward Compatible** - Existing code still works  

## Testing

### cURL Example
```bash
# Get today's free trial users with dashboard
curl -X GET "http://localhost:3000/host-it-yourself/api/v1/admin/host-dues/?dateFilter=today&dueStatus=FREE_TRIAL&page=1&pageSize=10"

# Get last 7 days paid invoices
curl -X GET "http://localhost:3000/host-it-yourself/api/v1/admin/host-dues/?dateFilter=last7days&dueStatus=PAID&page=1&pageSize=20"
```

### Expected Response
```json
{
  "totalCount": 51,
  "page": 1,
  "pageSize": 10,
  "data": [
    {
      "id": "675a1b2c3d4e5f6a7b8c9d0e",
      "hostName": "John Doe",
      "hostEmail": "john@example.com",
      "hostPhone": "+919876543210",
      "dueStatus": "FREE_TRIAL",
      "propertyListCount": 3,
      "totalAmount": 1180,
      ...
    }
  ],
  "dashboard": {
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
}
```

## Migration Guide

If you previously used the separate `/host-dues-dashboard/` endpoint:

### Before (2 API calls)
```typescript
// Old approach - 2 separate calls
const dashboard = await fetch('/host-dues-dashboard/');
const list = await fetch('/host-dues/?page=1');
```

### After (1 API call)
```typescript
// New approach - single call
const response = await fetch('/host-dues/?page=1');
// response contains both list and dashboard!
```

## Notes

- The `dashboard` field is always included in the response
- Dashboard statistics are calculated across ALL records, not just the filtered/paginated results
- The API uses `Promise.all()` for parallel execution, ensuring fast response times
- All existing query parameters continue to work as before
