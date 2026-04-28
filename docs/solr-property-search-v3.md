# Solr Property Search V3 — Changes & Setup Guide

## Overview

The `/property-search/v3` endpoint now routes through `SolrPropertySearchService` instead of MongoDB. This document covers all changes made, the Solr setup required, and what to do when deploying to a new server.

---

## Files Changed

| File | What Changed |
|------|-------------|
| `apps/property/src/propertySearchV3/dto/propertySearch.dto.ts` | Added `searchTitle` field |
| `apps/property/src/propertySearchV3/solr-search.service.ts` | Title search, specialGateway filter, houseRules fix, keep-alive, geodist |
| `scripts/import-to-solr.js` | Added propertyTypeCode, propertyUniqueCode, houseRules, discount fields, hotPrice |

---

## 1. DTO Changes

**File:** `apps/property/src/propertySearchV3/dto/propertySearch.dto.ts`

Added `searchTitle` for keyword/title search:

```ts
@IsString()
@IsOptional()
@Type(() => String)
searchTitle?: string;
```

---

## 2. Solr Service Changes

**File:** `apps/property/src/propertySearchV3/solr-search.service.ts`

### 2a. HTTP Keep-Alive (Performance)

Replaced plain `axios` with a persistent connection pool to avoid TCP handshake on every request (~200–500ms saving):

```ts
import * as http from 'http';

const solrAgent = new http.Agent({ keepAlive: true, maxSockets: 10 });
const solrAxios = axios.create({ httpAgent: solrAgent, timeout: 10000 });
```

All `axios.get(...)` calls replaced with `solrAxios.get(...)`.

### 2b. Title Search (`searchTitle`)

In `buildSolrQuery()`, the `q` param now supports keyword search:

```ts
let q = '*:*';
if (dto.searchTitle?.trim()) {
    const term = dto.searchTitle.trim().replace(/[^\w\s]/g, '');
    q = `title:*${term}*`;
}
```

### 2c. `specialGateway` Filter (was missing)

Added in `buildSolrQuery()` after existing filters:

```ts
if (dto.specialGateway) {
    const orClauses: string[] = [];
    if (dto.specialGateway.includes('destinationWedding'))
        orClauses.push('propertyTypeCode:destinationWedding');
    if (dto.specialGateway.includes('romanticGetaway'))
        orClauses.push('propertyUniqueCode:romanticGetaway');
    if (dto.specialGateway.includes('celebrations'))
        orClauses.push('houseRules:partiesEventsAllowed');
    if (orClauses.length > 0)
        fq.push(`(${orClauses.join(' OR ')})`);
}
```

### 2d. `houseRules` Field Name Bug Fix

The filter was using `houseRulesId:(...)` — wrong field name. Fixed to `houseRules:(...)`.

### 2e. Removed Dead Code

`blockDates` was being fetched from Solr and parsed to compute `availability`, but `availability` was never returned in the response. Removed — Solr already handles date filtering via `fq=-blockDateRange:[checkIn TO checkOut]`.

### 2f. Geodist (Distance Sorting)

`geodist()` is used in both `fl` (to compute `distance` per property) and `sort` (nearest-first ordering). **Requires `geo_location` to be a proper `location` field type in Solr** — see schema setup below.

---

## 3. Import Script Changes

**File:** `scripts/import-to-solr.js`

### Fields Added to Solr Index

| Field | Source | Used For |
|-------|--------|---------|
| `propertyTypeCode` | `propertytypedocuments.code` lookup | `specialGateway=destinationWedding` filter |
| `propertyUniqueCode` | `propertyuniquedocuments.code` lookup | `specialGateway=romanticGetaway` filter |
| `houseRules` | `settings[code=houseRules].value` (multi-value array) | `houseRules` filter + `specialGateway=celebrations` |
| `hasInstantDiscount` | `settings[code=instantDiscount]` — true if today in range | Discount filter |
| `hasWeeklyDiscount` | `settings[code=weeklyDiscount].value > 0` | Discount filter |
| `hasMonthlyDiscount` | `settings[code=monthlyDiscount].value > 0` | Discount filter |
| `hasMoreThanMonthDiscount` | `settings[code=threeOrMoreDiscount].value > 0` | Discount filter |
| `hotPrice` | `max(instantPct, weeklyPct, monthlyPct) >= 10` | Hot price filter |
| `blockDateRange` | `blockDates[]` as `[startDate TO endDate]` per entry | Availability date filtering via Solr `fq` |

### How to Run

```bash
cd homeyhuts-backend
node scripts/import-to-solr.js
```

> **Run this every time** you change the `SOLR_URL` in the script or move to a new server. It clears existing data and re-indexes all `activated` properties from MongoDB.

---

## 4. Solr Schema Setup (New Server)

When deploying to a **new Solr server**, the `dev_properties` core must be created and the schema configured **before** running the import script.

### Step 1 — Create the Core

