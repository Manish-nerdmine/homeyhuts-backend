# Dynamic Filtered Dashboard - Host Dues API

## 🎯 Overview

The dashboard statistics **change dynamically** based on the applied filters. When you filter by date range, status, or search - the dashboard cards update to show stats for ONLY the filtered data.

## API Endpoint

```
GET /host-it-yourself/api/v1/admin/host-dues/
```

## ✨ Key Feature: Dynamic Dashboard

The dashboard numbers update based on **ALL** applied filters:
- ✅ **Date Filters** (today, last 7 days, last 30 days)
- ✅ **Status Filters** (FREE_TRIAL, PAID, CREATED, etc.)
- ✅ **Search** (by name, email, phone)
- ✅ **Any other filter** (host, dueType, etc.)

## Examples with Dynamic Dashboard

### Example 1: All Data (No Filters)
```http
GET /host-dues/?page=1&pageSize=20
```

**Dashboard Shows:**
```json
{
  "dashboard": {
    "totalPaid": {
      "amount": 71800,      // ← ALL paid invoices
      "invoiceCount": 127   // ← Total count
    },
    "overdue": {
      "amount": 0,          // ← ALL overdue
      "count": 0
    },
    "freeTrial": {
      "amount": 0,          // ← ALL free trial users
      "count": 51
    }
  }
}
```

### Example 2: Filter by "Last 7 Days"
```http
GET /host-dues/?dateFilter=last7days&page=1&pageSize=20
```

**Dashboard Shows ONLY Last 7 Days:**
```json
{
  "dashboard": {
    "totalPaid": {
      "amount": 5200,       // ← Only paid in last 7 days
      "invoiceCount": 8     // ← Only 8 invoices in last 7 days
    },
    "overdue": {
      "amount": 0,
      "count": 0
    },
    "freeTrial": {
      "amount": 0,
      "count": 12           // ← Only 12 trial users in last 7 days
    }
  }
}
```

### Example 3: Filter by "FREE_TRIAL" Status
```http
GET /host-dues/?dueStatus=FREE_TRIAL&page=1&pageSize=20
```

**Dashboard Shows ONLY Free Trial Data:**
```json
{
  "dashboard": {
    "totalPaid": {
      "amount": 0,          // ← No paid among free trial (filtered out)
      "invoiceCount": 0
    },
    "overdue": {
      "amount": 0,          // ← No overdue among free trial (filtered out)
      "count": 0
    },
    "freeTrial": {
      "amount": 0,          // ← Free trial total amount
      "count": 51           // ← All 51 free trial users
    }
  }
}
```

### Example 4: Combined Filters - "Last 7 Days + FREE_TRIAL"
```http
GET /host-dues/?dateFilter=last7days&dueStatus=FREE_TRIAL&page=1&pageSize=20
```

**Dashboard Shows ONLY Last 7 Days FREE_TRIAL:**
```json
{
  "dashboard": {
    "totalPaid": {
      "amount": 0,
      "invoiceCount": 0
    },
    "overdue": {
      "amount": 0,
      "count": 0
    },
    "freeTrial": {
      "amount": 0,
      "count": 12           // ← Only 12 free trial users in last 7 days
    }
  }
}
```

### Example 5: Search Filter
```http
GET /host-dues/?search=John&page=1&pageSize=20
```

**Dashboard Shows ONLY Users Matching "John":**
```json
{
  "dashboard": {
    "totalPaid": {
      "amount": 2500,       // ← Total paid by users named "John"
      "invoiceCount": 3     // ← 3 paid invoices from "John"
    },
    "overdue": {
      "amount": 0,
      "count": 0
    },
    "freeTrial": {
      "amount": 0,
      "count": 2            // ← 2 free trial users named "John"
    }
  }
}
```

### Example 6: Custom Date Range + Status
```http
GET /host-dues/?dateFilter=custom&startDate=2025-12-01&endDate=2025-12-17&dueStatus=PAID&page=1&pageSize=20
```

**Dashboard Shows December 1-17 PAID Invoices:**
```json
{
  "dashboard": {
    "totalPaid": {
      "amount": 15600,      // ← Paid between Dec 1-17
      "invoiceCount": 24    // ← 24 invoices in this period
    },
    "overdue": {
      "amount": 0,          // ← Filtered out (status != PAID)
      "count": 0
    },
    "freeTrial": {
      "amount": 0,          // ← Filtered out (status != PAID)
      "count": 0
    }
  }
}
```

