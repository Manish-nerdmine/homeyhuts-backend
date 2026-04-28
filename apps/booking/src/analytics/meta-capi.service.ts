import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HashUtil } from './utils/hash.util';
import { CircuitBreakerService } from './circuit-breaker.service';
import { AnalyticsEventDto } from './dto/analytics-event.dto';
import {
  MetaEvent,
  MetaUserData,
  MetaCapiRequestBody,
  MetaCapiResponse,
} from './interfaces/meta-capi.interfaces';

/**
 * Allowlist of safe fields for Meta CAPI custom_data.
 *
 * Only these keys from dto.params are forwarded to Meta. This prevents
 * PII, page URLs, referrers, and arbitrary fields from leaking into
 * Meta's custom_data. If a new field needs to reach Meta, it must be
 * explicitly added to this set.
 */
const META_CUSTOM_DATA_ALLOWLIST = new Set([
  'value',
  'currency',
  'content_name',
  'content_category',
  'content_type',
  'content_ids',
  'contents',
  'num_items',
  'order_id',
  'transaction_id',
  'checkin_date',
  'checkout_date',
  'num_guests',
  'stay_duration',
  'coupon',
  'payment_method',
  'content_group',
  'content_tags',
  'search_string',
  'status',
  'predicted_ltv',
  'subscription_id',
  'num_nights',
]);

@Injectable()
export class MetaCapiService {
  private readonly logger = new Logger(MetaCapiService.name);
  private readonly pixelId: string;
  private readonly accessToken: string;
  private readonly apiVersion = 'v20.0';
  private readonly testEventCode?: string;
  private readonly isConfigured: boolean;

