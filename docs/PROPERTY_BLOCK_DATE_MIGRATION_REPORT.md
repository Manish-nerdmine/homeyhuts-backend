# PropertyBlockDate Migration Analysis Report

## Migration Summary

**Old Logic:** One record per blocked day (e.g., 10 records for a 10-day block, each with `startDate` only)

**New Logic:** Single record with `startDate` and `endDate` representing a range (1 record for a 10-day block)

### Date Storage Rules:
- **For Bookings:** `startDate` = checkIn date, `endDate` = checkOut date (blocked nights are from startDate up to but NOT including endDate)
- **For Manual Blocks:** `startDate` = first blocked date, `endDate` = last blocked date + 1 day

### Timestamp Consideration:
- Time components matter for comparisons
- All date comparisons should normalize to UTC midnight or use proper range queries

---

## Analysis Status Legend

| Status | Meaning |
|--------|---------|
| ✅ UPDATED | Logic has been updated to support date ranges |
| ⚠️ NEEDS REVIEW | Logic may need updates or verification |
| ❌ UPDATE NEEDED | Logic uses old single-date pattern, needs fixing |
| 🔍 REVIEW RECOMMENDED | Complex logic that should be manually verified |

---

## 1. SCHEMA & MODEL DEFINITIONS

### File: `libs/common/src/models/propertyBlockDate.schema.ts`

| Lines | Component | Status | Notes |
|-------|-----------|--------|-------|
| 1-42 | Schema Definition | ✅ UPDATED | Has both `startDate` and `endDate` as required fields |

---

## 2. REPOSITORY LAYER

### File: `apps/property/src/propertyBlockDate/propertyBlockDate.repository.ts`

| Lines | Method | Status | Notes |
|-------|--------|--------|-------|
| 26-28 | `createBlockdates()` | ✅ UPDATED | Creates records with startDate/endDate |
| 30-149 | `deleteBlockDates()` | ✅ UPDATED | Has 5-case split logic for range deletion |
| 449-467 | `getPropertyBlockDateList()` | ✅ UPDATED | Uses both startDate and endDate in query |
| 469-483 | `checkPropertyBlockDate()` | ✅ UPDATED | Uses `$or: [{ startDate: { $gte } }, { endDate: { $gte } }]` |
| 485-509 | `getBlockedProperties()` | ✅ UPDATED | Proper overlap detection with `$and` and `$or` conditions |
| 511-545 | `findOverlappingRecord2()` | ✅ UPDATED | Proper range overlap detection |
| 547-583 | `findOverlappingRecord()` | ✅ UPDATED | Three-part OR condition for overlaps |
| 585-616 | `deleteBookedBlockDate()` | ❌ UPDATE NEEDED | **BUG: Uses only `startDate` in query, missing endDate overlap check** |
| 618-656 | `deleteCancelledBlockDate()` | ❌ UPDATE NEEDED | **BUG: Iterates per date and checks only `startDate` range within single day** |
| 658-685 | `findOverLappingRecordTransaction()` | ✅ UPDATED | Uses proper range queries |
| 755-782 | `getBlockDateList()` | ⚠️ NEEDS REVIEW | Check if date range filter uses proper overlap logic |
| 797-852 | `createBulkPropertyBlock()` | ✅ UPDATED | Uses range-based creation |

#### Critical Issues in Repository:

**`deleteBookedBlockDate()` (Lines 585-616):**
```javascript
// CURRENT (OLD LOGIC) - BUGGY
startDate: {
  $gte: new Date(deleteBookedBlockDateDto?.checkInDate),
  $lte: new Date(deleteBookedBlockDateDto?.checkOutDate),
}

// SHOULD BE (NEW LOGIC)
$or: [
  { startDate: { $lt: checkOutDate }, endDate: { $gt: checkInDate } }, // Overlaps
]
```

**`deleteCancelledBlockDate()` (Lines 618-656):**
```javascript
// CURRENT (OLD LOGIC) - BUGGY - Iterates per date
for (const date of dateObjects) {
  startDate: { $gte: startOfDay, $lte: endOfDay }
}

// SHOULD BE (NEW LOGIC) - Range-based
$or: [
  { startDate: { $lte: endDate }, endDate: { $gte: startDate } }
]
```

---

## 3. SERVICE LAYER

### File: `apps/property/src/propertyBlockDate/propertyBlockDate.service.ts`

| Lines | Method | Status | Notes |
|-------|--------|--------|-------|
| 104-238 | `getPropertyBlockDates()` | ✅ UPDATED | Merges ranges by blockId/bookingId |
| 242-244 | `checkPropertyBlockDates()` | ✅ UPDATED | Delegates to repository |
| 246-251 | `getBlockedProperties()` | ✅ UPDATED | Proper range check |
| 424-549 | `updateBookingBlockDate()` | ✅ UPDATED | Creates single range record with split logic |
| 610-621 | `checkBlockDates()` | ✅ UPDATED | Uses `findOverlappingRecord` |
| 622-647 | `createBlockDateRange()` | ✅ UPDATED | Processes date pairs as ranges |
| 649-671 | `deleteBlockDateRange()` | ✅ UPDATED | Processes date pairs for deletion |
| 674-877 | `createOtherOtaBookingBlock()` | ✅ UPDATED | Creates single range record |
| 880-987 | `updatePropertyBlockDatesWithSplit()` | ✅ UPDATED | Smart split logic for property document |
| 989-1160 | `updateBlockDateForChannelManager()` | ✅ UPDATED | Creates range with split logic |
| 1162-1173 | `checkBlockDate()` | ✅ UPDATED | Uses `findOverlappingRecord` |
| 1175-1177 | `deleteBookedBlockDate()` | ❌ UPDATE NEEDED | **Delegates to buggy repository method** |
| 2242-2328 | `deleteBlockDates()` | ✅ UPDATED | Complex deletion with retry logic |
| 3848-3872 | `checkBlockDateForManagePrice()` | ❌ UPDATE NEEDED | **Uses old single-date check logic** |
| 3958-4020 | `getBlockDataListforSync()` | ✅ UPDATED | Expands ranges to individual dates for channel sync |

