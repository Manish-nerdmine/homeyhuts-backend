# Backend CAPI & Analytics Relay — Implementation Specification

> **Audience**: NestJS backend engineering team
> **Status**: Ready for implementation
> **Last updated**: 2026-02-18
> **Priority**: P0 — Blocking ad spend optimisation

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [Environment Variables](#3-environment-variables)
4. [Module Structure](#4-module-structure)
5. [CAPI Relay Endpoint](#5-capi-relay-endpoint)
6. [Meta Conversions API Service](#6-meta-conversions-api-service)
7. [GA4 Measurement Protocol Service](#7-ga4-measurement-protocol-service)
8. [PII Hashing Utility](#8-pii-hashing-utility)
9. [Razorpay Webhook Handlers](#9-razorpay-webhook-handlers)
10. [Circuit Breaker](#10-circuit-breaker)
11. [Error Handling & Observability](#11-error-handling--observability)
12. [Security](#12-security)
13. [DPDP Act 2023 Compliance](#13-dpdp-act-2023-compliance)
14. [Testing](#14-testing)
15. [Deployment Checklist](#15-deployment-checklist)

---

## 1. Executive Summary

The HomeyHuts frontend (Next.js 14) already fires client-side tracking events via Meta Pixel (`fbq()`) and GA4 (`gtag()`). However, **server-side analytics is currently non-functional** because the `NEXT_PUBLIC_ANALYTICS_API_URL` environment variable is empty across all environments.

The frontend code at `packages/core/analytics/serverAnalytics.ts` sends a `ServerEventPayload` to `POST /api/analytics/event` via fire-and-forget `fetch()` with retry logic. The backend must:

1. **Accept** these payloads from the frontend relay endpoint
2. **Forward** them to Meta Conversions API (CAPI) and GA4 Measurement Protocol
3. **Handle Razorpay webhooks** independently (server-only events with no client-side counterpart)
4. **Hash PII** before sending to Meta (SHA-256, per Meta's requirements)
5. **Return 202 Accepted** immediately — never block on external API calls

### Why This Matters

- Safari ITP limits cookies to 7 days — server-side events bypass this
- Ad blockers prevent 15-25% of Meta Pixel events from reaching Meta
- Razorpay `subscription.charged` (the real money event on Day 14) happens server-side with zero browser interaction
- Without CAPI, Meta cannot optimise ad spend for actual conversions

### Key Identifiers

| Platform   | ID                 | Env Var              |
| ---------- | ------------------ | -------------------- |
| Meta Pixel | `1049355393495749` | `META_PIXEL_ID`      |
| GA4        | `G-00RYP0G9GR`     | `GA4_MEASUREMENT_ID` |
| GTM        | `GTM-W4BVR449`     | — (client-side only) |

---

## 2. Architecture Overview

### High-Level Data Flow

```
┌──────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (Next.js 14)                        │
│                                                                      │
│  User Action ──► fbq('track', 'Purchase', {}, {eventID: 'evt_xxx'}) │
│              ──► gtag('event', 'purchase', {...})                     │
│              ──► sendServerEvent('Purchase', 'evt_xxx', {...})        │
│                       │                                              │
│                       ▼                                              │
│            POST /api/analytics/event                                 │
│            (fire-and-forget, keepalive: true)                        │
└──────────────────────┬───────────────────────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────────────────────┐
│                      BACKEND (NestJS)                                │
│                                                                      │
│  AnalyticsController                                                 │
│    │  1. Validate payload (class-validator)                          │
│    │  2. Enrich: add client IP, user-agent from request headers      │
│    │  3. Return 202 Accepted immediately                             │
│    │  4. Async fan-out via Promise.allSettled:                        │
│    │                                                                 │
│    ├──► MetaCapiService ──► POST graph.facebook.com/v20.0/...events  │
│    │      - Hash all PII (SHA-256)                                   │
│    │      - Map event names to Meta standard                         │
│    │      - Include event_id for dedup                               │
│    │      - Include data_processing_options for DPDP                 │
│    │                                                                 │
│    └──► Ga4MpService ──► POST google-analytics.com/mp/collect        │
│           - Map event names to GA4 schema                            │
│           - Use client_id from ga4_client_id                         │
│           - Include user_id for cross-device                         │
│                                                                      │
│  RazorpayWebhookController  (separate flow, server-only events)      │
│    │  1. Validate webhook signature                                  │
│    │  2. Extract subscription/payment data                           │
│    │  3. Look up user data from DB                                   │
│    │  4. Fire Meta CAPI + GA4 MP events directly                     │
│    │                                                                 │
└──────────────────────────────────────────────────────────────────────┘
```

### Two Distinct Event Sources

| Source                                           | Deduplication                                                              | Example                                  |
| ------------------------------------------------ | -------------------------------------------------------------------------- | ---------------------------------------- |
| **Frontend relay** (`POST /api/analytics/event`) | `event_id` matches client-side `fbq()` call — Meta deduplicates within 48h | `Purchase` on booking confirmation page  |
| **Razorpay webhooks**                            | No client-side counterpart — server-only events, no dedup needed           | `subscription.charged` on Day 14 autopay |

---

## 3. Environment Variables

Add these to the NestJS backend `.env` files. **Never commit secrets to git.**

```bash
# ─── Meta Conversions API ───────────────────────────────────
META_PIXEL_ID=1049355393495749
META_CAPI_ACCESS_TOKEN=<obtain-from-meta-business-manager>
# META_TEST_EVENT_CODE=TEST12345   # Only in dev/UAT, leave blank in prod

# ─── GA4 Measurement Protocol ──────────────────────────────
GA4_MEASUREMENT_ID=G-00RYP0G9GR
GA4_API_SECRET=<obtain-from-ga4-admin>

# ─── Razorpay ──────────────────────────────────────────────
RAZORPAY_WEBHOOK_SECRET=<razorpay-dashboard-webhook-secret>

# ─── Optional ──────────────────────────────────────────────
# GA4_MP_DEBUG=false         # Set to 'true' to use /debug/mp/collect
# ANALYTICS_RATE_LIMIT=100   # Requests per minute per IP
```

### How to Obtain Tokens

#### Meta CAPI Access Token

1. Go to [Meta Business Settings](https://business.facebook.com/settings) → **System Users**
2. Create system user: name `homeyhuts-capi-service`, role Admin
3. Assign asset: Pixel `1049355393495749` with "Manage Pixel" permission
4. Generate token with scopes: `ads_management`, `business_management`
5. Select token type: **Never expires**
6. Copy to `META_CAPI_ACCESS_TOKEN`

#### GA4 API Secret

1. Go to [GA4 Admin](https://analytics.google.com) → **Data Streams** → **Web** → your stream
2. Click **Measurement Protocol API secrets** → Create
3. Label: `homeyhuts-nestjs-backend`
4. Copy to `GA4_API_SECRET`

---

## 4. Module Structure

```
src/
└── analytics/
    ├── analytics.module.ts              # NestJS module declaration
    ├── analytics.controller.ts          # POST /api/analytics/event
    ├── razorpay-webhook.controller.ts   # POST /api/webhooks/razorpay
    ├── meta-capi.service.ts             # Meta Conversions API integration
    ├── ga4-mp.service.ts                # GA4 Measurement Protocol integration
    ├── circuit-breaker.service.ts       # Circuit breaker for external APIs
    ├── dto/
    │   └── analytics-event.dto.ts       # Request DTO with validation
    ├── interfaces/
    │   ├── meta-capi.interfaces.ts      # Meta CAPI payload types
    │   └── razorpay-webhook.interfaces.ts
    └── utils/
        └── hash.util.ts                 # SHA-256 PII hashing
```

### Module Registration

```typescript
// src/analytics/analytics.module.ts
import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { AnalyticsController } from './analytics.controller'
import { RazorpayWebhookController } from './razorpay-webhook.controller'
import { MetaCapiService } from './meta-capi.service'
import { Ga4MpService } from './ga4-mp.service'
import { CircuitBreakerService } from './circuit-breaker.service'

@Module({
  imports: [ConfigModule],
  controllers: [AnalyticsController, RazorpayWebhookController],
  providers: [MetaCapiService, Ga4MpService, CircuitBreakerService],
  exports: [MetaCapiService, Ga4MpService],
})
export class AnalyticsModule {}
```

Register in `app.module.ts`:

```typescript
import { AnalyticsModule } from './analytics/analytics.module'

@Module({
  imports: [
    // ... existing modules
    AnalyticsModule,
  ],
})
export class AppModule {}
```

---

## 5. CAPI Relay Endpoint

### Endpoint Contract

```
POST /api/analytics/event
Content-Type: application/json

Response: 202 Accepted
Body: { "status": "accepted" }
```

### Request DTO

This matches the `ServerEventPayload` interface that the frontend already sends from `packages/core/analytics/serverAnalytics.ts`:

```typescript
// src/analytics/dto/analytics-event.dto.ts
import {
  IsString,
  IsOptional,
  IsObject,
  IsNumber,
  IsIn,
  ValidateNested,
} from 'class-validator'
import { Type } from 'class-transformer'

export class UserDataDto {
  @IsOptional() @IsString() email?: string
  @IsOptional() @IsString() phone?: string
  @IsOptional() @IsString() first_name?: string
  @IsOptional() @IsString() last_name?: string
  @IsOptional() @IsString() city?: string
  @IsOptional() @IsString() state?: string
  @IsOptional() @IsString() country?: string
  @IsOptional() @IsString() zip?: string
  @IsOptional() @IsString() external_id?: string
  @IsOptional() @IsString() client_user_agent?: string
  @IsOptional() @IsString() fbp?: string
  @IsOptional() @IsString() fbc?: string
  @IsOptional() @IsString() gclid?: string
}

const ALLOWED_EVENTS = [
  // Meta standard events
  'Purchase',
  'Subscribe',
  'StartTrial',
  'Lead',
  'CompleteRegistration',
  'ViewContent',
  'InitiateCheckout',
  'AddPaymentInfo',
  'AddToCart',
  'Search',
  'PageView',
  'Schedule',
  // Custom events
  'SubscriptionCompleted',
  'SubscriptionCancelled',
  'CMSubscriptionPaymentFailed',
  // GA4-format event names (lowercase)
  'purchase',
  'subscribe',
  'generate_lead',
  'sign_up',
  'view_item',
  'begin_checkout',
  'add_payment_info',
  // CM subscription events
  'cm_trial_started',
  'cm_subscription_purchase',
  'cm_subscription_payment_failed',
  'activate_channel_manager',
  'submit_subscription_form',
]

export class AnalyticsEventDto {
  @IsString()
  @IsIn(ALLOWED_EVENTS, {
    message: `event_name must be one of: ${ALLOWED_EVENTS.join(', ')}`,
  })
  event_name: string

  @IsString()
  event_id: string

  @IsNumber()
  event_time: number

  @IsOptional()
  @IsString()
  event_source_url?: string

  @IsString()
  @IsIn(['website'])
  action_source: 'website'

  @IsOptional()
  @IsObject()
  params?: Record<string, unknown>

  @IsOptional()
  @ValidateNested()
  @Type(() => UserDataDto)
  user_data?: UserDataDto

  @IsOptional()
  @IsString()
  ga4_client_id?: string

  @IsOptional()
  @IsString()
  ga4_session_id?: string
}
```

### Controller Implementation

```typescript
// src/analytics/analytics.controller.ts
import {
  Controller,
  Post,
  Body,
  Req,
  HttpCode,
  Logger,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common'
import { Request } from 'express'
import { Throttle } from '@nestjs/throttler'
import { MetaCapiService } from './meta-capi.service'
import { Ga4MpService } from './ga4-mp.service'
import { AnalyticsEventDto } from './dto/analytics-event.dto'

@Controller('api/analytics')
export class AnalyticsController {
  private readonly logger = new Logger(AnalyticsController.name)

  constructor(
    private readonly metaCapiService: MetaCapiService,
    private readonly ga4MpService: Ga4MpService,
  ) {}

  /**
   * Unified analytics relay endpoint.
   *
   * Frontend sends ONE request → backend fans out to Meta CAPI + GA4 MP.
   * Returns 202 immediately. External API calls happen asynchronously.
   *
   * CRITICAL: The event_id field MUST be preserved as-is — it matches
   * the eventID passed to the client-side fbq() call for deduplication.
   */
  @Post('event')
  @HttpCode(202)
  @Throttle({ default: { limit: 100, ttl: 60000 } }) // 100 req/min per IP
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  handleEvent(
    @Body() dto: AnalyticsEventDto,
    @Req() req: Request,
  ): { status: string } {
    // ── Step 1: Enrich with server-side data ──
    if (!dto.user_data) dto.user_data = {}
    dto.user_data.client_user_agent =
      dto.user_data.client_user_agent || (req.headers['user-agent'] as string)

    // Extract real client IP (respecting reverse proxy)
    const clientIp = this.extractClientIp(req)

    this.logger.debug(`Received: ${dto.event_name} (id: ${dto.event_id})`)

    // ── Step 2: Fire-and-forget async processing ──
    // IMPORTANT: Do NOT await this. Return 202 immediately.
    this.processAsync(dto, clientIp).catch((err) => {
      this.logger.error(
        `Async processing failed for ${dto.event_name}: ${err.message}`,
      )
    })

    // ── Step 3: Return immediately ──
    return { status: 'accepted' }
  }

  /**
   * Fan out to Meta CAPI + GA4 MP.
   * Uses Promise.allSettled so one failure doesn't block the other.
   */
  private async processAsync(
    dto: AnalyticsEventDto,
    clientIp: string,
  ): Promise<void> {
    const results = await Promise.allSettled([
      this.metaCapiService.sendEvent(dto, clientIp),
      this.ga4MpService.sendEvent(dto),
    ])

    results.forEach((result, i) => {
      const service = i === 0 ? 'Meta CAPI' : 'GA4 MP'
      if (result.status === 'rejected') {
        // Log error WITHOUT PII
        this.logger.error(
          `${service} failed for "${dto.event_name}" ` +
            `(event_id: ${dto.event_id}): ${result.reason?.message}`,
        )
      }
    })
  }

  /**
   * Extract real client IP, respecting reverse proxy headers.
   *
   * Priority:
   * 1. X-Forwarded-For (first IP in chain — the real client)
   * 2. X-Real-IP
   * 3. req.ip (Express default)
   */
  private extractClientIp(req: Request): string {
    const forwarded = req.headers['x-forwarded-for']
    if (typeof forwarded === 'string') return forwarded.split(',')[0].trim()
    if (Array.isArray(forwarded)) return forwarded[0]

    const realIp = req.headers['x-real-ip']
    if (typeof realIp === 'string') return realIp

    return req.ip || req.socket?.remoteAddress || ''
  }
}
```

---

## 6. Meta Conversions API Service

### API Reference

- **Endpoint**: `POST https://graph.facebook.com/v20.0/{pixel_id}/events`
- **Auth**: Access token in request body (not header)
- **Docs**: https://developers.facebook.com/docs/marketing-api/conversions-api/using-the-api

### Payload Interfaces

```typescript
// src/analytics/interfaces/meta-capi.interfaces.ts

/**
 * Meta CAPI user_data — all hashable fields are arrays of SHA-256 strings.
 * Reference: https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/customer-information-parameters
 */
export interface MetaUserData {
  em?: string[] // Hashed emails (SHA-256)
  ph?: string[] // Hashed phones (SHA-256, digits only with country code)
  fn?: string[] // Hashed first names (SHA-256)
  ln?: string[] // Hashed last names (SHA-256)
  ct?: string[] // Hashed cities (SHA-256)
  st?: string[] // Hashed states (SHA-256)
  zp?: string[] // Hashed zip codes (SHA-256)
  country?: string[] // Lowercase ISO 3166-1 alpha-2 (NOT hashed)
  external_id?: string[] // Your user IDs (NOT hashed)
  fbp?: string // _fbp cookie (NOT array, NOT hashed)
  fbc?: string // _fbc cookie (NOT array, NOT hashed)
  client_ip_address?: string // IPv4 or IPv6 (NOT hashed)
  client_user_agent?: string // navigator.userAgent (NOT hashed)
}

export interface MetaEvent {
  event_name: string
  event_id: string
  event_time: number
  user_data: MetaUserData
  custom_data?: Record<string, unknown>
  event_source_url?: string
  action_source: 'website'
  data_processing_options?: string[]
  data_processing_options_country?: number[]
  data_processing_options_state?: number[]
}

export interface MetaCapiRequestBody {
  data: MetaEvent[]
  access_token: string
  test_event_code?: string
}

export interface MetaCapiResponse {
  events_received: number
  messages?: string[]
  fbtrace_id?: string
}
```

### Service Implementation

```typescript
// src/analytics/meta-capi.service.ts
import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { HashUtil } from './utils/hash.util'
import { CircuitBreakerService } from './circuit-breaker.service'
import { AnalyticsEventDto } from './dto/analytics-event.dto'
import {
  MetaEvent,
  MetaUserData,
  MetaCapiRequestBody,
  MetaCapiResponse,
} from './interfaces/meta-capi.interfaces'

@Injectable()
export class MetaCapiService {
  private readonly logger = new Logger(MetaCapiService.name)
  private readonly pixelId: string
  private readonly accessToken: string
  private readonly apiVersion = 'v20.0'
  private readonly testEventCode?: string

  constructor(
    private readonly config: ConfigService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {
    this.pixelId = this.config.getOrThrow<string>('META_PIXEL_ID')
    this.accessToken = this.config.getOrThrow<string>('META_CAPI_ACCESS_TOKEN')
    this.testEventCode = this.config.get<string>('META_TEST_EVENT_CODE')
  }

  /**
   * Send event to Meta Conversions API.
   *
   * Steps:
   * 1. Check circuit breaker — if Meta API is down, skip for 60s
   * 2. Map DTO to Meta event format
   * 3. Hash all PII fields with SHA-256
   * 4. POST to Graph API
   * 5. Retry once on failure after 1s delay
   *
   * @param dto     - The analytics event from frontend or webhook
   * @param clientIp - Client IP from request headers (for user matching)
   */
  async sendEvent(dto: AnalyticsEventDto, clientIp?: string): Promise<void> {
    // ── Circuit breaker check ──
    if (this.circuitBreaker.isOpen('meta-capi')) {
      this.logger.warn(`Meta CAPI circuit OPEN — skipping ${dto.event_name}`)
      return
    }

    const url = `https://graph.facebook.com/${this.apiVersion}/${this.pixelId}/events`
    const event = this.buildMetaEvent(dto, clientIp)

    const body: MetaCapiRequestBody = {
      data: [event],
      access_token: this.accessToken,
    }

    if (this.testEventCode) {
      body.test_event_code = this.testEventCode
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      })

      const result: MetaCapiResponse = await response.json()

      if (!response.ok) {
        throw new Error(
          `HTTP ${response.status}: ${(result as any).error?.message || response.statusText}`,
        )
      }

      this.circuitBreaker.recordSuccess('meta-capi')
      this.logger.log(
        `Meta CAPI OK: ${dto.event_name} ` +
          `(event_id: ${dto.event_id}, received: ${result.events_received})`,
      )
    } catch (error) {
      this.circuitBreaker.recordFailure('meta-capi')
      this.logger.error(`Meta CAPI FAIL: ${dto.event_name} — ${error.message}`)

      // ── Retry once after 1s ──
      await this.retryOnce(url, event, dto)
    }
  }

  private async retryOnce(
    url: string,
    event: MetaEvent,
    dto: AnalyticsEventDto,
  ): Promise<void> {
    await new Promise((r) => setTimeout(r, 1000))

    try {
      const body: MetaCapiRequestBody = {
        data: [event],
        access_token: this.accessToken,
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      })

      if (response.ok) {
        this.circuitBreaker.recordSuccess('meta-capi')
        this.logger.log(
          `Meta CAPI RETRY OK: ${dto.event_name} (event_id: ${dto.event_id})`,
        )
      } else {
        const result = await response.json()
        this.circuitBreaker.recordFailure('meta-capi')
        this.logger.error(
          `Meta CAPI RETRY FAIL: HTTP ${response.status} — ` +
            `${(result as any).error?.message || 'Unknown'}`,
        )
      }
    } catch (error) {
      this.circuitBreaker.recordFailure('meta-capi')
      this.logger.error(
        `Meta CAPI RETRY FAIL: ${dto.event_name} — ${error.message}`,
      )
    }
  }

  /**
   * Build a Meta CAPI event from the universal DTO.
   *
   * CRITICAL:
   * - event_id MUST be preserved from the DTO (deduplication with client-side fbq)
   * - All PII MUST be SHA-256 hashed before sending
   * - Hashable fields must be arrays (Meta's format)
   * - fbp, fbc, external_id, client_ip, user_agent are NOT hashed
   */
  private buildMetaEvent(dto: AnalyticsEventDto, clientIp?: string): MetaEvent {
    const userData: MetaUserData = {}

    if (dto.user_data) {
      const ud = dto.user_data

      // ── Hash PII fields (skip if already hashed) ──
      if (ud.email) userData.em = [HashUtil.hashIfNeeded(ud.email, 'email')]
      if (ud.phone) userData.ph = [HashUtil.hashPhone(ud.phone)]
      if (ud.first_name) userData.fn = [HashUtil.hashIfNeeded(ud.first_name)]
      if (ud.last_name) userData.ln = [HashUtil.hashIfNeeded(ud.last_name)]
      if (ud.city) userData.ct = [HashUtil.hashIfNeeded(ud.city)]
      if (ud.state) userData.st = [HashUtil.hashIfNeeded(ud.state)]
      if (ud.zip) userData.zp = [HashUtil.hashIfNeeded(ud.zip)]

      // ── NOT hashed ──
      if (ud.country) userData.country = [ud.country.toLowerCase()]
      if (ud.external_id) userData.external_id = [ud.external_id]
      if (ud.fbp) userData.fbp = ud.fbp
      if (ud.fbc) userData.fbc = ud.fbc
      if (ud.client_user_agent)
        userData.client_user_agent = ud.client_user_agent
      if (clientIp) userData.client_ip_address = clientIp
    }

    // ── Map event name to Meta standard ──
    const eventName = this.mapEventName(dto.event_name)

    // ── Build custom_data ──
    const customData: Record<string, unknown> = { ...(dto.params || {}) }

    // Convert GA4-format items[] to Meta contents[] if present
    if (dto.params?.items && Array.isArray(dto.params.items)) {
      customData.contents = (dto.params.items as any[]).map((item) => ({
        id: item.item_id || item.id || String(item.property_id || ''),
        quantity: item.quantity || 1,
        item_price: item.price || item.value || 0,
        ...(item.item_name && { title: item.item_name }),
      }))
      customData.content_type = dto.params.content_type || 'product'
      customData.num_items = (dto.params.items as any[]).length
      delete customData.items
    }

    return {
      event_name: eventName,
      event_id: dto.event_id, // PRESERVED — critical for dedup
      event_time: dto.event_time,
      user_data: userData,
      custom_data: customData,
      event_source_url: dto.event_source_url,
      action_source: 'website',
      // DPDP Act 2023 compliance — see Section 13
      data_processing_options: [], // Empty = full processing allowed
      data_processing_options_country: [],
      data_processing_options_state: [],
    }
  }

  /**
   * Map internal/GA4 event names to Meta standard event names.
   *
   * The frontend sends Meta PascalCase names ('Purchase', 'StartTrial').
   * This also handles GA4 lowercase names as a safety net.
   */
  private mapEventName(name: string): string {
    const mapping: Record<string, string> = {
      // GA4 lowercase → Meta PascalCase
      purchase: 'Purchase',
      begin_checkout: 'InitiateCheckout',
      add_payment_info: 'AddPaymentInfo',
      add_to_cart: 'AddToCart',
      view_item: 'ViewContent',
      generate_lead: 'Lead',
      sign_up: 'CompleteRegistration',
      search: 'Search',
      page_view: 'PageView',
      // Custom CM events → pass through as-is (custom Meta events)
      cm_trial_started: 'StartTrial',
      cm_subscription_purchase: 'Purchase',
      submit_subscription_form: 'Lead',
      activate_channel_manager: 'Subscribe',
      // Already Meta format → pass through
      Purchase: 'Purchase',
      Subscribe: 'Subscribe',
      StartTrial: 'StartTrial',
      Lead: 'Lead',
      CompleteRegistration: 'CompleteRegistration',
      ViewContent: 'ViewContent',
      InitiateCheckout: 'InitiateCheckout',
      AddPaymentInfo: 'AddPaymentInfo',
      Schedule: 'Schedule',
    }

    return mapping[name] || name // Unknown events pass through as custom
  }
}
```

---

## 7. GA4 Measurement Protocol Service

### API Reference

- **Endpoint**: `POST https://www.google-analytics.com/mp/collect?measurement_id={id}&api_secret={secret}`
- **Debug**: `POST https://www.google-analytics.com/debug/mp/collect?...` (returns validation errors)
- **Docs**: https://developers.google.com/analytics/devguides/collection/protocol/ga4

### Constraints

| Constraint                  | Limit                   |
| --------------------------- | ----------------------- |
| Events per request          | 25 (we send 1)          |
| Event name length           | 40 chars                |
| Parameter name length       | 40 chars                |
| String parameter value      | 100 chars               |
| Custom parameters per event | 25                      |
| Items array                 | 200 items               |
| Event staleness             | Must be within 72 hours |

### Service Implementation

```typescript
// src/analytics/ga4-mp.service.ts
import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AnalyticsEventDto } from './dto/analytics-event.dto'

interface Ga4MpEvent {
  name: string
  params: Record<string, unknown>
}

interface Ga4MpPayload {
  client_id: string
  user_id?: string
  events: Ga4MpEvent[]
}

@Injectable()
export class Ga4MpService {
  private readonly logger = new Logger(Ga4MpService.name)
  private readonly measurementId: string
  private readonly apiSecret: string
  private readonly debug: boolean

  constructor(private readonly config: ConfigService) {
    this.measurementId = this.config.getOrThrow<string>('GA4_MEASUREMENT_ID')
    this.apiSecret = this.config.getOrThrow<string>('GA4_API_SECRET')
    this.debug = this.config.get<string>('GA4_MP_DEBUG', 'false') === 'true'
  }

  /**
   * Send event to GA4 Measurement Protocol.
   *
   * IMPORTANT: GA4 MP requires client_id for session attribution.
   * If no ga4_client_id is provided, the event is dropped.
   *
   * GA4 MP always returns 204 in production — even for invalid events.
   * Use GA4_MP_DEBUG=true in dev to get validation messages.
   */
  async sendEvent(dto: AnalyticsEventDto): Promise<void> {
    // ── client_id is REQUIRED ──
    const clientId = dto.ga4_client_id
    if (!clientId) {
      this.logger.warn(
        `GA4 MP: No client_id for "${dto.event_name}" — dropping event. ` +
          `GA4 MP requires client_id for session attribution.`,
      )
      return
    }

    const ga4Event = this.buildGa4Event(dto)

    const payload: Ga4MpPayload = {
      client_id: clientId,
      events: [ga4Event],
    }

    // Include user_id for cross-device tracking
    if (dto.user_data?.external_id) {
      payload.user_id = dto.user_data.external_id
    }

    const baseUrl = this.debug
      ? 'https://www.google-analytics.com/debug/mp/collect'
      : 'https://www.google-analytics.com/mp/collect'

    const url = `${baseUrl}?measurement_id=${this.measurementId}&api_secret=${this.apiSecret}`

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      })

      if (this.debug) {
        const debugResult = await response.json()
        if (debugResult.validationMessages?.length > 0) {
          this.logger.warn(
            `GA4 MP validation errors for "${dto.event_name}": ` +
              JSON.stringify(debugResult.validationMessages),
          )
        } else {
          this.logger.debug(`GA4 MP debug OK: ${dto.event_name}`)
        }
      } else {
        if (response.status === 204) {
          this.logger.log(
            `GA4 MP OK: ${ga4Event.name} (event_id: ${dto.event_id})`,
          )
        } else {
          this.logger.error(
            `GA4 MP unexpected status ${response.status} for "${dto.event_name}"`,
          )
        }
      }
    } catch (error) {
      this.logger.error(`GA4 MP FAIL: ${dto.event_name} — ${error.message}`)
      // No retry for GA4 — client-side gtag is primary signal
    }
  }

  /**
   * Build GA4 Measurement Protocol event.
   *
   * Maps Meta-format event names to GA4 standard/custom events:
   *   Purchase     → purchase     (GA4 ecommerce standard)
   *   Subscribe    → subscription_purchase (custom)
   *   StartTrial   → cm_trial_started (custom)
   *   Lead         → generate_lead (GA4 standard)
   */
  private buildGa4Event(dto: AnalyticsEventDto): Ga4MpEvent {
    const eventName = this.mapEventName(dto.event_name)
    const params: Record<string, unknown> = { ...(dto.params || {}) }

    // Add session_id if available
    if (dto.ga4_session_id) {
      params.session_id = dto.ga4_session_id
    }

    // Add gclid for Google Ads attribution
    if (dto.user_data?.gclid) {
      params.gclid = dto.user_data.gclid
    }

    switch (eventName) {
      case 'purchase':
        return {
          name: 'purchase',
          params: {
            transaction_id:
              params.transaction_id || params.order_id || dto.event_id,
            value: params.value || 0,
            currency: params.currency || 'INR',
            items: this.sanitizeItems(params.items),
            ...(params.coupon && { coupon: params.coupon }),
            ...(dto.ga4_session_id && { session_id: dto.ga4_session_id }),
            ...(dto.user_data?.gclid && { gclid: dto.user_data.gclid }),
          },
        }

      case 'generate_lead':
        return {
          name: 'generate_lead',
          params: {
            value: params.value || 0,
            currency: params.currency || 'INR',
            ...(params.lead_source && { lead_source: params.lead_source }),
            ...(dto.ga4_session_id && { session_id: dto.ga4_session_id }),
          },
        }

      case 'cm_trial_started':
        return {
          name: 'cm_trial_started',
          params: {
            value: params.value || 10, // ₹10 trial charge
            currency: 'INR',
            num_properties: params.num_properties,
            subscription_value: params.subscription_value,
            predicted_ltv: params.predicted_ltv,
            trial_duration_days: params.trial_duration_days || 14,
            ...(dto.ga4_session_id && { session_id: dto.ga4_session_id }),
          },
        }

      case 'subscription_purchase':
        return {
          name: 'subscription_purchase',
          params: {
            value: params.value || 0,
            currency: 'INR',
            subscription_id: params.subscription_id,
            num_properties: params.num_properties,
            is_trial_conversion: params.is_trial_conversion,
            ...(dto.ga4_session_id && { session_id: dto.ga4_session_id }),
          },
        }

      default:
        return {
          name: this.sanitizeEventName(eventName),
          params: this.sanitizeParams(params),
        }
    }
  }

  /**
   * Map Meta PascalCase → GA4 snake_case.
   */
  private mapEventName(name: string): string {
    const mapping: Record<string, string> = {
      Purchase: 'purchase',
      Subscribe: 'subscription_purchase',
      StartTrial: 'cm_trial_started',
      Lead: 'generate_lead',
      CompleteRegistration: 'sign_up',
      ViewContent: 'view_item',
      InitiateCheckout: 'begin_checkout',
      AddPaymentInfo: 'add_payment_info',
      AddToCart: 'add_to_cart',
      Search: 'search',
      Schedule: 'schedule',
      // Custom events pass through
      cm_trial_started: 'cm_trial_started',
      cm_subscription_purchase: 'purchase',
      SubscriptionCompleted: 'cm_subscription_completed',
      SubscriptionCancelled: 'cm_subscription_cancelled',
    }

    return mapping[name] || name.toLowerCase().replace(/[^a-z0-9_]/g, '_')
  }

  /**
   * Sanitize items array for GA4 (max 200 items).
   */
  private sanitizeItems(items: unknown): unknown[] {
    if (!items || !Array.isArray(items)) return []
    return items.slice(0, 200).map((item: any, index: number) => ({
      item_id: item.item_id || item.id || `item_${index}`,
      item_name: item.item_name || item.name || 'Unknown',
      price: item.price || item.value || 0,
      quantity: item.quantity || 1,
      ...(item.item_category && { item_category: item.item_category }),
      ...(item.item_brand && { item_brand: item.item_brand }),
      index,
    }))
  }

  /**
   * Sanitize event name: alphanumeric + underscores, max 40 chars.
   */
  private sanitizeEventName(name: string): string {
    return name
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/^[0-9]/, '_$&')
      .slice(0, 40)
  }

  /**
   * Sanitize params: max 25 params, keys max 40 chars, strings max 100 chars.
   */
  private sanitizeParams(
    params: Record<string, unknown>,
  ): Record<string, unknown> {
    const sanitized: Record<string, unknown> = {}
    const entries = Object.entries(params).slice(0, 25)

    for (const [key, value] of entries) {
      const safeKey = key.slice(0, 40)
      sanitized[safeKey] =
        typeof value === 'string' ? value.slice(0, 100) : value
    }

    return sanitized
  }
}
```

---

## 8. PII Hashing Utility

Meta requires all PII to be lowercase, trimmed, and SHA-256 hashed. The frontend may send **plaintext or pre-hashed** values — the utility must detect and handle both.

```typescript
// src/analytics/utils/hash.util.ts
import { createHash } from 'crypto'

/**
 * SHA-256 hashing utility for Meta CAPI PII compliance.
 *
 * Meta requirements:
 *   1. Lowercase the value
 *   2. Trim whitespace
 *   3. Hash with SHA-256
 *   4. Output as lowercase hex digest (64 characters)
 *
 * CRITICAL: If a value is already a 64-character hex string (SHA-256 hash),
 * do NOT double-hash it. The frontend MAY pre-hash some fields.
 *
 * Reference: https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/customer-information-parameters
 */
export class HashUtil {
  /** Regex to detect a SHA-256 hex digest (64 lowercase hex chars) */
  private static readonly SHA256_REGEX = /^[a-f0-9]{64}$/

  /**
   * Hash a value with SHA-256, unless it's already hashed.
   *
   * @param value - Raw string or pre-hashed SHA-256
   * @param type  - Field type (used for special handling, e.g., 'email')
   * @returns SHA-256 hex digest
   */
  static hashIfNeeded(value: string, type?: string): string {
    if (!value) return ''

    // Already a SHA-256 hash — don't double-hash
    if (this.SHA256_REGEX.test(value)) return value

    let normalized = value.toLowerCase().trim()

    // Email-specific: remove dots from local part (Gmail normalization)
    // NOTE: Meta does NOT require this, but it improves match rate
    if (type === 'email' && normalized.includes('@')) {
      const [local, domain] = normalized.split('@')
      // Only normalize Gmail addresses
      if (domain === 'gmail.com' || domain === 'googlemail.com') {
        normalized = local.replace(/\./g, '') + '@' + domain
      }
    }

    return createHash('sha256').update(normalized).digest('hex')
  }

  /**
   * Hash phone number for Meta CAPI.
   *
   * Meta expects:
   *   - Digits only (no +, spaces, dashes, parentheses)
   *   - Must include country code (e.g., 919876543210 for India)
   *   - Then SHA-256 hashed
   *
   * @param phone - Raw phone string (e.g., "+91 98765 43210" or "919876543210")
   * @returns SHA-256 hex digest of digits-only phone
   */
  static hashPhone(phone: string): string {
    if (!phone) return ''

    // Already hashed
    if (this.SHA256_REGEX.test(phone)) return phone

    // Strip everything except digits
    const digitsOnly = phone.replace(/\D/g, '')
    if (!digitsOnly) return ''

    // Ensure country code — if 10 digits, prepend 91 (India)
    const withCountryCode =
      digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly

    return createHash('sha256').update(withCountryCode).digest('hex')
  }
}
```

---

## 9. Razorpay Webhook Handlers

### Overview

Razorpay webhooks fire for subscription lifecycle events. These are **server-only events** — there is no corresponding client-side browser event. The backend must:

1. Validate the webhook signature
2. Extract payment/subscription data
3. Look up user data from the database
4. Fire Meta CAPI + GA4 MP events directly

### Subscription Model

| Phase             | Duration | Charge              | Razorpay Event           |
| ----------------- | -------- | ------------------- | ------------------------ |
| Trial start       | Day 0    | ₹10 (auth charge)   | `subscription.activated` |
| Trial period      | Day 0-13 | —                   | —                        |
| First real charge | Day 14   | Monthly plan amount | `subscription.charged`   |
| Recurring charges | Monthly  | Monthly plan amount | `subscription.charged`   |
| Cancellation      | Any time | —                   | `subscription.cancelled` |
| Manual payment    | Any time | Invoice amount      | `order.paid`             |

### Webhook Interfaces

```typescript
// src/analytics/interfaces/razorpay-webhook.interfaces.ts

export interface RazorpayWebhookPayload {
  entity: 'event'
  account_id: string
  event: string // e.g., 'subscription.activated'
  contains: string[] // e.g., ['subscription']
  payload: {
    subscription?: {
      entity: RazorpaySubscription
    }
    payment?: {
      entity: RazorpayPayment
    }
    order?: {
      entity: RazorpayOrder
    }
  }
  created_at: number
}

export interface RazorpaySubscription {
  id: string // sub_xxxxx
  plan_id: string
  status: string // 'created' | 'authenticated' | 'active' | ...
  current_start: number // Unix timestamp
  current_end: number
  charge_at: number
  total_count: number
  paid_count: number
  remaining_count: number
  customer_id?: string
  notes?: Record<string, string>
  // notes.user_id — HomeyHuts user ID stored at subscription creation
  // notes.num_properties — property count
}

export interface RazorpayPayment {
  id: string // pay_xxxxx
  amount: number // In paise (49000 = ₹490)
  currency: string // 'INR'
  status: string
  method: string // 'upi', 'card', 'netbanking', etc.
  email?: string
  contact?: string // Phone number
  notes?: Record<string, string>
}

export interface RazorpayOrder {
  id: string
  amount: number // In paise
  currency: string
  status: string
  notes?: Record<string, string>
}
```

### Webhook Controller

```typescript
// src/analytics/razorpay-webhook.controller.ts
import {
  Controller,
  Post,
  Body,
  Headers,
  HttpCode,
  Logger,
  RawBodyRequest,
  Req,
  BadRequestException,
} from '@nestjs/common'
import { Request } from 'express'
import { ConfigService } from '@nestjs/config'
import { createHmac } from 'crypto'
import { v4 as uuidv4 } from 'uuid'
import { MetaCapiService } from './meta-capi.service'
import { Ga4MpService } from './ga4-mp.service'
import { AnalyticsEventDto } from './dto/analytics-event.dto'
import {
  RazorpayWebhookPayload,
  RazorpaySubscription,
  RazorpayPayment,
} from './interfaces/razorpay-webhook.interfaces'

@Controller('api/webhooks')
export class RazorpayWebhookController {
  private readonly logger = new Logger(RazorpayWebhookController.name)
  private readonly webhookSecret: string

  constructor(
    private readonly config: ConfigService,
    private readonly metaCapiService: MetaCapiService,
    private readonly ga4MpService: Ga4MpService,
  ) {
    this.webhookSecret = this.config.getOrThrow<string>(
      'RAZORPAY_WEBHOOK_SECRET',
    )
  }

  /**
   * Razorpay webhook handler.
   *
   * IMPORTANT: These events have NO client-side counterpart.
   * No deduplication is needed — these are server-only events.
   *
   * POST /api/webhooks/razorpay
   */
  @Post('razorpay')
  @HttpCode(200) // Razorpay expects 200 to acknowledge receipt
  async handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature: string,
    @Body() payload: RazorpayWebhookPayload,
  ): Promise<{ status: string }> {
    // ── Step 1: Validate signature ──
    if (!this.verifySignature(req.rawBody, signature)) {
      this.logger.error('Razorpay webhook signature verification FAILED')
      throw new BadRequestException('Invalid webhook signature')
    }

    this.logger.log(`Razorpay webhook: ${payload.event}`)

    // ── Step 2: Route to handler (fire-and-forget) ──
    this.routeWebhookEvent(payload).catch((err) => {
      this.logger.error(
        `Webhook handler failed for ${payload.event}: ${err.message}`,
      )
    })

    // ── Step 3: Acknowledge immediately ──
    return { status: 'ok' }
  }

  /**
   * Verify Razorpay webhook signature using HMAC SHA-256.
   */
  private verifySignature(
    rawBody: Buffer | undefined,
    signature: string,
  ): boolean {
    if (!rawBody || !signature) return false

    const expectedSignature = createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex')

    return expectedSignature === signature
  }

  /**
   * Route webhook events to appropriate handlers.
   */
  private async routeWebhookEvent(
    payload: RazorpayWebhookPayload,
  ): Promise<void> {
    const event = payload.event
    const subscription = payload.payload.subscription?.entity
    const payment = payload.payload.payment?.entity

    switch (event) {
      case 'subscription.activated':
        await this.handleTrialStarted(subscription, payment)
        break

      case 'subscription.charged':
        await this.handleSubscriptionCharged(subscription, payment)
        break

      case 'subscription.completed':
        await this.handleSubscriptionCompleted(subscription)
        break

      case 'subscription.cancelled':
        await this.handleSubscriptionCancelled(subscription)
        break

      case 'subscription.pending':
        await this.handlePaymentRetryPending(subscription)
        break

      case 'order.paid':
        await this.handleManualPayment(payload)
        break

      default:
        this.logger.debug(`Unhandled Razorpay event: ${event}`)
    }
  }

  // ────────────────────────────────────────────────────────
  //  HANDLER: subscription.activated — Trial Started (₹10)
  // ────────────────────────────────────────────────────────

  /**
   * Trial started — ₹10 auth charge succeeded.
   *
   * Fires:
   *   Meta CAPI: StartTrial (value: 10, currency: INR)
   *   GA4 MP:    cm_trial_started
   */
  private async handleTrialStarted(
    subscription?: RazorpaySubscription,
    payment?: RazorpayPayment,
  ): Promise<void> {
    if (!subscription) return

    const userId = subscription.notes?.user_id
    const numProperties = parseInt(
      subscription.notes?.num_properties || '1',
      10,
    )
    const eventId = `evt_trial_${subscription.id}_${Date.now()}`

    // ── Look up user data from DB ──
    // TODO: Inject UserService to fetch user email/phone/name from userId
    const userData = await this.lookupUserData(userId)

    const dto: AnalyticsEventDto = {
      event_name: 'StartTrial',
      event_id: eventId,
      event_time: Math.floor(Date.now() / 1000),
      event_source_url: 'https://homeyhuts.com/account/subscription-billings',
      action_source: 'website',
      params: {
        value: 10, // ₹10 trial charge
        currency: 'INR',
        content_name: 'Channel Manager Subscription — Trial',
        content_category: 'subscription',
        content_group: 'host_services',
        subscription_id: subscription.id,
        num_properties: numProperties,
        trial_duration_days: 14,
        subscription_status: 'trial',
        predicted_ltv: numProperties * 490 * 12, // Rough annual LTV
      },
      user_data: {
        email: userData?.email,
        phone: userData?.phone,
        first_name: userData?.firstName,
        last_name: userData?.lastName,
        external_id: userId,
        country: 'in',
      },
      // No ga4_client_id — this is a server-only event
      // GA4 will use user_id (external_id) for attribution
    }

    await Promise.allSettled([
      this.metaCapiService.sendEvent(dto),
      this.ga4MpService.sendEvent({
        ...dto,
        // For webhook events without a browser session, generate a
        // synthetic client_id. GA4 requires it, but attribution will
        // rely on user_id matching instead.
        ga4_client_id: userId ? `server.${userId}` : undefined,
      }),
    ])

    this.logger.log(
      `Trial started: sub=${subscription.id}, user=${userId}, ₹10`,
    )
  }

  // ────────────────────────────────────────────────────────
  //  HANDLER: subscription.charged — Recurring Payment
  //  THIS IS THE TRUE CONVERSION EVENT (Day 14+)
  // ────────────────────────────────────────────────────────

  /**
   * Subscription charged — real money collected.
   *
   * This fires on Day 14 (first real charge) and every subsequent
   * monthly billing cycle. This is the PRIMARY conversion event
   * for Meta Ads optimization and Google Ads conversion tracking.
   *
   * Fires:
   *   Meta CAPI: Purchase (value: actual amount, currency: INR)
   *   GA4 MP:    purchase (with ecommerce items)
   */
  private async handleSubscriptionCharged(
    subscription?: RazorpaySubscription,
    payment?: RazorpayPayment,
  ): Promise<void> {
    if (!subscription || !payment) return

    const userId = subscription.notes?.user_id
    const numProperties = parseInt(
      subscription.notes?.num_properties || '1',
      10,
    )
    const amountInRupees = payment.amount / 100 // Razorpay uses paise
    const eventId = `evt_purchase_${payment.id}_${Date.now()}`
    const isFirstCharge = subscription.paid_count <= 1

    const userData = await this.lookupUserData(userId)

    const dto: AnalyticsEventDto = {
      event_name: 'Purchase',
      event_id: eventId,
      event_time: Math.floor(Date.now() / 1000),
      event_source_url: 'https://homeyhuts.com/account/subscription-billings',
      action_source: 'website',
      params: {
        value: amountInRupees,
        currency: 'INR',
        content_name: 'Channel Manager Subscription',
        content_category: 'subscription',
        content_group: 'host_services',
        subscription_id: subscription.id,
        transaction_id: payment.id,
        order_id: payment.id,
        num_properties: numProperties,
        billing_cycle: 'monthly',
        is_trial_conversion: isFirstCharge,
        payment_method: payment.method,
        event_type: 'cm_subscription_purchase',
        // GA4 ecommerce items
        items: [
          {
            item_id: `cm_plan_${numProperties}`,
            item_name: `Channel Manager — ${numProperties} Property Plan`,
            item_category: 'subscription',
            item_brand: 'HomeyHuts',
            price: amountInRupees,
            quantity: 1,
          },
        ],
      },
      user_data: {
        email: userData?.email || payment.email,
        phone: userData?.phone || payment.contact,
        first_name: userData?.firstName,
        last_name: userData?.lastName,
        external_id: userId,
        country: 'in',
      },
    }

    await Promise.allSettled([
      this.metaCapiService.sendEvent(dto),
      this.ga4MpService.sendEvent({
        ...dto,
        ga4_client_id: userId ? `server.${userId}` : undefined,
      }),
    ])

    this.logger.log(
      `Subscription charged: sub=${subscription.id}, ` +
        `pay=${payment.id}, ₹${amountInRupees}, ` +
        `user=${userId}, first_charge=${isFirstCharge}`,
    )
  }

  // ────────────────────────────────────────────────────────
  //  HANDLER: subscription.completed — Subscription Ended
  // ────────────────────────────────────────────────────────

  /**
   * Subscription completed naturally (all billing cycles exhausted).
   *
   * Fires:
   *   Meta CAPI: SubscriptionCompleted (custom event)
   */
  private async handleSubscriptionCompleted(
    subscription?: RazorpaySubscription,
  ): Promise<void> {
    if (!subscription) return

    const userId = subscription.notes?.user_id
    const eventId = `evt_sub_completed_${subscription.id}_${Date.now()}`
    const userData = await this.lookupUserData(userId)

    const dto: AnalyticsEventDto = {
      event_name: 'SubscriptionCompleted',
      event_id: eventId,
      event_time: Math.floor(Date.now() / 1000),
      event_source_url: 'https://homeyhuts.com/account/subscription-billings',
      action_source: 'website',
      params: {
        subscription_id: subscription.id,
        total_payments: subscription.paid_count,
        content_category: 'subscription',
        content_group: 'host_services',
      },
      user_data: {
        email: userData?.email,
        external_id: userId,
        country: 'in',
      },
    }

    await this.metaCapiService.sendEvent(dto)

    this.logger.log(
      `Subscription completed: sub=${subscription.id}, ` +
        `total_payments=${subscription.paid_count}`,
    )
  }

  // ────────────────────────────────────────────────────────
  //  HANDLER: subscription.cancelled — Host Cancelled
  // ────────────────────────────────────────────────────────

  /**
   * Host cancelled their subscription.
   *
   * Fires:
   *   Meta CAPI: SubscriptionCancelled (custom event)
   *   GA4 MP:    cm_subscription_cancelled
   */
  private async handleSubscriptionCancelled(
    subscription?: RazorpaySubscription,
  ): Promise<void> {
    if (!subscription) return

    const userId = subscription.notes?.user_id
    const eventId = `evt_sub_cancelled_${subscription.id}_${Date.now()}`
    const userData = await this.lookupUserData(userId)

    const dto: AnalyticsEventDto = {
      event_name: 'SubscriptionCancelled',
      event_id: eventId,
      event_time: Math.floor(Date.now() / 1000),
      event_source_url: 'https://homeyhuts.com/account/subscription-billings',
      action_source: 'website',
      params: {
        subscription_id: subscription.id,
        paid_count: subscription.paid_count,
        remaining_count: subscription.remaining_count,
        content_category: 'subscription',
        content_group: 'host_services',
      },
      user_data: {
        email: userData?.email,
        external_id: userId,
        country: 'in',
      },
    }

    await Promise.allSettled([
      this.metaCapiService.sendEvent(dto),
      this.ga4MpService.sendEvent({
        ...dto,
        event_name: 'SubscriptionCancelled', // Maps to cm_subscription_cancelled
        ga4_client_id: userId ? `server.${userId}` : undefined,
      }),
    ])

    this.logger.log(
      `Subscription cancelled: sub=${subscription.id}, user=${userId}`,
    )
  }

  // ────────────────────────────────────────────────────────
  //  HANDLER: subscription.pending — Payment Retry
  // ────────────────────────────────────────────────────────

  /**
   * Payment retry pending — Razorpay will retry the charge.
   *
   * Fires:
   *   GA4 MP: cm_payment_retry_pending (custom event, monitoring only)
   */
  private async handlePaymentRetryPending(
    subscription?: RazorpaySubscription,
  ): Promise<void> {
    if (!subscription) return

    const userId = subscription.notes?.user_id
    const eventId = `evt_retry_pending_${subscription.id}_${Date.now()}`

    const dto: AnalyticsEventDto = {
      event_name: 'cm_payment_retry_pending',
      event_id: eventId,
      event_time: Math.floor(Date.now() / 1000),
      action_source: 'website',
      params: {
        subscription_id: subscription.id,
        remaining_count: subscription.remaining_count,
        content_category: 'subscription',
        content_group: 'host_services',
      },
      user_data: {
        external_id: userId,
        country: 'in',
      },
    }

    // GA4 only — not valuable for Meta ad optimization
    await this.ga4MpService.sendEvent({
      ...dto,
      ga4_client_id: userId ? `server.${userId}` : undefined,
    })

    this.logger.log(
      `Payment retry pending: sub=${subscription.id}, user=${userId}`,
    )
  }

  // ────────────────────────────────────────────────────────
  //  HANDLER: order.paid — Manual Payment (Pay Now)
  // ────────────────────────────────────────────────────────

  /**
   * One-time manual payment completed.
   * This occurs when a host clicks "Pay Now" on the billing page
   * to settle an outstanding invoice via a Razorpay payment link.
   *
   * Fires:
   *   Meta CAPI: Purchase
   *   GA4 MP:    purchase
   */
  private async handleManualPayment(
    webhook: RazorpayWebhookPayload,
  ): Promise<void> {
    const order = webhook.payload.order?.entity
    const payment = webhook.payload.payment?.entity
    if (!order || !payment) return

    const userId = order.notes?.user_id
    const amountInRupees = payment.amount / 100
    const eventId = `evt_manual_pay_${payment.id}_${Date.now()}`

    const userData = await this.lookupUserData(userId)

    const dto: AnalyticsEventDto = {
      event_name: 'Purchase',
      event_id: eventId,
      event_time: Math.floor(Date.now() / 1000),
      event_source_url: 'https://homeyhuts.com/account/subscription-billings',
      action_source: 'website',
      params: {
        value: amountInRupees,
        currency: 'INR',
        transaction_id: payment.id,
        order_id: order.id,
        content_name: 'Manual Payment — Subscription Invoice',
        content_category: 'subscription',
        content_group: 'host_services',
        payment_method: payment.method,
        items: [
          {
            item_id: `manual_payment_${order.id}`,
            item_name: 'Subscription Invoice Payment',
            item_category: 'subscription',
            item_brand: 'HomeyHuts',
            price: amountInRupees,
            quantity: 1,
          },
        ],
      },
      user_data: {
        email: userData?.email || payment.email,
        phone: userData?.phone || payment.contact,
        external_id: userId,
        country: 'in',
      },
    }

    await Promise.allSettled([
      this.metaCapiService.sendEvent(dto),
      this.ga4MpService.sendEvent({
        ...dto,
        ga4_client_id: userId ? `server.${userId}` : undefined,
      }),
    ])

    this.logger.log(
      `Manual payment: order=${order.id}, pay=${payment.id}, ₹${amountInRupees}`,
    )
  }

  // ────────────────────────────────────────────────────────
  //  USER DATA LOOKUP
  // ────────────────────────────────────────────────────────

  /**
   * Look up user data from the database for webhook events.
   *
   * TODO: Replace this stub with actual UserService injection.
   * The webhook controller needs access to user email, phone, name
   * to maximize Meta Event Match Quality (EMQ) score.
   *
   * Recommended: Inject your existing UserService/UserRepository
   * and query by the user's MongoDB _id.
   *
   * @param userId - HomeyHuts user MongoDB _id from subscription.notes.user_id
   */
  private async lookupUserData(userId?: string): Promise<{
    email?: string
    phone?: string
    firstName?: string
    lastName?: string
  } | null> {
    if (!userId) return null

    // ┌──────────────────────────────────────────────────────┐
    // │  IMPLEMENT THIS:                                      │
    // │                                                       │
    // │  const user = await this.userService.findById(userId); │
    // │  if (!user) return null;                               │
    // │  return {                                              │
    // │    email: user.email,                                  │
    // │    phone: user.phone,                                  │
    // │    firstName: user.firstName,                           │
    // │    lastName: user.lastName,                             │
    // │  };                                                    │
    // └──────────────────────────────────────────────────────┘

    this.logger.warn(
      `lookupUserData(${userId}): stub — implement UserService injection`,
    )
    return null
  }
}
```

### Razorpay Webhook Configuration

In the [Razorpay Dashboard](https://dashboard.razorpay.com/) → Settings → Webhooks:

| Setting       | Value                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Webhook URL   | `https://api.homeyhuts.com/api/webhooks/razorpay`                                                                                          |
| Secret        | Store in `RAZORPAY_WEBHOOK_SECRET` env var                                                                                                 |
| Active Events | `subscription.activated`, `subscription.charged`, `subscription.completed`, `subscription.cancelled`, `subscription.pending`, `order.paid` |
| Alert Email   | `tech@homeyhuts.com`                                                                                                                       |

### Raw Body Requirement

Razorpay signature verification requires the **raw request body** (not parsed JSON). Ensure NestJS is configured to provide raw body:

```typescript
// main.ts
const app = await NestFactory.create(AppModule, {
  rawBody: true,
})
```

### Storing User ID in Subscription Notes

When creating Razorpay subscriptions, **always** store the HomeyHuts user ID and property count in `notes`:

```typescript
// When creating subscription via Razorpay API
const subscription = await razorpay.subscriptions.create({
  plan_id: 'plan_xxxxx',
  total_count: 12,
  notes: {
    user_id: user._id.toString(), // Critical for webhook handler
    num_properties: String(numProperties),
    plan_name: `${numProperties}_property`,
  },
})
```

---

## 10. Circuit Breaker

Prevents hammering Meta's API when it's down. Opens after 5 consecutive failures, closes after 60 seconds.

```typescript
// src/analytics/circuit-breaker.service.ts
import { Injectable, Logger } from '@nestjs/common'

interface CircuitState {
  failures: number
  lastFailureAt: number
  isOpen: boolean
}

@Injectable()
export class CircuitBreakerService {
  private readonly logger = new Logger(CircuitBreakerService.name)
  private readonly circuits = new Map<string, CircuitState>()

  private readonly FAILURE_THRESHOLD = 5 // Open after 5 failures
  private readonly RECOVERY_MS = 60_000 // Close after 60 seconds

  /**
   * Check if circuit is open (should skip the request).
   */
  isOpen(serviceName: string): boolean {
    const state = this.circuits.get(serviceName)
    if (!state || !state.isOpen) return false

    // Check if recovery period has elapsed
    if (Date.now() - state.lastFailureAt >= this.RECOVERY_MS) {
      this.logger.log(`Circuit ${serviceName}: HALF-OPEN (attempting recovery)`)
      state.isOpen = false
      state.failures = 0
      return false
    }

    return true
  }

  /**
   * Record a successful request — reset failure count.
   */
  recordSuccess(serviceName: string): void {
    const state = this.circuits.get(serviceName)
    if (state) {
      state.failures = 0
      state.isOpen = false
    }
  }

  /**
   * Record a failed request — potentially open the circuit.
   */
  recordFailure(serviceName: string): void {
    let state = this.circuits.get(serviceName)
    if (!state) {
      state = { failures: 0, lastFailureAt: 0, isOpen: false }
      this.circuits.set(serviceName, state)
    }

    state.failures++
    state.lastFailureAt = Date.now()

    if (state.failures >= this.FAILURE_THRESHOLD && !state.isOpen) {
      state.isOpen = true
      this.logger.error(
        `Circuit ${serviceName}: OPEN after ${state.failures} failures. ` +
          `Will retry in ${this.RECOVERY_MS / 1000}s.`,
      )
    }
  }
}
```

---

## 11. Error Handling & Observability

### Logging Rules

| Rule                                    | Rationale                 |
| --------------------------------------- | ------------------------- |
| **Log event_name and event_id**         | Debugging and correlation |
| **NEVER log PII** (email, phone, name)  | DPDP Act compliance       |
| **Log HTTP status codes from Meta/GA4** | Diagnose API issues       |
| **Log processing time**                 | Performance monitoring    |
| **Log circuit breaker state changes**   | Operational awareness     |

### Log Patterns to Monitor

```
# ── Success ──
[MetaCapiService] Meta CAPI OK: Purchase (event_id: evt_xxx, received: 1)
[Ga4MpService] GA4 MP OK: purchase (event_id: evt_xxx)

# ── Failures (alert on these) ──
[MetaCapiService] Meta CAPI FAIL: Purchase — HTTP 400: Invalid parameter
[MetaCapiService] Meta CAPI RETRY FAIL: Purchase — fetch failed (timeout)
[Ga4MpService] GA4 MP FAIL: purchase — fetch failed (timeout)

# ── Circuit breaker ──
[CircuitBreakerService] Circuit meta-capi: OPEN after 5 failures. Will retry in 60s.
[CircuitBreakerService] Circuit meta-capi: HALF-OPEN (attempting recovery)

# ── Warnings ──
[Ga4MpService] GA4 MP: No client_id for "Purchase" — dropping event.
[RazorpayWebhookController] Razorpay webhook signature verification FAILED
```

### Key Metrics

| Metric                               | Target | Alert If |
| ------------------------------------ | ------ | -------- |
| Meta CAPI success rate               | > 99%  | < 95%    |
| GA4 MP success rate                  | > 99%  | < 95%    |
| `/api/analytics/event` response time | < 50ms | > 200ms  |
| Async processing time                | < 5s   | > 10s    |
| Circuit breaker opens per day        | 0      | > 3      |
| Meta Event Match Quality (EMQ)       | >= 7.0 | < 6.0    |
| Razorpay webhook processing time     | < 2s   | > 5s     |

### Optional: Event Audit Log (MongoDB)

If you want to persist events for debugging/audit:

```typescript
// src/analytics/schemas/analytics-event-log.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose'
import { Document } from 'mongoose'

@Schema({ collection: 'analytics_event_logs', timestamps: true })
export class AnalyticsEventLog {
  @Prop({ required: true, index: true }) event_name: string
  @Prop({ required: true, index: true }) event_id: string
  @Prop() event_time: number
  @Prop() source: string // 'frontend_relay' | 'razorpay_webhook'
  @Prop({ type: Object }) params: Record<string, any>
  @Prop() user_external_id: string // NOT raw PII — only external_id
  @Prop({ enum: ['success', 'partial', 'failed'], default: 'pending' })
  status: string
  @Prop() meta_status: string
  @Prop() meta_error: string
  @Prop() ga4_status: string
  @Prop() ga4_error: string
  @Prop() processing_time_ms: number

  // TTL: auto-delete after 30 days
  @Prop({
    type: Date,
    default: Date.now,
    expires: 30 * 24 * 60 * 60,
    index: true,
  })
  createdAt: Date
}

export const AnalyticsEventLogSchema =
  SchemaFactory.createForClass(AnalyticsEventLog)

AnalyticsEventLogSchema.index({ event_name: 1, status: 1, createdAt: -1 })
```

---

## 12. Security

### 1. Razorpay Webhook Signature Validation

Every webhook request must be verified using HMAC SHA-256:

```typescript
const expectedSignature = createHmac('sha256', RAZORPAY_WEBHOOK_SECRET)
  .update(rawBody)
  .digest('hex')

if (expectedSignature !== requestSignature) {
  throw new BadRequestException('Invalid webhook signature')
}
```

### 2. Rate Limiting

Apply rate limiting to the frontend relay endpoint to prevent abuse:

```typescript
@Throttle({ default: { limit: 100, ttl: 60000 } }) // 100 req/min per IP
```

Ensure `@nestjs/throttler` is configured in the app module:

```typescript
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
```

### 3. Event Name Allowlist

The DTO validation rejects any `event_name` not in the allowlist (see `ALLOWED_EVENTS` in Section 5). This prevents injection of arbitrary event names.

### 4. Input Sanitization

- `class-validator` + `whitelist: true` strips unknown properties
- GA4 params are truncated to 40/100 chars (GA4 limits)
- No raw PII is ever logged

### 5. CORS

Ensure the frontend origins are allowed:

```typescript
// main.ts
app.enableCors({
  origin: [
    'https://homeyhuts.com',
    'https://www.homeyhuts.com',
    'https://uat.homeyhuts.com',
    'http://localhost:3000',
  ],
  methods: ['POST'],
  allowedHeaders: ['Content-Type'],
})
```

---

## 13. DPDP Act 2023 Compliance

India's Digital Personal Data Protection Act 2023 applies to HomeyHuts. Key requirements for the analytics relay:

### Data Processing Options

Meta CAPI supports `data_processing_options` for regulatory compliance. Since the frontend already gates on marketing consent (`hasMarketingConsent()`), events only reach the backend when consent is granted:

```typescript
// In MetaCapiService.buildMetaEvent():
data_processing_options: [],           // Empty = full processing (consent granted)
data_processing_options_country: [],
data_processing_options_state: [],
```

If you need to restrict processing (e.g., for users who grant limited consent), use:

```typescript
data_processing_options: ['LDU'],      // Limited Data Use
data_processing_options_country: [0],  // 0 = not specified
data_processing_options_state: [0],
```

### PII Handling

| Principle              | Implementation                                                           |
| ---------------------- | ------------------------------------------------------------------------ |
| **Data minimization**  | Only hash + forward PII fields that are non-empty                        |
| **Purpose limitation** | PII is only used for ad attribution matching — never stored in plaintext |
| **Storage limitation** | Audit logs auto-delete after 30 days (TTL index)                         |
| **Right to erasure**   | If user requests deletion, stop sending events for that user             |
| **Consent basis**      | Frontend checks `hasMarketingConsent()` before calling the relay         |

### Consent Flow

```
User grants marketing consent (cookie banner)
  → Frontend hasMarketingConsent() returns true
  → Frontend calls POST /api/analytics/event
  → Backend hashes PII and forwards to Meta/GA4
  → If consent revoked: frontend stops calling, no server action needed
```

---

## 14. Testing

### 14.1 Manual Test: Frontend Relay

```bash
curl -X POST http://localhost:3001/api/analytics/event \
  -H "Content-Type: application/json" \
  -d '{
    "event_name": "Purchase",
    "event_id": "evt_test_'$(date +%s)'",
    "event_time": '$(date +%s)',
    "event_source_url": "https://homeyhuts.com/booking/confirmation/BK-TEST-001",
    "action_source": "website",
    "params": {
      "value": 8500,
      "currency": "INR",
      "content_ids": ["room_test_123"],
      "content_type": "product",
      "content_name": "Test Property — Goa",
      "content_category": "homestay",
      "content_group": "homestay",
      "transaction_id": "BK-TEST-001",
      "items": [{
        "item_id": "room_test_123",
        "item_name": "Test Property — Goa",
        "price": 8500,
        "quantity": 1,
        "item_category": "homestay"
      }]
    },
    "user_data": {
      "email": "test@homeyhuts.com",
      "phone": "+919876543210",
      "first_name": "Test",
      "last_name": "User",
      "city": "Hyderabad",
      "state": "Telangana",
      "country": "in",
      "external_id": "usr_test_123",
      "fbp": "fb.1.1708012345678.1234567890"
    },
    "ga4_client_id": "1234567890.1708012345"
  }'
```

**Expected**: `HTTP 202` with body `{"status":"accepted"}`

### 14.2 Manual Test: Razorpay Webhook (subscription.charged)

```bash
# Generate HMAC signature for test payload
PAYLOAD='{"entity":"event","event":"subscription.charged","payload":{"subscription":{"entity":{"id":"sub_test123","plan_id":"plan_xxx","status":"active","paid_count":1,"notes":{"user_id":"usr_test_123","num_properties":"1"}}},"payment":{"entity":{"id":"pay_test456","amount":49000,"currency":"INR","status":"captured","method":"upi","email":"test@homeyhuts.com","contact":"9876543210"}}}}'

SIGNATURE=$(echo -n "$PAYLOAD" | openssl dgst -sha256 -hmac "$RAZORPAY_WEBHOOK_SECRET" | awk '{print $2}')

curl -X POST http://localhost:3001/api/webhooks/razorpay \
  -H "Content-Type: application/json" \
  -H "x-razorpay-signature: $SIGNATURE" \
  -d "$PAYLOAD"
```

### 14.3 Verify in Meta Events Manager

1. Go to [Meta Events Manager](https://business.facebook.com/events_manager2)
2. Select Pixel `1049355393495749`
3. **Test Events** tab → look for events with `META_TEST_EVENT_CODE`
4. Verify:
   - Event name: `Purchase`
   - Source: **Server** (or **Browser & Server** if client-side also fired)
   - Event Match Quality: target >= 6.0
   - `event_id` present for deduplication

### 14.4 Verify in GA4

1. Go to [GA4 Admin](https://analytics.google.com) → **Realtime** → **Events**
2. If `GA4_MP_DEBUG=true`, use **DebugView** instead
3. Verify:
   - Event name: `purchase`
   - Parameters: `transaction_id`, `value`, `currency` present
   - `user_id` matches `external_id`

### 14.5 Unit Tests

```typescript
// hash.util.spec.ts
describe('HashUtil', () => {
  it('should SHA-256 hash a lowercase trimmed email', () => {
    const hash = HashUtil.hashIfNeeded('Test@Example.com', 'email')
    expect(hash).toMatch(/^[a-f0-9]{64}$/)
    // Same hash for different casing
    expect(hash).toBe(HashUtil.hashIfNeeded('test@example.com', 'email'))
  })

  it('should NOT double-hash an already-hashed value', () => {
    const preHashed = 'a'.repeat(64)
    expect(HashUtil.hashIfNeeded(preHashed)).toBe(preHashed)
  })

  it('should strip non-digits from phone and prepend 91 for 10-digit', () => {
    const hash1 = HashUtil.hashPhone('+91 98765 43210')
    const hash2 = HashUtil.hashPhone('919876543210')
    const hash3 = HashUtil.hashPhone('9876543210')
    expect(hash1).toBe(hash2)
    expect(hash2).toBe(hash3) // All normalize to 919876543210
  })

  it('should return empty string for falsy input', () => {
    expect(HashUtil.hashIfNeeded('')).toBe('')
    expect(HashUtil.hashPhone('')).toBe('')
  })
})
```

```typescript
// circuit-breaker.service.spec.ts
describe('CircuitBreakerService', () => {
  it('should open after 5 failures', () => {
    const cb = new CircuitBreakerService()
    for (let i = 0; i < 5; i++) cb.recordFailure('test')
    expect(cb.isOpen('test')).toBe(true)
  })

  it('should close after recovery period', () => {
    const cb = new CircuitBreakerService()
    for (let i = 0; i < 5; i++) cb.recordFailure('test')
    // Simulate time passing
    jest.advanceTimersByTime(61_000)
    expect(cb.isOpen('test')).toBe(false)
  })

  it('should reset on success', () => {
    const cb = new CircuitBreakerService()
    for (let i = 0; i < 4; i++) cb.recordFailure('test')
    cb.recordSuccess('test')
    cb.recordFailure('test') // Only 1 failure now
    expect(cb.isOpen('test')).toBe(false)
  })
})
```

---

## 15. Deployment Checklist

### Pre-Deployment

- [ ] **Obtain Meta CAPI access token** from Meta Business Manager (System User, never-expiring token)
- [ ] **Obtain GA4 API secret** from GA4 Admin → Data Streams → Measurement Protocol API secrets
- [ ] **Set all environment variables** (Section 3) in production secrets manager
- [ ] **Configure Razorpay webhooks** in Razorpay Dashboard (Section 9)
- [ ] **Implement `lookupUserData()`** in `RazorpayWebhookController` — inject actual UserService
- [ ] **Ensure `rawBody: true`** is enabled in `NestFactory.create()` for webhook signature verification
- [ ] **Ensure `@nestjs/throttler`** is installed and configured
- [ ] **Store `user_id` and `num_properties`** in Razorpay subscription `notes` at creation time
- [ ] **Add CORS origins** for production frontend URLs

### Testing Phase

- [ ] **Set `META_TEST_EVENT_CODE`** in UAT environment
- [ ] **Set `GA4_MP_DEBUG=true`** in UAT environment
- [ ] Send test events via curl — verify 202 response
- [ ] Verify events appear in Meta Events Manager → Test Events tab
- [ ] Verify events appear in GA4 DebugView
- [ ] Verify Meta Event Match Quality (EMQ) score >= 6.0
- [ ] Test Razorpay webhook signature validation (valid + invalid signatures)
- [ ] Test circuit breaker: simulate Meta API failure, verify circuit opens after 5 failures
- [ ] Test rate limiting: send > 100 requests/min from single IP, verify 429 response
- [ ] Verify no PII appears in application logs

### Production Deployment

- [ ] **Remove `META_TEST_EVENT_CODE`** (leave blank or unset)
- [ ] **Set `GA4_MP_DEBUG=false`** (or leave unset)
- [ ] Deploy backend with new `AnalyticsModule`
- [ ] **Set `NEXT_PUBLIC_ANALYTICS_API_URL`** in frontend environment to the backend URL (e.g., `https://api.homeyhuts.com`)
- [ ] Re-deploy frontend (or trigger env var refresh)
- [ ] Monitor logs for first 24 hours
- [ ] Verify Meta Events Manager shows events with "Server" source
- [ ] Verify GA4 Realtime shows server-side events
- [ ] Check Meta EMQ score after 48 hours (target >= 7.0)

### Post-Deployment Monitoring

- [ ] Set up alerts for Meta CAPI failure rate > 5%
- [ ] Set up alerts for GA4 MP failure rate > 5%
- [ ] Set up alerts for circuit breaker opens (> 3/day)
- [ ] Set up alerts for webhook signature failures
- [ ] Monitor event volume — compare server vs browser event counts
- [ ] Review MongoDB audit logs (if enabled) for failed events
- [ ] Schedule monthly review of Meta EMQ score

---

## Appendix A: Event Mapping Quick Reference

### Frontend Relay Events (deduplicated with client-side)

| Frontend `event_name`  | Meta CAPI Event        | GA4 MP Event            | Dedup?               |
| ---------------------- | ---------------------- | ----------------------- | -------------------- |
| `Purchase`             | `Purchase`             | `purchase`              | Yes — via `event_id` |
| `Lead`                 | `Lead`                 | `generate_lead`         | Yes                  |
| `CompleteRegistration` | `CompleteRegistration` | `sign_up`               | Yes                  |
| `StartTrial`           | `StartTrial`           | `cm_trial_started`      | Yes                  |
| `Subscribe`            | `Subscribe`            | `subscription_purchase` | Yes                  |
| `ViewContent`          | `ViewContent`          | `view_item`             | Yes                  |
| `InitiateCheckout`     | `InitiateCheckout`     | `begin_checkout`        | Yes                  |

### Razorpay Webhook Events (server-only, no dedup needed)

| Razorpay Event           | Meta CAPI Event         | GA4 MP Event                | Value         |
| ------------------------ | ----------------------- | --------------------------- | ------------- |
| `subscription.activated` | `StartTrial`            | `cm_trial_started`          | ₹10           |
| `subscription.charged`   | `Purchase`              | `purchase`                  | Actual amount |
| `subscription.completed` | `SubscriptionCompleted` | —                           | —             |
| `subscription.cancelled` | `SubscriptionCancelled` | `cm_subscription_cancelled` | —             |
| `subscription.pending`   | —                       | `cm_payment_retry_pending`  | —             |
| `order.paid`             | `Purchase`              | `purchase`                  | Actual amount |

---

## Appendix B: Deduplication Strategy

Meta deduplicates events received within **48 hours** that share the same `event_name` + `event_id`.

```
Browser: fbq('track', 'Purchase', {...}, { eventID: 'evt_abc123' })
Server:  POST /api/analytics/event → { event_id: 'evt_abc123', event_name: 'Purchase' }

Meta receives both → matches event_id → counts as 1 Purchase
Events Manager shows source: "Browser & Server"
```

**Rules**:

1. Frontend generates the `event_id` (UUID or deterministic from transaction_id)
2. Same `event_id` is passed to both `fbq()` and `sendServerEvent()`
3. Backend preserves `event_id` exactly as received — never modifies it
4. Razorpay webhook events generate their OWN `event_id` — they have no client-side counterpart

---

## Appendix C: Frontend Environment Variable

Once the backend is deployed and the endpoint is live, the frontend team must set:

```bash
# Frontend .env (Next.js)
NEXT_PUBLIC_ANALYTICS_API_URL=https://api.homeyhuts.com
```

Currently this is **EMPTY** in all environments, which means `serverAnalytics.ts` exits early at line 157:

```typescript
const apiUrl = process.env.NEXT_PUBLIC_ANALYTICS_API_URL
if (!apiUrl) return // ← This is why CAPI is non-functional
```

**Action**: After backend deployment, set this env var and re-deploy the frontend.