## How It Works

### Backend Logic

1. **Apply filters to base query** - All filters are applied to the initial MongoDB match
2. **Split by status within filtered set** - Dashboard then splits the filtered data by status
3. **Return filtered stats** - Dashboard shows stats ONLY for the filtered subset

### Visualization

```
All Data (542 records)
         ↓
Apply Filters (dateFilter=last7days)
         ↓
Filtered Data (47 records in last 7 days)
         ↓
Dashboard Splits Filtered Data:
├─ totalPaid: 8 paid records → ₹5,200
├─ overdue: 0 overdue records → ₹0
└─ freeTrial: 12 trial records → 12 users
```

## Query Parameters (All Affect Dashboard)

### Date Filters
- `dateFilter` - Preset ranges that affect dashboard
  - `'today'` - Dashboard shows today's stats only
  - `'last7days'` - Dashboard shows last 7 days stats only
  - `'last30days'` - Dashboard shows last 30 days stats only
  - `'custom'` - Dashboard shows custom range stats only

### Status Filters
- `dueStatus` - Filters dashboard calculations
  - `'FREE_TRIAL'` - Dashboard shows only trial-related stats
  - `'PAID'` - Dashboard shows only paid-related stats
  - `'CREATED'` - Dashboard shows only created-related stats

### Other Filters
- `search` - Dashboard reflects search results
- `host` - Dashboard shows stats for specific host
- `dueType` - Dashboard filters by due type
- All other filters affect dashboard calculations

## UI/UX Benefits

### 1. **Contextual Information**
```
User clicks "Last 7 Days"
→ Dashboard shows: "8 paid invoices (₹5,200) in last 7 days"
→ User understands the recent payment trend
```

### 2. **Filtered Analysis**
```
User clicks "FREE_TRIAL"
→ Dashboard shows: "51 free trial users, 0 paid"
→ User sees free trial conversion metrics
```

### 3. **Date Range Analysis**
```
User selects "December 1-17"
→ Dashboard shows: "24 paid invoices (₹15,600)"
→ User understands monthly revenue
```

### 4. **Search Context**
```
User searches "John"
→ Dashboard shows: "3 paid John's, 2 trial John's"
→ User sees specific user's contribution
```

## Frontend Integration

### React Example with Dynamic Dashboard

```typescript
const HostDuesPage = () => {
  const [filters, setFilters] = useState({
    dateFilter: 'last7days',
    dueStatus: '',
    search: ''
  });
  const [data, setData] = useState(null);

  const fetchData = async () => {
    const params = new URLSearchParams({
      dateFilter: filters.dateFilter,
      dueStatus: filters.dueStatus,
      search: filters.search,
      page: '1',
      pageSize: '20'
    });

    const response = await fetch(`/host-dues/?${params}`);
    const result = await response.json();
    setData(result);
  };

  useEffect(() => {
    fetchData();
  }, [filters]);

  return (
    <div>
      {/* Dashboard Cards - Updates with filters */}
      <DashboardCards>
        <Card>
          <h3>Total Paid</h3>
          <Amount>₹{data?.dashboard.totalPaid.amount}</Amount>
          <Subtitle>
            {data?.dashboard.totalPaid.invoiceCount} Invoices
            {filters.dateFilter !== '' && (
              <FilterLabel>in {filters.dateFilter}</FilterLabel>
            )}
          </Subtitle>
        </Card>

        <Card>
          <h3>Overdue Amount</h3>
          <Amount>₹{data?.dashboard.overdue.amount}</Amount>
          <Subtitle>
            {data?.dashboard.overdue.count} Overdue
            {filters.dateFilter !== '' && (
              <FilterLabel>in {filters.dateFilter}</FilterLabel>
            )}
          </Subtitle>
        </Card>

        <Card>
          <h3>Free Trial</h3>
          <Amount>{data?.dashboard.freeTrial.count}</Amount>
          <Subtitle>
            ₹{data?.dashboard.freeTrial.amount} Amount
            {filters.dateFilter !== '' && (
              <FilterLabel>in {filters.dateFilter}</FilterLabel>
            )}
          </Subtitle>
        </Card>
      </DashboardCards>

      {/* Filter Buttons - Change dashboard */}
      <FilterBar>
        <ButtonGroup>
          <Button 
            active={filters.dateFilter === ''}
            onClick={() => setFilters({...filters, dateFilter: ''})}
          >
            All Time
          </Button>
          <Button 
            active={filters.dateFilter === 'today'}
            onClick={() => setFilters({...filters, dateFilter: 'today'})}
          >
            Today
          </Button>
          <Button 
            active={filters.dateFilter === 'last7days'}
            onClick={() => setFilters({...filters, dateFilter: 'last7days'})}
          >
            Last 7 Days
          </Button>
          <Button 
            active={filters.dateFilter === 'last30days'}
            onClick={() => setFilters({...filters, dateFilter: 'last30days'})}
          >
            Last 30 Days
          </Button>
        </ButtonGroup>

        <Select 
          value={filters.dueStatus}
          onChange={(e) => setFilters({...filters, dueStatus: e.target.value})}
        >
          <option value="">All Status</option>
          <option value="FREE_TRIAL">Free Trial</option>
          <option value="PAID">Paid</option>
          <option value="CREATED">Created</option>
          <option value="PENDING">Pending</option>
        </Select>
      </FilterBar>

      {/* Data Table */}
      <Table data={data?.data} />
    </div>
  );
};
```