#### Critical Issue:

**`checkBlockDateForManagePrice()` (Lines 3848-3872):**
```javascript
// CURRENT (OLD LOGIC) - BUGGY
startDate: {
  $gte: checkBookingDateDto?.startDate,
  $lte: endOfDay,  // Only checks if startDate falls within single day
}

// SHOULD BE (NEW LOGIC)
$or: [
  { startDate: { $lt: endDate }, endDate: { $gt: startDate } }
]
```

---

## 4. CONTROLLER LAYER

### File: `apps/property/src/propertyBlockDate/propertyBlockDate.controller.ts`

| Lines | Endpoint | Status | Notes |
|-------|----------|--------|-------|
| 36-43 | GET `/:propertySerialId` | ✅ UPDATED | Uses updated service |
| 49-50 | POST `/` | ✅ UPDATED | Creates range blocks |
| 55-56 | PUT `/update-block-date-reasons` | ✅ UPDATED | N/A for range logic |
| 61-62 | PUT `/delete` | ✅ UPDATED | Uses range deletion |
| 87-88 | `blockBookingDate` (MESSAGE) | ✅ UPDATED | Uses updated service |
| 92-95 | `blockDateForChannelManager` (MESSAGE) | ✅ UPDATED | Uses updated service |
| 99-100 | `blockOtherOtaBookingDate` (MESSAGE) | ✅ UPDATED | Uses updated service |
| 104-111 | `unBlockOtherOtaBookingDate` (MESSAGE) | ⚠️ NEEDS REVIEW | Verify proper range handling |
| 115-116 | `checkBlockedDate` (MESSAGE) | ✅ UPDATED | Uses overlap detection |
| 120-121 | `deleteCancelledBlockDate` (MESSAGE) | ❌ UPDATE NEEDED | **Delegates to buggy method** |
| 164-169 | `deleteBookingBlockDate` (MESSAGE) | ❌ UPDATE NEEDED | **Delegates to buggy method** |

---

## 5. PROPERTY REPOSITORY

### File: `apps/property/src/property/property.repository.ts`

| Lines | Method | Status | Notes |
|-------|--------|--------|-------|
| 194-200 | `addPropertyBlockDates()` | ✅ UPDATED | Adds range records |
| 202-212 | `addParentPropertyBlockDates()` | ✅ UPDATED | Transactional add |
| 213-223 | `pullParentPropertyBlockDates()` | ✅ UPDATED | Removes by ID |
| 225-272 | `updatePropertyBlockDates()` | ✅ UPDATED | Pull/push operations |
| 283-301 | `deleteBlockDateFromProperty()` | ✅ UPDATED | Removes from property document |
| 4783-4804 | `blockDatesInPropertySingleDate()` | ❌ UPDATE NEEDED | **Uses old query pattern** |
| 4807-4860 | `blockDatesInProperty()` | ❌ UPDATE NEEDED | **Uses old query pattern** |

#### Critical Issues:

**`blockDatesInPropertySingleDate()` & `blockDatesInProperty()` (Lines 4783-4860):**
```javascript
// CURRENT (OLD LOGIC) - BUGGY
{ 'blockDates.startDate': { $gte: startDate } },
{ 'blockDates.endDate': { $lte: endDate } }

// SHOULD BE (NEW LOGIC) - Proper overlap detection
{
  blockDates: {
    $elemMatch: {
      startDate: { $lt: endDate },
      endDate: { $gt: startDate },
      status: true,
      deleted: false
    }
  }
}
```

---

## 6. PROPERTY SEARCH SERVICE

### File: `apps/property/src/propertySearch/propertySearch.service.ts`

| Lines | Feature | Status | Notes |
|-------|---------|--------|-------|
| 1814-1881 | `nextAvailableDate` calculation (Query 1) | ✅ UPDATED | Uses `$gte startDate` and `$lt endDate` |
| 2408-2475 | `nextAvailableDate` calculation (Query 2) | ✅ UPDATED | Same logic as above |

The search aggregation pipeline correctly checks:
```javascript
$and: [
  { $gte: ['$$currentDate', '$$block.startDate'] },
  { $lt: ['$$currentDate', '$$block.endDate'] }
]
```

---

## 7. CALENDAR SYNC SERVICE

### File: `apps/property/src/propertyCalenderSync/propertyCalenderSync.service.ts`

