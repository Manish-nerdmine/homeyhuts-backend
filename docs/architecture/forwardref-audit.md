# `forwardRef()` Audit — homey-huts
> Generated: 2026-04-16

## Summary
- The current repo uses `forwardRef()` across `property`, `auth`, and `booking`.
- Most usages fall into three buckets:
  - bidirectional orchestration between large feature services
  - module export cycles where one feature owns data and coordinates another
  - provider load-order workarounds where a smaller collaborator is missing
- Recommended removal order is smallest-risk slices first, not largest-file-first.

## Current Usages
| Area | File | Root Cause | Recommended Slice |
|---|---|---|---|
| `property` | [apps/property/src/propertyCluster/propertyCluster.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyCluster/propertyCluster.module.ts) | Module export cycle between `PropertyModule` and cluster modules | Extract cluster orchestration into a small application service that depends on property reads/writes through narrower collaborators |
| `property` | [apps/property/src/propertyCluster/propertyCluster.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyCluster/propertyCluster.service.ts) | Bidirectional orchestration with `PropertyService` and `PropertyClusterMappingService` | Split cluster coordination from property mutations |
| `property` | [apps/property/src/propertyCluster/propertyCluster.repository.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyCluster/propertyCluster.repository.ts) | Repository depending on service logic | Move service collaboration out of the repository layer |
| `property` | [apps/property/src/propertyViewCount/propertyViewCount.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyViewCount/propertyViewCount.module.ts) | Module export cycle with `PropertyModule` | Isolate view-count writes behind a narrower property-facing interface |
| `property` | [apps/property/src/propertyViewCount/propertyViewCount.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyViewCount/propertyViewCount.service.ts) | Provider load-order workaround | Introduce a slim property read service for counter updates |
| `property` | [apps/property/src/propertyBlockDate/propertyBlockDate.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyBlockDate/propertyBlockDate.module.ts) | Large bidirectional orchestration with `PropertyModule` | Extract block-date orchestration from primary property service |
| `property` | [apps/property/src/propertyBlockDate/propertyBlockDate.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyBlockDate/propertyBlockDate.service.ts) | Service-to-service orchestration cycle | Split property metadata access from block-date workflow logic |
| `property` | [apps/property/src/propertySettings/propertySettings.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertySettings/propertySettings.module.ts) | Module export cycle with `PropertyModule` | Replace with a narrower property settings collaborator |
| `property` | [apps/property/src/propertySettings/propertySettings.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertySettings/propertySettings.service.ts) | Provider load-order workaround | Depend on a property read/write port instead of the whole `PropertyService` |
| `property` | [apps/property/src/propertyAddress/propertyAddress.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyAddress/propertyAddress.module.ts) | Module export cycle with `PropertyModule` | Extract address writes into a focused collaborator |
| `property` | [apps/property/src/propertyAddress/propertyAddress.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyAddress/propertyAddress.service.ts) | Provider load-order workaround | Introduce a property identity/read port |
| `property` | [apps/property/src/propertyFiles/propertyFiles.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyFiles/propertyFiles.module.ts) | Module export cycle with `PropertyModule` | Decouple file attachment workflow from core property service |
| `property` | [apps/property/src/propertyFiles/propertyFiles.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyFiles/propertyFiles.service.ts) | Provider load-order workaround | Use a narrow property file-association port |
| `property` | [apps/property/src/propertyClusterMapping/propertyClusterMapping.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyClusterMapping/propertyClusterMapping.module.ts) | Triangular module cycle between cluster, mapping, and property | Remove by introducing a dedicated cluster-graph coordination layer |
| `property` | [apps/property/src/propertyClusterMapping/propertyClusterMapping.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyClusterMapping/propertyClusterMapping.service.ts) | Bidirectional orchestration | Split mapping lookups from mutation coordination |
| `property` | [apps/property/src/propertyManagePrice/propertyManagePrice.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/propertyManagePrice/propertyManagePrice.module.ts) | Module cycle with `PropertyModule` | Extract manage-price application service |
| `property` | [apps/property/src/property/property.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/property/property.module.ts) | Central module imports multiple feature modules that also need property behaviors | Break `PropertyService` into read/write/application collaborators |
| `property` | [apps/property/src/property/property.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/property/property.service.ts) | God service owning orchestration for files and counters | Move secondary workflows into dedicated services |
| `property` | [apps/property/src/trip-rating/trip-rating.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/property/src/trip-rating/trip-rating.module.ts) | Module cycle with `PropertyModule` | Replace with a narrow rating submission collaborator |
| `auth` | [apps/auth/src/otp/otp.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/auth/src/otp/otp.module.ts) | Module cycle between OTP and users | Introduce an OTP issuance collaborator that does not require full users service import |
| `auth` | [apps/auth/src/otp/otp.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/auth/src/otp/otp.service.ts) | Bidirectional orchestration with users | Move user lookup/update seams behind a small interface |
| `auth` | [apps/auth/src/users/users.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/auth/src/users/users.module.ts) | Module cycle with OTP | Decouple OTP and admin-user flows from core users module |
| `auth` | [apps/auth/src/users/users.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/auth/src/users/users.service.ts) | Users service coordinating OTP and admin concerns directly | Extract OTP/admin workflow collaborators |
| `auth` | [apps/auth/src/adminUser/adminUser.service.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/auth/src/adminUser/adminUser.service.ts) | Provider load-order workaround with users | Introduce a user-admin application service |
| `booking` | [apps/booking/src/webHook/webHook.module.ts](/Users/harishpatel/Desktop/hh-projects/homeyhuts-backend/apps/booking/src/webHook/webHook.module.ts) | Webhook module cycle with `BookingModule` | Extract payment/webhook orchestration into a dedicated application service that depends on booking ports instead of the full booking module |

## Recommended Execution Order
1. `auth` OTP/users cycle
2. `booking` webhook/booking cycle
3. `property` small provider-load-order cycles (`viewCount`, `address`, `files`, `settings`)
4. `property` cluster and block-date orchestration cycles
5. `property` central `PropertyService` decomposition
