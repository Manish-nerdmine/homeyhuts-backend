# Cleanup Session — 2026-03-17

## 1. Dependency Audit (root package.json)

### Removed dead dependencies
| Package | Reason |
|---|---|
| `cache-manager` | No imports found anywhere |
| `http-proxy` | No imports found anywhere |
| `@sentry/profiling-node` | Sentry removed entirely |

### Identified libs/common dependencies (must stay in root)
These are used in `libs/common` and must remain in root `package.json`:
| Package | Used in |
|---|---|
| `dayjs` | `libs/common/src/utils/common.utils.ts` |
| `ioredis` | `libs/common/src/mutex/mutex.service.ts` |
| `axios` | `libs/common/src/razorpay/razorpay.service.ts` |
| `@nestjs/schedule` | `libs/common/src/constants/config.ts` |
| `moment-timezone` | `libs/common/src/utils/common.utils.ts` |
| `libphonenumber-js` | `libs/common/src/utils/common.utils.ts` (dynamic require) |
| `razorpay` | `libs/common/src/razorpay/razorpay.service.ts` |
| `redlock` | `libs/common/src/mutex/mutex.service.ts` |
| `@typegoose/auto-increment` | 8 schema files in `libs/common/src/models/` |

---

## 2. Per-App package.json — Added Specific Dependencies

Each app now declares the dependencies it specifically uses:

| App | Added |
|---|---|
| `auth` | `@nestjs/cache-manager`, `@nestjs/jwt`, `cache-manager-redis-yet`, `redis` |
| `booking` | `axios`, `dayjs` |
| `property` | `axios`, `dayjs`, `ioredis` |
| `channelManagerX` | `dayjs` |
| `hostItYourself` | `dayjs` |
| `lms` | `axios`, `dayjs` |
| `notifications` | `axios` |
| `travelAgent` | `@nestjs/schedule` |
| `schedule` | `@nestjs/axios`, `@nestjs/schedule` (new package.json created) |
| `campaign` | new package.json created (no unique deps) |

---

## 3. Sentry Removed Entirely

Sentry was not actively being used. Fully removed:

- **10 `instrument.ts` files** deleted across all apps
- **9 module files** — removed `SentryModule`, `SentryGlobalFilter`
- **All `main.ts` files** — removed `import './instrument'`
- **`campaigns.controller.ts`** — removed `/debug-sentry` test endpoint
- **`libs/common/src/filters/all-exceptions.filter.ts`** — removed `@SentryExceptionCaptured`
- **Packages removed:** `@sentry/nestjs`, `@sentry/profiling-node`

---

## 4. Mongoose v8 Compatibility Fixes

Mongoose v8 no longer allows `{ new: true }` or `{ lean: true }` as options on `updateOne`/`updateMany`. Fixed in:

| File | Fix |
|---|---|
| `libs/common/src/repositories/hostItYourself/payPerBookingPlan.repository.ts` | Removed `{ new: true }` (x2) |
| `libs/common/src/repositories/hostItYourself/subscriptionPlan.repository.ts` | Removed `{ new: true }` (x2) |
| `libs/common/src/repositories/hostItYourself/channelManagerPlan.repository.ts` | Removed `{ new: true }` (x2) |
| `libs/common/src/repositories/hostItYourself/hostDue.repository.ts` | Removed `{ new: true }` |
| `apps/auth/src/guestUser/guestUser.repository.ts` | Removed `{ lean: true }` |
| `apps/auth/src/hostUser/hostUser.repository.ts` | Removed `{ lean: true }` |
| `apps/auth/src/propertyOwnerUser/propertyOwnerUser.repository.ts` | Removed `{ lean: true }` |
| `apps/auth/src/users/users.repository.ts` | Removed `{ lean: true }` |

---

## 5. Docker Multi-Stage Build

Updated `Dockerfiles/Dockerfile.auth` to use multi-stage build:
- **Stage 1 (`build`)** — full install + `nest build`, then discarded
- **Stage 2 (`runner`)** — fresh image, copies only `dist/` + runs `pnpm install --prod`

Result: significantly smaller final Docker image (no devDependencies, no source code).

---

## 6. Docs Folder Created

All `.md` files moved from root, `.gemini/`, and `.agent/workflows/` into `/docs/`.

---

## Node Modules Size

| Location | Size |
|---|---|
| Root `node_modules` | 111 MB |
| `apps/auth/node_modules` | 14 MB |
| `apps/booking/node_modules` | 153 MB |
| `apps/channelManagerX/node_modules` | 2.4 MB |
| `apps/cms/node_modules` | 2.5 MB |
| `apps/files/node_modules` | 288 MB |
| `apps/notifications/node_modules` | 54 MB |
| `apps/property/node_modules` | 46 MB |