| Lines | Method | Status | Notes |
|-------|--------|--------|-------|
| 106-139 | `addCanlenderSync()` | ❌ UPDATE NEEDED | **Multiple issues found** |
| 165-183 | `getCalenderDisconnected()` | ⚠️ NEEDS REVIEW | Uses `dayjs(block.startDate)` only |

#### Critical Issues:

**`addCanlenderSync()` (Lines 106-139):**
1. **Line 138-139: DUPLICATE CALL BUG** - `createBlockDate` is called TWICE
2. **Lines 106-124: Expanding ranges to individual dates** - This creates an array of individual dates then passes to createBlockDate. While this might work, it's inefficient.

```javascript
// CURRENT CODE - Lines 138-139
await this.propertyBlockDateService.createBlockDate(blockDateDto);
await this.propertyBlockDateService.createBlockDate(blockDateDto); // DUPLICATE!

// Also at Lines 171-173, uses only startDate:
const blockDates: any = getBlockDates.map((block) =>
  dayjs(block.startDate).format('YYYY-MM-DD'),
);
// SHOULD also consider endDate for proper range representation
```

---

## 8. BOOKING SERVICE

### File: `apps/booking/src/booking.service.ts`

| Lines | Feature | Status | Notes |
|-------|---------|--------|-------|
| 209-216 | `createBooking` - propertyDetailsForBooking | ✅ UPDATED | Passes startDate/endDate |
| 803+ | `deleteBookingBlockDate` calls | ⚠️ NEEDS REVIEW | Verify checkIn/checkOut properly cover range |
| 2877 | `createOtherOTABooking` | ✅ UPDATED | Uses range dates |
| 3587 | `createBookingRequest` | ✅ UPDATED | Uses range dates |
| 4643+ | Various `blockOtherOtaBookingDate` calls | ✅ UPDATED | Passes startDate/endDate |
| 4656+ | Various `blockBookingDate` calls | ✅ UPDATED | Passes startDate/endDate |

---

## 9. CHANNEL MANAGER SERVICES

### File: `apps/channelManager/src/channelManager.controller.ts`

| Lines | Feature | Status | Notes |
|-------|---------|--------|-------|
| 354-365 | `deleteCancelledBlockDate` call | ❌ UPDATE NEEDED | **Calls buggy method with date array** |

### File: `apps/channelManagerX/src/channelManager.service.ts`

| Status | Notes |
|--------|-------|
| ✅ UPDATED | Uses BlockType enum properly, sends availability updates |

---

## 10. PROPERTY MANAGE PRICE SERVICE

### File: `apps/property/src/propertyManagePrice/propertyManagePrice.service.ts`

| Lines | Method | Status | Notes |
|-------|--------|--------|-------|
| 229, 566, 815 | `checkBlockDateForManagePrice` calls | ❌ UPDATE NEEDED | **Calls buggy method** |

---

## SUMMARY OF ITEMS NEEDING UPDATE

### HIGH PRIORITY (Blocking/Core Functionality)

| # | File | Method/Lines | Issue | Impact |
|---|------|--------------|-------|--------|
| 1 | `propertyBlockDate.repository.ts` | `deleteBookedBlockDate()` L585-616 | Uses only `startDate` range check | Booking cancellation may not properly delete all blocked dates |
| 2 | `propertyBlockDate.repository.ts` | `deleteCancelledBlockDate()` L618-656 | Iterates per individual date | Inefficient and may miss range blocks |
| 3 | `propertyBlockDate.service.ts` | `checkBlockDateForManagePrice()` L3848-3872 | Uses old single-date check | May allow price changes on booked dates |
| 4 | `property.repository.ts` | `blockDatesInProperty()` L4807-4860 | Wrong overlap query | Search/filter may not correctly identify blocked properties |
| 5 | `property.repository.ts` | `blockDatesInPropertySingleDate()` L4783-4804 | Wrong overlap query | Same as above |

### MEDIUM PRIORITY (Edge Cases/Efficiency)

| # | File | Method/Lines | Issue | Impact |
|---|------|--------------|-------|--------|
| 6 | `propertyCalenderSync.service.ts` | `addCanlenderSync()` L138-139 | DUPLICATE createBlockDate call | Creates duplicate blocks from iCal sync |
| 7 | `propertyCalenderSync.service.ts` | `getCalenderDisconnected()` L171-173 | Only maps startDate | May not properly identify all dates to unblock |
| 8 | `channelManager.controller.ts` | L354-365 | Calls `deleteCancelledBlockDate` | Inventory updates may fail |

### LOW PRIORITY (Monitoring/Verification)

| # | File | Method/Lines | Issue | Impact |
|---|------|--------------|-------|--------|
| 9 | `propertyBlockDate.controller.ts` | `deleteCancelledBlockDate` MESSAGE | Delegates to buggy method | Secondary effect |
| 10 | `propertyBlockDate.controller.ts` | `deleteBookingBlockDate` MESSAGE | Delegates to buggy method | Secondary effect |

---

## RECOMMENDED FIXES

### Fix 1: `deleteBookedBlockDate()` in propertyBlockDate.repository.ts