SSH into the Solr server and run:

```bash
sudo -u solr /opt/solr/bin/solr create -c dev_properties
```

### Step 2 — Add `date_range` Field Type

```bash
curl -X POST http://<SOLR_IP>:8983/solr/dev_properties/schema \
  -H 'Content-Type: application/json' \
  -d '{"add-field-type": {"name":"date_range","class":"solr.DateRangeField","stored":true,"indexed":true}}'
```

### Step 3 — Add `blockDateRange` Field

```bash
curl -X POST http://<SOLR_IP>:8983/solr/dev_properties/schema \
  -H 'Content-Type: application/json' \
  -d '{"add-field": {"name":"blockDateRange","type":"date_range","stored":true,"indexed":true,"multiValued":true}}'
```

### Step 4 — Add `geo_location` as Spatial Field

> **Critical:** `geo_location` must be `location` type (not `text_general`). If the data-driven schema auto-created it as `text_general`, `geodist()` will throw a 400 error.

```bash
curl -X POST http://<SOLR_IP>:8983/solr/dev_properties/schema \
  -H 'Content-Type: application/json' \
  -d '{"add-field": {"name":"geo_location","type":"location","stored":true,"indexed":true}}'
```

If the field was already auto-created as `text_general`, fix it:

```bash
# Remove any copy field referencing geo_location first
curl -X POST http://<SOLR_IP>:8983/solr/dev_properties/schema \
  -H 'Content-Type: application/json' \
  -d '{"delete-copy-field": {"source":"geo_location","dest":"geo_location_str"}}'

# Delete the wrong field
curl -X POST http://<SOLR_IP>:8983/solr/dev_properties/schema \
  -H 'Content-Type: application/json' \
  -d '{"delete-field": {"name":"geo_location"}}'

# Unload core + delete index to clear stale Lucene segments
curl "http://<SOLR_IP>:8983/solr/admin/cores?action=UNLOAD&core=dev_properties&deleteIndex=true&deleteDataDir=true"

# Recreate core (keeps config)
curl "http://<SOLR_IP>:8983/solr/admin/cores?action=CREATE&name=dev_properties"

# Re-add field as location type
curl -X POST http://<SOLR_IP>:8983/solr/dev_properties/schema \
  -H 'Content-Type: application/json' \
  -d '{"add-field": {"name":"geo_location","type":"location","stored":true,"indexed":true}}'
```

### Step 5 — Run Import Script

```bash
node scripts/import-to-solr.js
```

---

## 5. Filter Audit — Solr vs MongoDB

| Filter | MongoDB | Solr | Notes |
|--------|---------|------|-------|
| Status/activation | ✅ | ✅ | |
| Geo bounding box | ✅ | ✅ | Uses `{!bbox}` with `geo_location` |
| Guest count | ✅ | ✅ | `guestAllowed` field |
| Beds / bedRooms / bathRooms | ✅ | ✅ | |
| Property type | ✅ | ✅ | `propertyTypeId` |
| Accommodation type | ✅ | ✅ | `propertyAccommodationTypeId` |
| Amenities | ✅ | ✅ | `propertyAmenitiesId` multi-value |
| House rules | ✅ | ✅ | `houseRules` multi-value array |
| Pets | ✅ | ✅ | `houseRules:petsAllowed` |
| Price range | ✅ | ✅ | `defaultPrice` range query |
| Discounts | ✅ | ✅ | `hasInstantDiscount`, `hasWeeklyDiscount`, etc. |
| Hot price | ✅ | ✅ | `hotPrice:true` |
| Featured / propertyUnique | ✅ | ✅ | `isFeatured`, `propertyUniqueCode` |
| Direct booking host | ✅ | ✅ | `planType:SUBSCRIPTION` |
| Availability (dates) | ✅ | ✅ | `fq=-blockDateRange:[checkIn TO checkOut]` |
| Property serial ID | ✅ | ✅ | |
| specialGateway | ✅ | ✅ | Added — was missing |
| Title search | ❌ | ✅ | New feature via `searchTitle` param |

---

## 6. Current Solr Server

```
URL: http://3.111.147.237:8983/solr/dev_properties
```

Update `SOLR_URL` in `solr-search.service.ts` and `scripts/import-to-solr.js` when changing servers.

---

## 7. Performance Notes

| Optimization | Impact |
|-------------|--------|
| HTTP keep-alive (`solrAxios`) | ~200–500ms saved per request (no TCP handshake) |
| Removed `blockDates` from response + dead `checkAvailability` call | ~50ms CPU saved |
| `geo_location` as `location` type | Enables real geodist sorting (nearest first) |

**Observed response times after optimization:**
- First request after server restart: ~1.5–3s (one-time TCP setup)
- Subsequent requests: **~300–800ms** (keep-alive reuse)

Remaining bottleneck is network latency to the remote Solr server. If further improvement needed: co-locate Solr on same server as the backend, or add Redis caching.
