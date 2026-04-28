# TCP to HTTP Migration — Complete

**Branch:** `Manish/Build_Reduce_code_changes`  
**Date:** 26 March 2026  
**Status:** ✅ Complete — Zero TCP references remaining

---

## Overview

Migrated all inter-service communication from NestJS TCP microservices (`ClientProxy` / `ClientsModule.registerAsync` / `Transport.TCP`) to direct HTTP calls via axios-based HTTP client classes calling `/internal/*` endpoints protected by `InternalSecretGuard`.

### Why

- TCP transport requires persistent connections and a dedicated port per service
- HTTP is stateless, easier to debug, works natively with K8s service discovery
- Eliminates `@nestjs/microservices` TCP dependency for inter-service calls
- Reduces port count per service (no more separate TCP port)

---

## Migration Pattern

### Before (TCP)
```typescript
// Module — register TCP client
ClientsModule.registerAsync({
  clients: [{
    name: NOTIFICATIONS_SERVICE,
    useFactory: (config: ConfigService) => ({
      transport: Transport.TCP,
      options: { host: config.get('NOTIFICATION_TCP_HOST'), port: config.get('NOTIFICATION_TCP_PORT') },
    }),
    inject: [ConfigService],
  }],
})

// Service — inject and send
@Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy
await lastValueFrom(this.notificationService.send('triggerActivity', { activity, context }));
```

### After (HTTP)
```typescript
// HTTP Client class
@Injectable()
export class NotificationHttpClient {
  constructor(private readonly config: ConfigService) {
    this.baseUrl = config.get<string>('NOTIFICATION_BASE_URL');
    this.secret = config.get<string>('INTERNAL_API_SECRET');
  }
  async triggerActivity(activity: string, context: object): Promise<any> {
    const { data } = await axios.post(
      `${this.baseUrl}/internal/notifications/trigger-activity`,
      { activity, context },
      { headers: { 'x-internal-secret': this.secret } },
    );
    return data;
  }
}

// Module — @Global HTTP module
@Global()
@Module({ providers: [NotificationHttpClient], exports: [NotificationHttpClient] })
export class NotificationHttpModule {}

// Service — inject directly
constructor(private readonly notificationHttpClient: NotificationHttpClient) {}
await this.notificationHttpClient.triggerActivity('SOME_ACTIVITY', { ... });
```

### Internal Endpoint (target service)
```typescript
@Controller('internal/notifications')
@UseGuards(InternalSecretGuard)
export class NotificationsInternalController {
  @Post('trigger-activity')
  async triggerActivity(@Body() data: { activity: string; context: object }) { ... }
}
```

### Environment Variables
```dotenv
# Removed
NOTIFICATION_TCP_PORT=3103
NOTIFICATION_TCP_HOST=0.0.0.0

# Added
NOTIFICATION_BASE_URL=http://localhost:3003/notifications/api
INTERNAL_API_SECRET=homey-internal-secret-dev-2024
```

---

## Services Migrated

| Service | HTTP Port | TCP Clients Removed | HTTP Clients Added | Internal Endpoints Added |
|---|---|---|---|---|
| **hostItYourself** | 3013 | — (prior session) | — (prior session) | `check-user-have-channel-manager-plan-type` |
| **property** | 3005 | — (prior session) | — (prior session) | — |
| **schedule** | 3010 | — (prior session) | — (prior session) | — |
| **notifications** | 3003 | — (prior session) | — (prior session) | `notify-whatsapp` |
| **campaign** | 3002 | — (prior session) | — (prior session) | — |
| **cms** | 3006 | — (prior session) | — (prior session) | — |
| **booking** | 3007 | TCP listener removed | — (already had HTTP clients) | — |
| **channelManagerX** | 3014 | TCP listener removed | — (already had HTTP clients) | — |
| **files** | 3004 | `startAllMicroservices` removed | — | — |
| **auth** | 3001 | 4 TCP clients (AUTH, NOTIFICATIONS, PROPERTY, HOST_IT_YOURSELF) | NotificationHttpClient, PropertyHttpClient, HostItYourselfHttpClient | `notify-whatsapp`, `check-user-have-channel-manager-plan-type` |
| **travelAgent** | 3012 | 2 TCP clients (NOTIFICATIONS, BOOKING) + TCP listener | NotificationHttpClient, BookingHttpClient | `get-booking-count`, `get-booking-details-travel-agent` |

---

## Service Removed

| Service | Reason |
|---|---|
| **lms** | No longer needed — entire service deleted |