```typescript
async deleteBookedBlockDate(deleteBookedBlockDateDto: DeleteBookedBlockDateDto) {
  const checkInDate = new Date(deleteBookedBlockDateDto?.checkInDate);
  const checkOutDate = new Date(deleteBookedBlockDateDto?.checkOutDate);

  return await this.model.updateMany(
    {
      propertyId: new ObjectId(deleteBookedBlockDateDto?.propertyId),
      status: true,
      deleted: false,
      // Find overlapping blocks (not just startDate within range)
      $or: [
        { startDate: { $lt: checkOutDate }, endDate: { $gt: checkInDate } }
      ],
      blockType: {
        $in: [BlockType.BOOKING, BlockType.CHANNELMANAGER, BlockType.BOOKING_REQUEST]
      }
    },
    { $set: { status: false, deleted: true } }
  ).exec();
}
```

### Fix 2: `deleteCancelledBlockDate()` in propertyBlockDate.repository.ts

```typescript
async deleteCancelledBlockDate(startDate: Date, endDate: Date, propertyId: Types.ObjectId) {
  return await this.model.updateMany(
    {
      propertyId: propertyId,
      status: true,
      deleted: false,
      // Find all overlapping blocks
      $or: [
        { startDate: { $lt: endDate }, endDate: { $gt: startDate } }
      ],
      blockType: {
        $in: [
          BlockType.BOOKING,
          BlockType.CHANNELMANAGER,
          BlockType.OTHEROTA,
          BlockType.BOOKING_REQUEST,
          BlockType.MANUAL_DIRECT_BOOKING
        ]
      }
    },
    { $set: { status: false, deleted: true } }
  ).exec();
}
```

### Fix 3: `checkBlockDateForManagePrice()` in propertyBlockDate.service.ts

```typescript
async checkBlockDateForManagePrice(checkBookingDateDto: CheckBookingDateDto) {
  const startDate = new Date(checkBookingDateDto?.startDate);
  const endDate = new Date(checkBookingDateDto?.endDate);

  const checkExistingBlockDate = await this.propertyBlockDateRepository.find({
    status: true,
    deleted: false,
    propertyId: checkBookingDateDto?.propertyId,
    blockType: BlockType.BOOKING,
    // Check for any overlap with the date range
    $or: [
      { startDate: { $lt: endDate }, endDate: { $gt: startDate } }
    ]
  });

  if (checkExistingBlockDate?.length > 0) {
    throw new BadRequestException({
      message: 'Already we have Booking so price not updated',
      data: {
        BookingDate: checkExistingBlockDate.map((el) => ({
          startDate: el.startDate,
          endDate: el.endDate
        })),
      },
    });
  }
  return true;
}
```

### Fix 4 & 5: `blockDatesInProperty()` methods in property.repository.ts

```typescript
async blockDatesInProperty(propertyIds: Types.ObjectId[], startDate: Date, endDate: Date) {
  return this.model.find({
    _id: { $in: propertyIds },
    status: true,
    deleted: false,
    propertyStatus: { $nin: ['draft'] },
    blockDates: {
      $elemMatch: {
        status: true,
        deleted: { $ne: true },
        // Proper overlap detection
        startDate: { $lt: endDate },
        endDate: { $gt: startDate }
      }
    }
  }).select(['_id', 'blockDates']);
}
```

### Fix 6: Remove duplicate call in propertyCalenderSync.service.ts

```typescript
// Line 138-139 - REMOVE ONE OF THESE:
await this.propertyBlockDateService.createBlockDate(blockDateDto);
// await this.propertyBlockDateService.createBlockDate(blockDateDto); // DELETE THIS LINE
```

---

## TESTING CHECKLIST

After implementing fixes, test the following scenarios:

### Booking Flow
- [ ] Create a booking for 5-10 Dec - verify single range record created
- [ ] Cancel the booking - verify all blocked dates are released
- [ ] Create overlapping booking request - should be rejected

### Block Date Management
- [ ] Block dates 1-15 Dec manually
- [ ] Unblock dates 5-10 Dec - verify split into two ranges (1-4 and 11-15)
- [ ] Block dates 8-12 Dec on same property - verify overlap handling

### Search & Availability
- [ ] Search for properties on 5-10 Dec - blocked properties should be excluded
- [ ] Verify `nextAvailableDate` calculation is correct

### Channel Manager / iCal Sync
- [ ] Import iCal with blocked dates - verify no duplicates
- [ ] Disconnect calendar - verify all blocks are removed
- [ ] Availability sync to channel manager - verify correct dates sent

### Price Management
- [ ] Try to set price for booked dates - should be rejected
- [ ] Set price for available dates - should succeed

---

## TIMESTAMP CONSIDERATIONS

Ensure all date comparisons handle timezone properly:

1. **Normalize to midnight UTC** when comparing dates:
   ```javascript
   const date = new Date(inputDate);
   date.setUTCHours(0, 0, 0, 0);
   ```

2. **Use ISO string format** for MongoDB queries when needed:
   ```javascript
   startDate: { $gte: date.toISOString() }
   ```

3. **Be consistent** - if storing dates with checkIn/checkOut times, query with same time components

---

## 11. OCCUPANCY CALCULATION - CRITICAL NEW FINDINGS

### File: `apps/property/src/property/property.repository.ts`