## Complete Response Structure

```typescript
{
  totalCount: number,           // Total filtered records
  page: number,                 // Current page
  pageSize: number,             // Items per page
  data: Array<{                 // Paginated filtered records
    id: string,
    hostName: string,
    dueStatus: string,
    propertyListCount: number,
    totalAmount: number,
    // ... other fields
  }>,
  dashboard: {                  // Stats for filtered data
    totalPaid: {
      amount: number,           // Sum of paid invoices in filter
      invoiceCount: number      // Count of paid invoices in filter
    },
    overdue: {
      amount: number,           // Sum of overdue in filter
      count: number             // Count of overdue in filter
    },
    freeTrial: {
      amount: number,           // Amount from trial users in filter
      count: number             // Count of trial users in filter
    }
  }
}
```

## Use Cases

### 1. Daily Revenue Check
```http
GET /host-dues/?dateFilter=today&dueStatus=PAID
```
Dashboard shows: Today's paid amount & count

### 2. Weekly Free Trial Growth
```http
GET /host-dues/?dateFilter=last7days&dueStatus=FREE_TRIAL
```
Dashboard shows: New trial users this week

### 3. Monthly Revenue Report
```http
GET /host-dues/?dateFilter=last30days&dueStatus=PAID
```
Dashboard shows: Last 30 days paid amount

### 4. Host-Specific Analysis
```http
GET /host-dues/?host=675a1b2c3d4e5f6a7b8c9d0e
```
Dashboard shows: All stats for specific host

### 5. Search Impact
```http
GET /host-dues/?search=premium
```
Dashboard shows: Stats for premium hosts only

## Performance

- ✅ **Single MongoDB query** with filters applied at database level
- ✅ **Parallel execution** of list and dashboard via `Promise.all()`
- ✅ **Efficient aggregation** using `$facet` pipeline
- ✅ **Fast response time** even with complex filters

## Testing

```bash
# Test 1: All data
curl "http://localhost:3000/host-it-yourself/api/v1/admin/host-dues/?page=1"

# Test 2: Last 7 days
curl "http://localhost:3000/host-it-yourself/api/v1/admin/host-dues/?dateFilter=last7days&page=1"

# Test 3: Free trial only
curl "http://localhost:3000/host-it-yourself/api/v1/admin/host-dues/?dueStatus=FREE_TRIAL&page=1"

# Test 4: Combined filters
curl "http://localhost:3000/host-it-yourself/api/v1/admin/host-dues/?dateFilter=last7days&dueStatus=PAID&page=1"
```

## Summary

🎯 **Dynamic Dashboard** - Stats change with every filter  
📊 **Contextual Metrics** - Always relevant to current view  
⚡ **Fast Performance** - Parallel query execution  
🔍 **Deep Insights** - Filter by date, status, search  
💡 **User-Friendly** - Clear, actionable information  

The dashboard is now intelligent and context-aware!