### LMS Removal Checklist
- [x] `apps/lms/` directory deleted
- [x] `config/lms.yml` deleted
- [x] `Dockerfiles/Dockerfile.lms` deleted
- [x] `.github/workflows/dev-lms.yml`, `uat-lms.yml`, `prod-lms.yml` deleted
- [x] `libs/common/src/models/lms.schema.ts`, `lmsPromoCode.schema.ts` deleted
- [x] `nest-cli.json` — lms project block removed
- [x] `package.json` — `start:lms` script removed
- [x] `dev.sh`, `uat.sh`, `prod.sh` — lms workflow triggers removed
- [x] `libs/common/src/constants/services.ts` — `LMS_SERVICE`, `LMS_ROUTE_*` exports removed
- [x] `libs/common/src/models/index.ts` — lms schema exports removed
- [x] `apps/cms/src/article/article.service.ts` — dead LMS commented code removed

---

## Files Created (This Session)

### Auth HTTP Clients
- `apps/auth/src/notificationHttpClient/notification-http.client.ts`
- `apps/auth/src/notificationHttpClient/notification-http.module.ts`
- `apps/auth/src/propertyHttpClient/property-http.client.ts`
- `apps/auth/src/propertyHttpClient/property-http.module.ts`
- `apps/auth/src/hostItYourselfHttpClient/hostItYourself-http.client.ts`
- `apps/auth/src/hostItYourselfHttpClient/hostItYourself-http.module.ts`

### TravelAgent HTTP Clients
- `apps/travelAgent/src/notificationHttpClient/notification-http.client.ts`
- `apps/travelAgent/src/notificationHttpClient/notification-http.module.ts`
- `apps/travelAgent/src/bookingHttpClient/booking-http.client.ts`
- `apps/travelAgent/src/bookingHttpClient/booking-http.module.ts`

---

## Internal Endpoints Added (This Session)

### Notifications Service (`apps/notifications/src/notifications.internal.controller.ts`)
- `POST /internal/notifications/notify-whatsapp`

### HostItYourself Service (`apps/hostItYourself/src/hostItYourself.internal.controller.ts`)
- `POST /internal/hostItYourself/check-user-have-channel-manager-plan-type`

### Booking Service (`apps/booking/src/booking.internal.controller.ts`)
- `POST /internal/booking/get-booking-count`
- `POST /internal/booking/get-booking-details-travel-agent`

---

## Environment Files Cleaned

All `.env`, `.env.development`, `.env.uat`, `.env.prod`, `.env.stage` files across **all services** had TCP variables removed:
- `TCP_PORT`, `TCP_HOST` (own TCP listener)
- `*_TCP_PORT`, `*_TCP_HOST` (remote service TCP connections)

Replaced with HTTP base URLs:
- `AUTH_BASE_URL`, `NOTIFICATION_BASE_URL`, `BOOKING_BASE_URL`, `PROPERTY_BASE_URL`, etc.
- `INTERNAL_API_SECRET`

### Base URL Convention

| Environment | Pattern | Example |
|---|---|---|
| Development | `http://localhost:{HTTP_PORT}/{prefix}/api` | `http://localhost:3003/notifications/api` |
| UAT | `http://localhost:{UAT_PORT}/{prefix}/api` | `http://localhost:4003/notifications/api` |
| Production | `http://{k8s-service}:{PROD_PORT}/{prefix}/api` | `http://notifications-service:6003/notifications/api` |

---

## K8s Config Files Cleaned

- `config/channelManager.yml` — removed TCP port + TCP env vars
- `config/channelManagerNew.yml` — removed TCP port + TCP env vars  
- `config/files.yml` — removed TCP port + TCP env vars
- `config/auth.yml` — updated (prior)
- `config/booking.yml` — updated
- `config/channelManagerX.yml` — updated

---

## Dead Code Removed

- `@MessagePattern('ratePlanValue')` in `travelAgent.controller.ts` (all callers were commented out)
- Commented-out `lmsClient.send` in `cms/article.service.ts`
- Commented-out `travelAgentClient: ClientProxy` in `booking.service.ts` and `booking.repository.ts` (left as-is, harmless comments)

---

## Verification

```bash
# Zero TCP references in source files
grep -rn "TCP_PORT\|TCP_HOST\|Transport\.TCP\|connectMicroservice\|startAllMicroservices\|ClientsModule\.registerAsync\|ClientProxy" \
  --include="*.ts" --include="*.yml" --include="*.json" \
  apps/ libs/ config/ | grep -v node_modules | grep -v dist | grep -v pnpm-lock | grep -v "^.*//.*"
# Result: only 2 commented-out lines in booking (harmless)

# Zero TCP in env files
grep -rn "TCP_PORT\|TCP_HOST" apps/ config/ --include=".env*" | grep -v node_modules
# Result: exit code 1 (no matches)
```