| Lines | Method | Status | Notes |
|-------|--------|--------|-------|
| 5438-5513 | `getPropertyOccupancyList()` | ❌ UPDATE NEEDED | **CRITICAL: Uses $size to count records instead of days** |
| 5578-5760 | `getPropertyOccupancyExport()` | ❌ UPDATE NEEDED | **CRITICAL: Same issue as above** |

#### CRITICAL BUG - `occupancyRate` Calculation (Lines 5495-5513):

The occupancy calculation counts **number of block records** instead of **actual blocked days**:

```javascript
// CURRENT (BUGGY) - Lines 5495-5513
{
  $addFields: {
    occupiedDays: {
      $size: '$propertyBlocks',  // LINE 5498 - WRONG! Counts records, not days
    },
    totalDays: totalDays,
  },
},
{
  $addFields: {
    occupancyRate: {
      $cond: [
        { $eq: ['$totalDays', 0] },
        0,
        { $multiply: [{ $divide: [{ $size: '$propertyBlocks' }, '$totalDays'] }, 100] },
        //                         ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
        //                         LINE 5509 - WRONG! Same issue
      ],
    },
  },
},
```

**Why This Is Wrong:**
- With OLD logic: 10 blocked days = 10 records, so `$size` = 10 ✓
- With NEW logic: 10 blocked days = 1 range record, so `$size` = 1 ✗
- **Result:** Occupancy shows 10% instead of 100%!

#### Additional Issue - Day-of-Week Filter (Lines 5458-5462):

```javascript
// CURRENT (BUGGY) - Only checks startDate's weekday
{
  $expr: {
    $in: [{ $dayOfWeek: '$startDate' }, selectedDayNumbersMongo],  // LINE 5460
  },
},
```

**Why This Is Wrong:**
- A Mon-Fri block (5 days) is filtered by Monday's weekday only
- Filtering by "weekends only" would miss a Thu-Sun block

---

## 12. SEARCH V3 SERVICE - ADDITIONAL FINDINGS

### File: `apps/property/src/propertySearchV3/propertySearch.service.ts`

| Lines | Method | Status | Notes |
|-------|--------|--------|-------|
| 714-730 | Search filter with blockDates | ⚠️ NEEDS REVIEW | Complex $not $elemMatch logic |
| 3230-3267 | Availability aggregation | ⚠️ NEEDS REVIEW | Uses endDate >= today which may be too broad |

---

## UPDATED SUMMARY - ALL ITEMS NEEDING UPDATE

### CRITICAL PRIORITY (Dashboard/Reports)

| # | File | Method/Lines | Issue | Impact |
|---|------|--------------|-------|--------|
| **11** | `property.repository.ts` | `getPropertyOccupancyList()` L5495-5513 | **Uses $size to count records not days** | **Occupancy percentage completely wrong** |
| **12** | `property.repository.ts` | `getPropertyOccupancyExport()` L5737-5744 | **Same $size issue** | **Export reports have wrong data** |
| **13** | `property.repository.ts` | Occupancy - Day-of-week filter L5460 | **Only checks startDate weekday** | **Filtering by weekday is broken** |

### HIGH PRIORITY (Blocking/Core Functionality)

| # | File | Method/Lines | Issue | Impact |
|---|------|--------------|-------|--------|
| 1 | `propertyBlockDate.repository.ts` | `deleteBookedBlockDate()` L585-616 | Uses only `startDate` range check | Booking cancellation may not properly delete all blocked dates |
| 2 | `propertyBlockDate.repository.ts` | `deleteCancelledBlockDate()` L618-656 | Iterates per individual date | Inefficient and may miss range blocks |
| 3 | `propertyBlockDate.service.ts` | `checkBlockDateForManagePrice()` L3848-3872 | Uses old single-date check | May allow price changes on booked dates |
| 4 | `property.repository.ts` | `blockDatesInProperty()` L4807-4860 | Wrong overlap query | Search/filter may not correctly identify blocked properties |
| 5 | `property.repository.ts` | `blockDatesInPropertySingleDate()` L4783-4804 | Wrong overlap query | Same as above |

### MEDIUM PRIORITY (Edge Cases/Efficiency)

| # | File | Method/Lines | Issue | Impact |
|---|------|--------------|-------|--------|
| 6 | `propertyCalenderSync.service.ts` | `addCanlenderSync()` L138-139 | DUPLICATE createBlockDate call | Creates duplicate blocks from iCal sync |
| 7 | `propertyCalenderSync.service.ts` | `getCalenderDisconnected()` L171-173 | Only maps startDate | May not properly identify all dates to unblock |
| 8 | `channelManager.controller.ts` | L354-365 | Calls `deleteCancelledBlockDate` | Inventory updates may fail |

### LOW PRIORITY (Monitoring/Verification)

| # | File | Method/Lines | Issue | Impact |
|---|------|--------------|-------|--------|
| 9 | `propertyBlockDate.controller.ts` | `deleteCancelledBlockDate` MESSAGE | Delegates to buggy method | Secondary effect |
| 10 | `propertyBlockDate.controller.ts` | `deleteBookingBlockDate` MESSAGE | Delegates to buggy method | Secondary effect |

---

## NEW RECOMMENDED FIXES

### Fix 11 & 12: Occupancy Calculation in property.repository.ts

The occupancy calculation needs to calculate **actual days** from each block range, not count records.