  constructor(
    private readonly config: ConfigService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {
    this.pixelId = this.config.get<string>('META_PIXEL_ID', '');
    this.accessToken = this.config.get<string>('META_CAPI_ACCESS_TOKEN', '');
    this.testEventCode = this.config.get<string>('META_TEST_EVENT_CODE');
    this.isConfigured = !!(this.pixelId && this.accessToken);

    if (!this.isConfigured) {
      this.logger.warn(
        'Meta CAPI is NOT configured — missing META_PIXEL_ID or META_CAPI_ACCESS_TOKEN. ' +
          'Events will be skipped until env vars are set.',
      );
    }
  }

  /**
   * Send event to Meta Conversions API.
   *
   * Steps:
   * 1. Check configuration & circuit breaker
   * 2. Map DTO to Meta event format
   * 3. Hash all PII fields with SHA-256
   * 4. POST to Graph API
   * 5. Retry once on failure after 1s delay
   */
  async sendEvent(dto: AnalyticsEventDto, clientIp?: string): Promise<void> {
    if (!this.isConfigured) {
      this.logger.debug(`Meta CAPI skipped (not configured): ${dto.event_name}`);
      return;
    }

    // Circuit breaker check
    if (this.circuitBreaker.isOpen('meta-capi')) {
      this.logger.warn(`Meta CAPI circuit OPEN — skipping ${dto.event_name}`);
      return;
    }

    const url = `https://graph.facebook.com/${this.apiVersion}/${this.pixelId}/events`;
    const event = this.buildMetaEvent(dto, clientIp);

    const body: MetaCapiRequestBody = {
      data: [event],
      access_token: this.accessToken,
    };

    if (this.testEventCode) {
      body.test_event_code = this.testEventCode;
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });

      const result: MetaCapiResponse = await response.json();

      if (!response.ok) {
        throw new Error(
          `HTTP ${response.status}: ${(result as any).error?.message || response.statusText}`,
        );
      }

      this.circuitBreaker.recordSuccess('meta-capi');
      this.logger.log(
        `Meta CAPI OK: ${dto.event_name} ` +
          `(event_id: ${dto.event_id}, received: ${result.events_received})`,
      );
    } catch (error) {
      this.circuitBreaker.recordFailure('meta-capi');
      this.logger.error(`Meta CAPI FAIL: ${dto.event_name} — ${error.message}`);

      // Retry once after 1s — only if circuit is still closed
      if (!this.circuitBreaker.isOpen('meta-capi')) {
        await this.retryOnce(url, event, dto);
      }
    }
  }

  private async retryOnce(url: string, event: MetaEvent, dto: AnalyticsEventDto): Promise<void> {
    await new Promise((r) => setTimeout(r, 1000));

    try {
      const body: MetaCapiRequestBody = {
        data: [event],
        access_token: this.accessToken,
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        this.circuitBreaker.recordSuccess('meta-capi');
        this.logger.log(`Meta CAPI RETRY OK: ${dto.event_name} (event_id: ${dto.event_id})`);
      } else {
        const result = await response.json();
        this.circuitBreaker.recordFailure('meta-capi');
        this.logger.error(
          `Meta CAPI RETRY FAIL: HTTP ${response.status} — ` +
            `${(result as any).error?.message || 'Unknown'}`,
        );
      }
    } catch (error) {
      this.circuitBreaker.recordFailure('meta-capi');
      this.logger.error(`Meta CAPI RETRY FAIL: ${dto.event_name} — ${error.message}`);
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
    const userData: MetaUserData = {};

    if (dto.user_data) {
      const ud = dto.user_data;

      // Hash PII fields (skip if already hashed)
      if (ud.email) userData.em = [HashUtil.hashIfNeeded(ud.email, 'email')];
      if (ud.phone) userData.ph = [HashUtil.hashPhone(ud.phone)];
      if (ud.first_name) userData.fn = [HashUtil.hashIfNeeded(ud.first_name)];
      if (ud.last_name) userData.ln = [HashUtil.hashIfNeeded(ud.last_name)];
      if (ud.city) userData.ct = [HashUtil.hashIfNeeded(ud.city)];
      if (ud.state) userData.st = [HashUtil.hashIfNeeded(ud.state)];
      if (ud.zip) userData.zp = [HashUtil.hashIfNeeded(ud.zip)];

      // NOT hashed
      if (ud.country) userData.country = [ud.country.toLowerCase()];
      if (ud.external_id) userData.external_id = [ud.external_id];
      if (ud.fbp) userData.fbp = ud.fbp;
      if (ud.fbc) userData.fbc = ud.fbc;
      if (ud.client_user_agent) userData.client_user_agent = ud.client_user_agent;
      if (clientIp) userData.client_ip_address = clientIp;
    }

    // Map event name to Meta standard
    const eventName = this.mapEventName(dto.event_name);

    // Build custom_data from allowlisted fields only
    const customData: Record<string, unknown> = {};
    if (dto.params) {
      for (const key of Object.keys(dto.params)) {
        if (META_CUSTOM_DATA_ALLOWLIST.has(key)) {
          customData[key] = dto.params[key];
        }
      }
    }

    // Convert GA4-format items[] to Meta contents[] if present
    if (dto.params?.items && Array.isArray(dto.params.items)) {
      customData.contents = (dto.params.items as any[]).map((item) => ({
        id: item.item_id || item.id || String(item.property_id || ''),
        quantity: item.quantity || 1,
        item_price: item.price || item.value || 0,
        ...(item.item_name && { title: item.item_name }),
      }));
      customData.content_type = dto.params.content_type || 'product';
      customData.num_items = (dto.params.items as any[]).length;
      delete customData.items;
    }

    return {
      event_name: eventName,
      event_id: dto.event_id,
      event_time: dto.event_time,
      user_data: userData,
      custom_data: customData,
      event_source_url: dto.event_source_url,
      action_source: 'website',
      // DPDP Act 2023 compliance
      data_processing_options: [],
      data_processing_options_country: [],
      data_processing_options_state: [],
    };
  }

  /**
   * Map internal/GA4 event names to Meta standard event names.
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
      // Custom CM events → Meta standard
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
      AddToWishlist: 'AddToWishlist',
      Schedule: 'Schedule',
      SubmitHostingLead: 'SubmitHostingLead',
      HostRegistrationStarted: 'HostRegistrationStarted',
      GuestDetailsSubmitted: 'GuestDetailsSubmitted',
      AbandonCheckout: 'AbandonCheckout',
      HostDirectBooking: 'HostDirectBooking',
      ManagedServicePageView: 'ManagedServicePageView',
    };

    return mapping[name] || name;
  }
}
