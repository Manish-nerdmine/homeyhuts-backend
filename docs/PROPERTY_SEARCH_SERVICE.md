# Property Search Service — Technical Documentation

> **File:** `apps/property/src/propertySearch/propertySearch.service.ts`  
> **Module:** Property Microservice  
> **Lines:** ~7,187  
> **Last Updated:** March 2026

---

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture & Dependencies](#2-architecture--dependencies)
3. [API Endpoints (Controller Mapping)](#3-api-endpoints-controller-mapping)
4. [Methods](#4-methods)
   - [getLocationResults](#41-getlocationresults)
   - [propertySearch (V1)](#42-propertysearch-v1)
   - [propertySearchV2](#43-propertysearchv2)
   - [propertyListHomePage (V1)](#44-propertylisthomepage-v1)
   - [propertyBySerialId](#45-propertybyserialid)
   - [propertyListHomePageV4](#46-propertylisthomepagev4)
   - [propertyListHomePageV4Optimized](#47-propertylisthomepagev4optimized)
   - [propertyListHomePageV5Optimized](#48-propertylisthomepagev5optimized)
   - [propertyListHomePageV7Optimized](#49-propertylisthomepagev7optimized)
   - [propertyListHomePageV6Optimized](#410-propertylisthomepagev6optimized)
   - [propertyListHomePageV9Optimized](#411-propertylisthomepagev9optimized)
   - [transformPropertyResponse](#412-transformpropertyresponse)
5. [Data Flow & Pipeline Architecture](#5-data-flow--pipeline-architecture)
6. [Filtering System](#6-filtering-system)
7. [Pricing Engine](#7-pricing-engine)
8. [Block Date & Next Available Date Calculation](#8-block-date--next-available-date-calculation)
9. [Sorting & Ranking Algorithm](#9-sorting--ranking-algorithm)
10. [Performance Optimization History](#10-performance-optimization-history)
11. [MongoDB Indexes Used](#11-mongodb-indexes-used)
12. [Response Schema](#12-response-schema)
13. [DTOs](#13-dtos)

---

## 1. Overview

`PropertySearchService` is the core service responsible for **property discovery, search, filtering, and homepage listing** in the HomeyHuts platform. It powers:

- **Map-based geo search** — properties within map bounds or nearest to a center point
- **Homepage property listings** — featured properties, category-based lists, direct booking hosts
- **Single property lookup** — fast property detail by serial ID
- **Pricing calculation** — real-time price computation with discounts, taxes, and managing prices
- **Availability** — next available date calculation by analyzing block dates

The service has evolved through **9 optimization versions** (V1 → V9) to achieve sub-50ms homepage response times.

---

## 2. Architecture & Dependencies

```
PropertySearchService
├── PropertyAddressRepository    → Geo-indexed address collection (for search)
├── PropertyRepository           → Main property collection (for homepage)
├── AdminFeesAndTaxService       → GST rates & tax threshold
└── PropertyService              → B2B pricing, property utilities
```

### Collections Accessed (via MongoDB Aggregation)

| Collection | Purpose |
|---|---|
| `propertyaddressdocuments` | Geo-indexed addresses, main entry for map-search |
| `propertydocuments` | Core property data (title, prices, settings, files, block dates) |
| `propertysettingsdocuments` | Property settings (bedRoom, bathRoom, discounts, etc.) |
| `propertymastersettingsdocuments` | Master settings definitions (codes) |
| `propertyblockdatedocuments` | Blocked date ranges per property |
| `propertyamenitiesdocuments` | Amenity lookups |
| `propertyuniquedocuments` | Unique feature lookups |
| `propertytypedocuments` | Property type lookups |
| `propertyfilesdocuments` | Property images/videos |
| `propertyviewcountdocuments` | View count analytics |
| `propertylikedocuments` | User likes (for personalization) |
| `propertyratingsdocuments` | Ratings & reviews |

---

## 3. API Endpoints (Controller Mapping)

| Endpoint | Method | Auth | Service Method | Description |
|---|---|---|---|---|
| `GET /property-search` | GET | FlexibleAuth | `propertySearch()` | Map-based geo search (V1) |
| `GET /property-search/v2-old` | GET | FlexibleAuth | `propertySearchV2()` | Optimized response (lightweight `newResponse`) |
| `POST /property-search/v2-old` | POST | FlexibleAuth | `propertySearchV2()` | Same as above (POST variant) |
| `GET /property-search/chat-bot` | GET | None | `propertySearch()` | Chatbot-friendly search with formatted response |
| `GET /property-search/home-page-list` | GET | None | `propertyListHomePage()` | Legacy homepage listing (V1) |
| `GET /property-search/home-page-list-v2` | GET | FlexibleAuth | `propertyListHomePageV6Optimized()` | **Current production** homepage endpoint |
| `GET /property-search/home-page-list-v4` | GET | FlexibleAuth | `propertyListHomePageV4Optimized()` | V4 optimized homepage |
| `GET /property-search/home-page-list-v9` | GET | FlexibleAuth | `propertyListHomePageV9Optimized()` | **Latest** ultra-optimized homepage (pure JS processing) |

> **Note:** `FlexibleAuthGuard` allows both authenticated and unauthenticated requests. When authenticated, user-specific data (likes, B2B pricing) is included.

---

## 4. Methods

### 4.1 `getLocationResults`

```typescript
async getLocationResults({ searchType, bounds, isExtendSearch }): Promise<LocationResult[]>
```

**Purpose:** Find property addresses within map bounds or near a center point.

**Parameters:**
| Param | Type | Description |
|---|---|---|
| `searchType` | `string` | `"autocomplete"` or `"map"` |
| `bounds` | `{ neLat, neLng, swLat, swLng }` | Map viewport bounds |
| `isExtendSearch` | `boolean` | If `true`, finds nearest single property regardless of distance |

**Logic:**

| Scenario | Strategy | Description |
|---|---|---|
| `isExtendSearch = true` | `$geoNear` (unlimited) | Finds the single nearest activated property to center |
| `searchType = "autocomplete"` | `$geoNear` (expanding radius) | Tries batches from 10km→200km until properties found |
| Default (map) | `$geoWithin` + `$box` | Finds all properties within the exact map viewport bounds |

**Expanding Radius Batches:** `[10km, 25km, 30km, 35km, 40km, 45km, 50km, 100km, 150km, 200km]`

---

### 4.2 `propertySearch` (V1)

```typescript
async propertySearch(propertySearchDto: PropertySearchDto, user?: UserDocument)
```

**Purpose:** Full-featured map-based property search with all filters, pricing, and pagination.

**Pipeline Flow:**

```
PropertyAddressRepository.aggregate([
  1. $match      → Filter by location results (IDs from getLocationResults)
  2. $set        → Merge address data, compute distance from center
  3. $lookup     → Join propertydocuments (activated + has price)
  4. $unwind     → Flatten property details
  5. $lookup     → Join propertysettingsdocuments (bed, bath, discounts, etc.)
  6. $addFields  → Extract individual settings into top-level fields
  7. $set        → Compute instantDiscount value, serviceSortOrder
  8. $match      → Apply user filters (guest, type, beds, bathrooms, discounts)
  9. $lookup*    → Special gateway filter (destination wedding, romantic, parties)
  10. $match*    → Type of place, amenities, house rules
  11. $lookup    → Block dates
  12. addPricePipeline() → Calculate prices (external utility)
  13. $match*    → Last minute deal, hot price, price range filters
  14. $lookup    → View counts
  15. $sort      → Multi-criteria ranking
  16. $facet     → Pagination + metadata + full record enrichment
])
```

**Returns:**
```typescript
{
  mapMetaData: { mapCenter, mapBounds, searchType },
  data: PropertyRecord[],
  pageSize: number,
  totalCount: number,
  totalPages: number
}
```

---

### 4.3 `propertySearchV2`

```typescript
async propertySearchV2(propertySearchDto: PropertySearchDto, user?: UserDocument)
```

**Purpose:** Lightweight wrapper over `propertySearch()` that returns only the `newResponse` sub-object per property (smaller payload for mobile/frontend V2).

---

### 4.4 `propertyListHomePage` (V1)

```typescript
async propertyListHomePage(propertyHomePageListDto: PropertyHomePageListDto)
```

**Purpose:** Legacy homepage listing. Queries `PropertyAddressRepository` with lookups for settings, files, amenities, pricing, and sorting.

**Supports:**
- `propertyUnique = "featured"` → Featured properties (by `featured.value.show`)
- `propertyUnique = <ObjectId>` → Category/type/experience filter
- `hotPrice = "instantDiscount"` → Hot price filter
- Pagination via `page` and `pageSize`

**Sort Order:**
- Featured: `featuredValue.value.sortOrder ASC`
- Default: `createdAt DESC, serviceSortOrder ASC`

---

### 4.5 `propertyBySerialId`

```typescript
async propertyBySerialId(propertySerialId: number, user?: UserDocument)
```

**Purpose:** Fast single-property lookup by `propertySerialId`, shaped like homepage V3 response.

**Key Features:**
- Operates directly on `PropertyRepository` (no address join needed)
- Computes `settingsMap` by converting settings array to object inline
- Calculates `nextAvailableDate` by scanning up to 365 days for first non-blocked date
- Filters `managingPrices` to find the price applicable on `nextAvailableDate`
- Computes full pricing breakdown (base price, discount, tax, total)
- Optionally looks up user likes
- Returns `transformPropertyResponse()` formatted output

---

### 4.6 `propertyListHomePageV4`

```typescript
async propertyListHomePageV4(propertyHomePageListDto, user?)
```

**Purpose:** First major optimization. Moves from `PropertyAddressRepository` → `PropertyRepository` directly. Computes `settingsMap`, `nextAvailableDate`, prices, and taxes entirely in aggregation.

**Key Improvement over V1:** All settings extraction happens via `$arrayToObject` + `$map` + `$filter` instead of separate `$lookup` to settings collection.

---

### 4.7 `propertyListHomePageV4Optimized`

```typescript
async propertyListHomePageV4Optimized(propertyHomePageListDto, user?)
```

**Purpose:** V4 with **pagination-first optimization**. Moves `$skip`/`$limit` inside `$facet` so expensive computations (settingsMap, blockDates, nextAvailableDate, pricing) only run on the paginated subset (~20 docs) instead of all matched docs (~2,000).

**Performance:** `25ms` (2000 docs) → `0.25ms` (20 docs) for expensive stages.

---

### 4.8 `propertyListHomePageV5Optimized`

```typescript
async propertyListHomePageV5Optimized(propertyHomePageListDto, user?)
```

**Purpose:** Uses **pre-computed fields** (`isFeatured`, `featuredSortOrder`) stored directly on the property document instead of extracting from the `settings` array at query time.

**Key Improvements:**
- Eliminates `$elemMatch` on settings array in `$match` stage
- Direct index lookup on `isFeatured` field
- Direct sort on `featuredSortOrder` field
- **95%+ faster** for featured property queries

**Index Used:** `{ propertyStatus: 1, isFeatured: 1, featuredSortOrder: 1 }`

**Performance:** V4 10-180ms → V5 3-5ms

---

### 4.9 `propertyListHomePageV7Optimized`

```typescript
async propertyListHomePageV7Optimized(propertyHomePageListDto, user?)
```

**Purpose:** Further optimization with `find()` + `hint()` for featured queries to guarantee `idx_homepage_featured_v6` index usage, then aggregates on the paginated subset of IDs.

**Architecture:**
```
1. model.countDocuments(match).hint('idx_homepage_featured_v6')  ← parallel
2. model.find(match).sort().hint().skip().limit()                ← parallel
3. PropertyRepository.aggregate([{ $match: { _id: { $in: ids } } }, ...expensive stages])
```

**Pricing Pipeline (7 sequential stages):**
1. `_safeBasePrice` — Extract price from managingPrice or defaultPrice (handles Decimal128, string, int, double)
2. `_discountAmount` — From managingPrice.discount (absolute) or instantDiscount (percentage)
3. `_priceAfterDiscount` — Base price - discount (floor 0)
4. `_taxPercent` & `_taxAmount` — GST based on `feesAndTax.amount` threshold
5. `_totalPrice` — priceAfterDiscount + taxAmount
6. `_strikeThroughPrice` — basePrice + taxAmount
7. `priceDetails` — Final formatted response object

---

### 4.10 `propertyListHomePageV6Optimized`

```typescript
async propertyListHomePageV6Optimized(propertyHomePageListDto, user?)
```

**Purpose:** **Current production endpoint** (`home-page-list-v2`). Same architecture as V7 (find + hint + aggregate) with the full pricing pipeline and instant discount date validation.

**Instant Discount Date Validation:**
The pipeline checks if `instantDiscount` is an object with `{value, startDate, endDate}` and only applies the discount if `startDate <= today <= endDate`. Handles both string and date formats with `$dateFromString` and fallback error handling.

---

### 4.11 `propertyListHomePageV9Optimized`

```typescript
async propertyListHomePageV9Optimized(propertyHomePageListDto, user?)
```

**Purpose:** **Latest and fastest version**. Moves ALL computation from MongoDB aggregation to **pure JavaScript** for maximum performance.

**Architecture:**
```
1. Parallel: feesAndTax + countDocuments + find(IDs)     ← 3 parallel queries
2. model.find({ _id: { $in: ids } }, projection).lean()  ← fetch full docs
3. JavaScript for-loop:                                    ← in-memory processing
   a. Next available date calculation (block date scan)
   b. Active managing price selection
   c. Settings extraction (instantDiscount, bed, etc.)
   d. Base price → discount → tax → total calculation
   e. Property files filtering
   f. User liked status
   g. Response object construction
```

**Key Differences from V6/V7:**
| Aspect | V6/V7 | V9 |
|---|---|---|
| Pricing | MongoDB `$addFields` stages | JavaScript arithmetic |
| Block dates | `$reduce` + `$range[0..365]` | `for` loop with sorted blocks |
| Settings | `$arrayToObject` + `$map` | Simple `for` loop |
| Type handling | `$switch` on `$type` for Decimal128 | `Number()` coercion |
| Data transfer | Aggregation pipeline (server) | Lean documents to Node.js |

**Performance:** Fastest overall — avoids MongoDB aggregation overhead entirely after pagination.

---

### 4.12 `transformPropertyResponse`

```typescript
transformPropertyResponse(properties: any[]): TransformedProperty[]
```

**Purpose:** Transforms raw aggregation results into a consistent API response shape. Used by V4, V5, V6, V7.

**Output Shape:**
```typescript
{
  _id, propertySerialId, createdAt, title, sortOrder, description,
  priceDetails: { fromDate, toDate, breakdown, perNightPriceIncAll, 
                  perNightStrikeThroughPriceIncAll, pricePerNight, 
                  strikeThroughPrice, totalStrikeThroughPrice, totalPrice },
  hotPrice, userLiked, shareCount, likeCount, viewCount,
  bed, bedRoom, bathRoom, guestAllowed,
  planType, propertyFiles, propertyAddress, managedServiceType,
  sortOrder, serviceSortOrder
}
```

---

## 5. Data Flow & Pipeline Architecture

### Map Search Flow (V1/V2)
```
User Request → PropertySearchDto validation
      ↓
getLocationResults() → Geo query on PropertyAddress collection
      ↓
propertySearch() → 16-stage aggregation pipeline on PropertyAddress
      ├── Filters: guest, propertyType, beds, bathrooms, discounts
      ├── Special: amenities, houseRules, typeOfPlace, specialGateway
      ├── Pricing: addPricePipeline() utility
      ├── Sorting: distance, date, hotPrice, service, discount, views
      └── Pagination: $facet with $skip/$limit
      ↓
Response: { mapMetaData, data, pageSize, totalCount, totalPages }
```

### Homepage Flow (V6/V9)
```
User Request → PropertyHomePageListDto validation
      ↓
AdminFeesAndTaxService → Get GST rates
      ↓
Parallel:
  ├── countDocuments(match)  → total count
  └── find(match, {_id}).sort().skip().limit()  → paginated IDs
      ↓
find({ _id: { $in: ids } }).lean()  → full documents
      ↓
JavaScript Processing (per document):
  ├── Block date analysis → nextAvailableDate
  ├── Managing price lookup → active price for date
  ├── Settings extraction → bed, bath, discount, etc.
  ├── Pricing engine → base, discount, tax, total
  └── Response construction
      ↓
Response: { data, total, page, pageSize, totalPage }
```

---

## 6. Filtering System

### Search Filters (PropertySearchDto)

| Filter | Query Param | Match Logic |
|---|---|---|
| **Guests** | `adults` + `children` | `guestAllowed.value >= total guests` |
| **Property Type** | `propertyType` (CSV ObjectIds) | `propertyTypeId $in [...]` |
| **Unique Features** | `propertyUnique` (CSV ObjectIds) | `propertyUniqueId $in [...]` |
| **Beds** | `beds` | `bed.value >= beds` |
| **Bathrooms** | `bathRooms` | `bathRoom.value >= bathRooms` |
| **Bedrooms** | `bedRooms` | `bedRoom.value >= bedRooms` |
| **Discounts** | `discounts` | `weeklyDiscount\|monthlyDiscount\|moreThanMonthDiscount > 0` or `lastMinuteDeal = true` |
| **Hot Price** | `hotPrice=instantDiscount` | `hotPrice = true` |
| **Price Range** | `priceMin`, `priceMax` | `totalPrice >= min AND totalPrice <= max` |
| **Special Gateway** | `specialGateway` (CSV) | `destinationWedding\|romanticGetaway\|celebrations` |
| **Type of Place** | `typeOfPlace` (CSV ObjectIds) | `propertyAccommodationTypeId` match |
| **Amenities** | `amenities` (CSV ObjectIds) | `propertyAmenitiesId` contains |
| **House Rules** | `houseRules` (CSV) | `houseRules.value` contains |
| **Serial ID** | `propertySerialId` (CSV numbers) | `propertySerialId $in [...]` |

### Homepage Filters (PropertyHomePageListDto)

| Filter | Query Param | Match Logic |
|---|---|---|
| **Featured** | `propertyUnique=featured` | `isFeatured = true` |
| **Category** | `propertyUnique=<ObjectId>` | Matches `propertyUniqueId\|propertyTypeId\|propertyExperienceId\|propertyCategoryTypeId` |
| **Direct Booking** | `directBookingHost=directBookingHost` | `planType = "SUBSCRIPTION"` |
| **Hot Price** | `hotPrice=instantDiscount` | `hotPrice = true` (instantDiscount > 0) |

---

## 7. Pricing Engine

### Price Calculation Flow

```
1. Determine Base Price
   └── managingPrices[date match].price  OR  defaultPrice

2. Calculate Discount
   ├── If managingPrice has .discount → use absolute amount
   └── Else if instantDiscount setting → (basePrice × instantDiscount%) 
       └── Only if today is within instantDiscount.startDate → endDate

3. Price After Discount
   └── max(basePrice - discountAmount, 0)

4. Calculate Tax (GST)
   ├── If priceAfterDiscount ≤ feesAndTax.amount → lesserGst% (e.g., 12%)
   └── If priceAfterDiscount > feesAndTax.amount → greaterGst% (e.g., 18%)
   └── taxAmount = priceAfterDiscount × (gstPercent / 100)

5. Final Prices
   ├── totalPrice = priceAfterDiscount + taxAmount
   ├── strikeThroughPrice = basePrice + taxAmount  (original price)
   ├── pricePerNight = priceAfterDiscount
   ├── perNightPriceIncAll = totalPrice
   └── perNightStrikeThroughPriceIncAll = strikeThroughPrice
```

### Managing Prices Selection

`managingPrices` are date-range-based price overrides. The engine:
1. Filters for `status: true` and `deleted: false`
2. Finds the entry where `startDate <= nextAvailableDate <= endDate`
3. If found, uses `managingPrice.price` as base price
4. If not found, falls back to `defaultPrice`

### Type Safety (Decimal128 Handling)

MongoDB can store prices as `Decimal128`, `string`, `int`, `double`, or `long`. The V7+ pipeline uses `$switch` on `$type` to safely convert to `double`:

```
decimal  → $toDouble
double   → pass through
int/long → $toDouble
string   → $convert with onError: 0
```

V9 simplifies this to JavaScript `Number()`.

---

## 8. Block Date & Next Available Date Calculation

### Block Date Normalization

Raw block dates may have inconsistent types. The pipeline normalizes them:

1. **Filter:** `status: true`, `deleted: false/null`, `endDate > today`
2. **Normalize startDate:** `$dateTrunc(startDate, 'day')` — strips time component
3. **Normalize endDate:**
   - If `endDate > startDate` → use endDate (truncated)
   - If `endDate ≤ startDate` → `startDate + 1 day` (minimum 1-day block)
   - If missing → `null` (excluded)

### Next Available Date Algorithm

Scans up to **365 days** from today to find the first non-blocked date:

```
Aggregation ($reduce approach — V4/V5/V6/V7):
  $reduce: {
    input: $range[0..365],
    initialValue: null,
    in: if (value != null) return value    // already found
        else: currentDate = today + N days
              if NOT blocked → return currentDate
              else → continue
  }

JavaScript approach (V9):
  Sort blocks by startDate
  Walk through blocks linearly:
    if nextAvailableDate < block.start → found gap
    if nextAvailableDate within block → jump to block.end + 1 day
```

V9's approach is **O(n)** where n = number of blocks, vs the aggregation's **O(365 × blocks)** worst case.

---

## 9. Sorting & Ranking Algorithm

### Search Results Sort (V1/V2)

Multi-criteria sort applied in this priority order:

| Priority | Field | Direction | Description |
|---|---|---|---|
| 1 | `totalPrice` | ASC or DESC | Only if `sortBy=lowToHigh` or `highToLow` |
| 2 | `distance` | ASC | Closest first |
| 3 | `createdAt` | DESC | Newest first |
| 4 | `hotPrice` | DESC | Hot deals first |
| 5 | `serviceSortOrder` | ASC | semi-managed (1) → fully-managed (2) → other (3) |
| 6 | `discountPercent` | DESC | Highest discount first |
| 7 | `uniqueFeatureCount` | DESC | More unique features first |
| 8 | `propertyViewCount` | DESC | Most viewed first |

### Homepage Sort

| Filter | Sort |
|---|---|
| **Featured** | `featuredSortOrder ASC` → `planType ASC` → `_id ASC` |
| **Default** | `createdAt DESC` → `_id ASC` |

### Service Sort Order

```
planType = "HH_MANAGED"    → 1 (highest priority)
planType = "SUBSCRIPTION"  → 2
Other                      → 3
```

---

## 10. Performance Optimization History

| Version | Method | Strategy | Perf (featured) |
|---|---|---|---|
| **V1** | `propertyListHomePage` | Address-based lookup, settings join, separate collections | ~500ms |
| **V4** | `propertyListHomePageV4` | Direct property aggregation, inline settingsMap | ~180ms |
| **V4-Opt** | `propertyListHomePageV4Optimized` | Pagination before expensive stages ($facet) | ~50ms |
| **V5** | `propertyListHomePageV5Optimized` | Pre-computed `isFeatured`/`featuredSortOrder` fields | ~5ms match |
| **V6** | `propertyListHomePageV6Optimized` | find()+hint() → aggregate on IDs, full instant discount date validation | ~15ms |
| **V7** | `propertyListHomePageV7Optimized` | Same as V6 with 7-stage pricing pipeline, Decimal128 handling | ~15ms |
| **V9** | `propertyListHomePageV9Optimized` | Pure JavaScript processing, parallel queries, no aggregation | **~5-10ms** |

### Key Optimization Techniques Used

1. **Pagination-first pattern** — `$skip/$limit` before expensive computations
2. **Pre-computed fields** — `isFeatured`, `featuredSortOrder` stored on document
3. **Index hints** — `hint('idx_homepage_featured_v6')` for guaranteed index usage
4. **Parallel queries** — `Promise.all([countDocuments, find(IDs), feesAndTax])`
5. **find() + aggregate()** — Paginate with fast find, then aggregate on subset
6. **JavaScript processing** — V9 moves all computation to Node.js, avoiding aggregation overhead
7. **Lean queries** — `.lean()` to skip Mongoose document instantiation

---

## 11. MongoDB Indexes Used

| Index Name | Fields | Used By |
|---|---|---|
| `idx_homepage_featured_v6` | `{ propertyStatus, status, deleted, isFeatured, featuredSortOrder, planType, _id }` | V5, V6, V7, V9 (featured queries) |
| `2dsphere` (on `geoLocation`) | `propertyaddressdocuments.geoLocation` | `getLocationResults()` |
| Primary `_id` index | `{ _id }` | All versions (ID-based aggregation) |

---

## 12. Response Schema

### Search Response

```typescript
{
  mapMetaData: {
    mapCenter: { lat: number, lng: number },
    mapBounds: { bounds: { neLat, neLng, swLat, swLng } } | null,
    searchType: "autocomplete" | "map"
  },
  data: PropertyRecord[],
  pageSize: number,
  totalCount: number,
  totalPages: number
}
```

### Homepage Response

```typescript
{
  data: TransformedProperty[],
  total: number,
  page: number,
  pageSize: number,
  totalPage: number
}
```

### Property Record (per item)

```typescript
{
  _id: string,
  propertySerialId: number | null,
  createdAt: string (ISO),
  title: string,
  description: string,
  sortOrder: number | null,
  priceDetails: {
    fromDate: string (ISO),         // next available date
    toDate: string (ISO),           // fromDate + 1 day
    breakdown: [
      { label: "₹5000 x 1 night", value: "₹5000", subText: { value: "Discount -₹500", color: "success" }, color: "success" },
      { label: "Taxes", value: "₹810", color: "success" }
    ],
    perNightPriceIncAll: string,                // total after discount + tax
    perNightStrikeThroughPriceIncAll: string,    // original + tax
    pricePerNight: string,                       // after discount (no tax)
    strikeThroughPrice: string,                  // original (no tax)
    totalStrikeThroughPrice: string,             // original + tax
    totalPrice: string                           // final total
  },
  hotPrice: boolean,
  userLiked: boolean,
  shareCount: number,
  likeCount: number,
  viewCount: number,
  bed: number | null,
  bedRoom: number | null,
  bathRoom: number | null,
  guestAllowed: number | null,
  planType: "HH_MANAGED" | "SUBSCRIPTION" | null,
  propertyFiles: Array<{ name, type, fileUrl, fileOrder }>,
  propertyAddress: { latitude, longitude, country, state, city } | null,
  managedServiceType: string | null,
  serviceSortOrder: 1 | 2 | 3,
  ratingSummary: object | null
}
```

---

## 13. DTOs

### PropertySearchDto

```typescript
{
  page: number,               // Required — page number
  pageSize: number,            // Required — results per page
  neLat: number,               // Required — NE corner latitude
  neLng: number,               // Required — NE corner longitude
  swLat: number,               // Required — SW corner latitude
  swLng: number,               // Required — SW corner longitude
  extendSearch?: string,       // "true" to find nearest property globally
  searchType?: string,         // "autocomplete" | "map"
  checkIn?: Date,              // Check-in date
  checkOut?: Date,             // Check-out date
  adults?: number,             // Adult count
  children?: number,           // Children count
  beds?: number,               // Minimum beds
  bedRooms?: number,           // Minimum bedrooms
  bathRooms?: number,          // Minimum bathrooms
  propertyType?: string,       // CSV of ObjectIds
  propertyUnique?: string,     // CSV of ObjectIds
  discounts?: string,          // "weeklyDiscount" | "monthlyDiscount" | "moreThanMonthDiscount" | "lastMinuteDeal"
  hotPrice?: string,           // "instantDiscount"
  specialGateway?: string,     // CSV: "destinationWedding,romanticGetaway,celebrations"
  typeOfPlace?: string,        // CSV of ObjectIds
  amenities?: string,          // CSV of ObjectIds
  houseRules?: string,         // CSV of rule codes
  priceMin?: number,           // Min total price
  priceMax?: number,           // Max total price
  sortBy?: string,             // "lowToHigh" | "highToLow"
  propertySerialId?: string,   // CSV of serial IDs
}
```

### PropertyHomePageListDto

```typescript
{
  page: number,                  // Required — page number
  pageSize: number,              // Required — results per page
  propertyUnique?: string,       // "featured" | ObjectId (category/type/experience filter)
  directBookingHost?: string,    // "directBookingHost" to filter SUBSCRIPTION planType
  hotPrice?: string,             // "instantDiscount" to filter hot deals
}
```