**Option A: Calculate days in aggregation pipeline:**
```javascript
{
  $addFields: {
    occupiedDays: {
      $sum: {
        $map: {
          input: '$propertyBlocks',
          as: 'block',
          in: {
            $dateDiff: {
              startDate: '$$block.startDate',
              endDate: '$$block.endDate',
              unit: 'day'
            }
          }
        }
      }
    },
    totalDays: totalDays,
  },
},
{
  $addFields: {
    occupancyRate: {
      $cond: [
        { $eq: ['$totalDays', 0] },
        0,
        { $multiply: [{ $divide: ['$occupiedDays', '$totalDays'] }, 100] },
      ],
    },
  },
},
```

**Option B: Use $reduce for more complex day-of-week filtering:**
```javascript
{
  $addFields: {
    occupiedDays: {
      $reduce: {
        input: '$propertyBlocks',
        initialValue: 0,
        in: {
          $add: [
            '$$value',
            {
              // Calculate days between startDate and endDate
              // considering only selected weekdays
              $size: {
                $filter: {
                  input: {
                    $range: [
                      0,
                      { $dateDiff: { startDate: '$$this.startDate', endDate: '$$this.endDate', unit: 'day' } }
                    ]
                  },
                  as: 'dayOffset',
                  cond: {
                    $in: [
                      { $dayOfWeek: { $dateAdd: { startDate: '$$this.startDate', unit: 'day', amount: '$$dayOffset' } } },
                      selectedDayNumbersMongo
                    ]
                  }
                }
              }
            }
          ]
        }
      }
    }
  }
}
```

### Fix 13: Day-of-Week Filter for Ranges

For filtering blocks that contain any of the selected weekdays:
```javascript
{
  $match: {
    $expr: {
      // Check if ANY day in the range falls on selected weekdays
      $gt: [
        {
          $size: {
            $filter: {
              input: { $range: [0, { $dateDiff: { startDate: '$startDate', endDate: '$endDate', unit: 'day' } }] },
              as: 'offset',
              cond: {
                $in: [
                  { $dayOfWeek: { $dateAdd: { startDate: '$startDate', unit: 'day', amount: '$$offset' } } },
                  selectedDayNumbersMongo
                ]
              }
            }
          }
        },
        0
      ]
    }
  }
}
```

---

## UPDATED TESTING CHECKLIST

### Occupancy Reports (NEW)
- [ ] Property with single 10-day block (Dec 1-10) should show 10 occupied days, not 1
- [ ] Property with two blocks (Dec 1-5 and Dec 15-20) should show 11 occupied days
- [ ] Filter by "Weekends Only" should correctly count weekend days within ranges
- [ ] Export to Excel should match the UI values
- [ ] 100% occupancy property should actually show ~100%, not single-digit percentage

### Booking Flow
- [ ] Create a booking for 5-10 Dec - verify single range record created
- [ ] Cancel the booking - verify all blocked dates are released
- [ ] Create overlapping booking request - should be rejected

### Block Date Management
- [ ] Block dates 1-15 Dec manually
- [ ] Unblock dates 5-10 Dec - verify split into two ranges (1-4 and 11-15)
- [ ] Block dates 8-12 Dec on same property - verify overlap handling

### Search & Availability
- [ ] Search for properties on 5-10 Dec - blocked properties should be excluded
- [ ] Verify `nextAvailableDate` calculation is correct

### Channel Manager / iCal Sync
- [ ] Import iCal with blocked dates - verify no duplicates
- [ ] Disconnect calendar - verify all blocks are removed
- [ ] Availability sync to channel manager - verify correct dates sent

### Price Management
- [ ] Try to set price for booked dates - should be rejected
- [ ] Set price for available dates - should succeed

---

## TIMESTAMP CONSIDERATIONS

Ensure all date comparisons handle timezone properly:

1. **Normalize to midnight UTC** when comparing dates:
   ```javascript
   const date = new Date(inputDate);
   date.setUTCHours(0, 0, 0, 0);
   ```

2. **Use ISO string format** for MongoDB queries when needed:
   ```javascript
   startDate: { $gte: date.toISOString() }
   ```

3. **Be consistent** - if storing dates with checkIn/checkOut times, query with same time components

---

## 13. BOOKING MODIFICATION FLOWS

### File: `apps/booking/src/booking.service.ts`

| Lines | Method | Status | Notes |
|-------|--------|--------|-------|
| 637-1029 | `createCancellation()` | ⚠️ NEEDS REVIEW | Uses `getDateRange()` to expand to individual dates |
| 3846-3900 | `bookingRequestExpired()` | ❌ UPDATE NEEDED | Uses date array approach, should use ranges |
| 4570-4600 | `bookingRequestPaymentsExpired()` | ❌ UPDATE NEEDED | Same issue |
| 4004-4240 | `approveBookingRequest()` | ✅ UPDATED | Uses `updateBlockDateBlockType` correctly |
| 4241-4480 | `declinedBookingRequest()` | ❌ UPDATE NEEDED | Uses date array approach |
| 4494-4568 | `bookingRequestCancel()` | ❌ UPDATE NEEDED | Uses date array approach |
| 4846-4913 | `updateDirectOfflineBooking()` | ❌ CRITICAL | **Mixed approach - releases with array, blocks with range** |
| 4915-4933 | `deleteDirectOfflineBooking()` | ❌ UPDATE NEEDED | Uses date array approach |

#### Critical Issue - Mixed Date Handling in `updateDirectOfflineBooking()`:
```javascript
// Releases old dates with array (OLD way)
const dateList = getDateRange(existingBooking.checkInDate, existingBooking.checkOutDate);
this.propertyClient.send('deleteBookingBlockDate', { dates: dateList });

// Blocks new dates with range (NEW way)
this.propertyClient.send('blockBookingDate', {
  startDate: result?.checkInDate,
  endDate: result?.checkOutDate
});
```
**Race condition risk:** Gap between release and block could allow double-booking.

---

## 14. CONFLICT DETECTION & RACE CONDITIONS

### Transaction Support (UPDATED)
- `deleteBlockDates()` has retry mechanism with exponential backoff (3 retries max)
- Detects: WriteConflict, TransientTransactionError
- Uses MongoDB sessions for atomicity

### Overlap Detection Methods

| Method | File | Status | Notes |
|--------|------|--------|-------|
| `findOverlappingRecord()` | propertyBlockDate.repository.ts:547-583 | ✅ UPDATED | Proper 3-part OR condition |
| `findOverlappingRecord2()` | propertyBlockDate.repository.ts:511-545 | ✅ UPDATED | Proper range check |
| `deleteBookedBlockDate()` | propertyBlockDate.repository.ts:585-616 | ❌ NEEDS UPDATE | Only checks startDate |
| `deleteCancelledBlockDate()` | propertyBlockDate.repository.ts:618-656 | ❌ NEEDS UPDATE | Iterates per date |
| `blockDatesInProperty()` | property.repository.ts:4807-4860 | ❌ NEEDS UPDATE | Wrong overlap logic |
| `checkBlockDateForManagePrice()` | propertyBlockDate.service.ts:3848-3872 | ❌ NEEDS UPDATE | Single-day check only |

---

## 15. SCHEDULED JOBS / CRON TASKS

### Current Status: ALL CRON JOBS DISABLED

| File | Method | Status | Notes |
|------|--------|--------|-------|
| schedule.service.ts:115-159 | `getAllCronJobs()` | COMMENTED | @Cron(EVERY_5_SECONDS) disabled |
| schedule.service.ts:161-289 | `runDailyHostDueJob()` | COMMENTED | @Cron(EVERY_DAY_AT_MIDNIGHT) disabled |
| schedule.service.ts:328-371 | `runRecurringBillingJob()` | COMMENTED | @Cron(EVERY_DAY_AT_9AM) disabled |
| channelManagerNew:1356-1410 | `callApi()` | COMMENTED | @Cron(EVERY_5_SECONDS) disabled |

### Missing Functionality:
- ❌ No automatic cleanup of expired block records
- ❌ No auto-release of temporary blocks after expiration
- ❌ No TTL index on PropertyBlockDate collection

---

## 16. NOTIFICATIONS & REMINDERS

### Block Date Creation Triggers (UPDATED)
- `blockDateForChannelManager` - Creates blocks on booking confirmation
- `blockBookingDate` - Creates booking blocks
- `blockOtherOtaBookingDate` - Creates OTA blocks

### Missing Validation:
- Notifications sent without verifying current availability
- No pre-send occupancy confirmation
- No alerts when property becomes fully booked

---

## 17. API RESPONSE FORMATTING

### Key Finding: NO INDIVIDUAL DATE EXPANSION

All APIs return **merged date ranges**, not expanded individual dates:
- Frontend likely handles expansion for calendar display
- Format: `{ startDate: Date, endDate: Date, blockType, reason, ... }`

| Endpoint | Format | Status |
|----------|--------|--------|
| GET `/property-block-date/:propertySerialId` | Merged ranges | ✅ UPDATED |
| GET `/property/booking/:propertySerialId` | Merged ranges | ✅ UPDATED |
| GET `/property-search/v3` | Simplified ranges | ✅ UPDATED |
| RPC `getPropertyBlockDate` | Block list | ✅ UPDATED |

---

## 18. CLUSTER / PARENT-CHILD PROPERTY LOGIC

### Propagation Flow (UPDATED)
1. **Parent → Children**: When parent is blocked, all children get blocked
2. **Child → Parent**: When child is blocked, parent gets blocked
3. **Cluster-aware deletion**: Properly handles split logic for affected properties

### Key Methods

| Method | Status | Notes |
|--------|--------|-------|
| `handleClusterBlockDateCreation()` | ✅ UPDATED | Proper transaction support |
| `processClusterDeletions()` | ✅ UPDATED | 3-phase deletion process |
| `processParentBlocksExcludingChildRanges()` | ⚠️ NEEDS REVIEW | Line 3009 may have issues |
| `computeParentBlocksExcludingChildren()` | ⚠️ NEEDS REVIEW | Boundary condition check needed |

### Known Issue (Line 1662):
```javascript
// TODO: need to exclude blockDate creation when triggered property is the parent itself
```

---

## 19. PRICING CALCULATIONS

### Dynamic Pricing (UPDATED)
- Per-night pricing uses proper date range lookups
- `extraGuestFeePerNight` calculates occupancy-based surcharges
- Seasonal discounts based on booking length (5+, 28+, 88+ nights)

### Block Date Validation
- `checkBlockDateForManagePrice()` prevents pricing on blocked dates
- **BUT**: Uses old single-date check logic (needs update)

---

## 20. REPORTS & EXPORTS

| Report | Status | Issue |
|--------|--------|-------|
| Property Occupancy Export (Excel) | ❌ NEEDS UPDATE | Uses `$size` to count records |
| Property Occupancy List (JSON) | ❌ NEEDS UPDATE | Uses `$size` to count records |
| Sales Statement Excel | ✅ UPDATED | No blocked days counting |
| Booking Receipts (PDF) | ✅ UPDATED | Single booking, no counting |
| iCal Export | ⚠️ NEEDS REVIEW | Verify blocked date representation |

---

## 21. THIRD-PARTY INTEGRATIONS

### Channex Integration (ChannelManagerX)

| Component | Status | Issue |
|-----------|--------|-------|
| Webhook Reception | ⚠️ NEEDS REVIEW | Line 145: Subtracts 1 day from checkout |
| Availability Queue | ✅ UPDATED | Proper rate limiting |
| Cluster Sync | ✅ UPDATED | Handles affected properties |

### Other OTAs (via Channex)

| Component | Status | Issue |
|-----------|--------|-------|
| `createOtherOtaBookingFromCM()` | ✅ UPDATED | Uses startDate/endDate |
| `cancelOtherOtaBookingFromCM()` | ⚠️ NEEDS REVIEW | Expects explicit dates array |

### NextPax (Legacy - ChannelManagerNew)

| Component | Status | Issue |
|-----------|--------|-------|
| `createPropertyAvailabilityForBlockDate()` | ❌ NEEDS UPDATE | Silent error handling (returns true on error) |

### iCal Calendar Sync

| Component | Status | Issue |
|-----------|--------|-------|
| `addCanlenderSync()` | ❌ NEEDS UPDATE | **DUPLICATE CALL BUG** (lines 138-139) |
| End date handling | ❌ NEEDS UPDATE | Inconsistent subtraction logic |

### Razorpay Payment Webhook

| Component | Status | Issue |
|-----------|--------|-------|
| `payment.authorized` | ✅ UPDATED | Blocks dates correctly |
| `refund.*` events | ❌ NEEDS UPDATE | **Does NOT unblock dates on refund** |

---

## COMPLETE ISSUE SUMMARY

### CRITICAL (Fix Immediately)

| # | Location | Issue |
|---|----------|-------|
| 1 | `property.repository.ts:5498` | Occupancy uses `$size` - counts records not days |
| 2 | `property.repository.ts:5737` | Export uses same `$size` bug |
| 3 | `booking.service.ts:4858-4905` | Mixed date handling causes race condition |
| 4 | `propertyCalenderSync.service.ts:138-139` | Duplicate `createBlockDate` call |
| 5 | `webHook.service.ts (Razorpay):585-604` | Refunds don't unblock dates |

### HIGH (Fix Soon)

| # | Location | Issue |
|---|----------|-------|
| 6 | `propertyBlockDate.repository.ts:585-616` | `deleteBookedBlockDate` wrong overlap |
| 7 | `propertyBlockDate.repository.ts:618-656` | `deleteCancelledBlockDate` per-date iteration |
| 8 | `propertyBlockDate.service.ts:3848-3872` | `checkBlockDateForManagePrice` single-day check |
| 9 | `property.repository.ts:4807-4860` | `blockDatesInProperty` wrong query |
| 10 | `property.repository.ts:5460` | Day-of-week filter only checks startDate |

### MEDIUM (Plan for Update)

| # | Location | Issue |
|---|----------|-------|
| 11 | Various booking methods | Use `getDateRange()` instead of ranges |
| 12 | `channelManagerNew:1761` | NextPax silent error handling |
| 13 | `webHook.service.ts:145,234` | Inconsistent end-date subtraction |
| 14 | All cron jobs | Currently disabled, no auto-cleanup |

### LOW (Monitor/Review)

| # | Location | Issue |
|---|----------|-------|
| 15 | Cluster deletion logic | Complex edge cases |
| 16 | Notification system | No availability validation |
| 17 | iCal export | Verify blocked date representation |

---

## FINAL TESTING CHECKLIST

### Occupancy Reports
- [ ] 10-day block shows 10 occupied days (not 1)
- [ ] Multiple blocks sum correctly
- [ ] Weekday filter works with ranges
- [ ] Export matches UI

### Booking Flows
- [ ] Create booking - single range created
- [ ] Cancel booking - all dates released
- [ ] Modify booking dates - atomic update
- [ ] Booking request expiry - dates released

### Conflict Detection
- [ ] Overlapping booking rejected
- [ ] Concurrent requests handled
- [ ] Transaction retry works

### Third-party Sync
- [ ] Channex receives correct dates
- [ ] iCal import no duplicates
- [ ] Refunds unblock dates

### Cluster Operations
- [ ] Parent block propagates to children
- [ ] Child unblock respects other children
- [ ] Split logic preserves protected dates

---

*Report generated on: December 3, 2025*
*Last updated: Comprehensive analysis including all 10 areas*
*Analysis based on: homeyhuts-backend codebase*
*Total Issues Found: 17 (5 Critical, 5 High, 4 Medium, 3 Low)*
