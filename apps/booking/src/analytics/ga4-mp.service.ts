import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnalyticsEventDto } from './dto/analytics-event.dto';

interface Ga4MpEvent {
  name: string;
  params: Record<string, unknown>;
}

interface Ga4MpPayload {
  client_id: string;
  user_id?: string;
  events: Ga4MpEvent[];
}

@Injectable()
export class Ga4MpService {
  private readonly logger = new Logger(Ga4MpService.name);
  private readonly measurementId: string;
  private readonly apiSecret: string;
  private readonly debug: boolean;
  private readonly isConfigured: boolean;

  constructor(private readonly config: ConfigService) {
    this.measurementId = this.config.get<string>('GA4_MEASUREMENT_ID', '');
    this.apiSecret = this.config.get<string>('GA4_API_SECRET', '');
    this.debug = this.config.get<string>('GA4_MP_DEBUG', 'false') === 'true';
    this.isConfigured = !!(this.measurementId && this.apiSecret);

    if (!this.isConfigured) {
      this.logger.warn(
        'GA4 MP is NOT configured — missing GA4_MEASUREMENT_ID or GA4_API_SECRET. ' +
          'Events will be skipped until env vars are set.',
      );
    }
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
    if (!this.isConfigured) {
      this.logger.debug(`GA4 MP skipped (not configured): ${dto.event_name}`);
      return;
    }

    // client_id is REQUIRED
    const clientId = dto.ga4_client_id;
    if (!clientId) {
      this.logger.warn(
        `GA4 MP: No client_id for "${dto.event_name}" — dropping event. ` +
          `GA4 MP requires client_id for session attribution.`,
      );
      return;
    }

    const ga4Event = this.buildGa4Event(dto);

    const payload: Ga4MpPayload = {
      client_id: clientId,
      events: [ga4Event],
    };

    // Include user_id for cross-device tracking
    if (dto.user_data?.external_id) {
      payload.user_id = dto.user_data.external_id;
    }

    const baseUrl = this.debug
      ? 'https://www.google-analytics.com/debug/mp/collect'
      : 'https://www.google-analytics.com/mp/collect';

    const url = `${baseUrl}?measurement_id=${this.measurementId}&api_secret=${this.apiSecret}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });

      if (this.debug) {
        const debugResult = await response.json();
        if (debugResult.validationMessages?.length > 0) {
          this.logger.warn(
            `GA4 MP validation errors for "${dto.event_name}": ` +
              JSON.stringify(debugResult.validationMessages),
          );
        } else {
          this.logger.debug(`GA4 MP debug OK: ${dto.event_name}`);
        }
      } else {
        if (response.status === 204) {
          this.logger.log(
            `GA4 MP OK: ${ga4Event.name} (event_id: ${dto.event_id})`,
          );
        } else {
          this.logger.error(
            `GA4 MP unexpected status ${response.status} for "${dto.event_name}"`,
          );
        }
      }
    } catch (error) {
      this.logger.error(`GA4 MP FAIL: ${dto.event_name} — ${error.message}`);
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
    const eventName = this.mapEventName(dto.event_name);
    const params: Record<string, unknown> = { ...(dto.params || {}) };

    // Add session_id if available
    if (dto.ga4_session_id) {
      params.session_id = dto.ga4_session_id;
    }

    // Add gclid for Google Ads attribution
    if (dto.user_data?.gclid) {
      params.gclid = dto.user_data.gclid;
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
        };

      case 'generate_lead':
        return {
          name: 'generate_lead',
          params: {
            value: params.value || 0,
            currency: params.currency || 'INR',
            ...(params.lead_source && { lead_source: params.lead_source }),
            ...(dto.ga4_session_id && { session_id: dto.ga4_session_id }),
          },
        };

      case 'cm_trial_started':
        return {
          name: 'cm_trial_started',
          params: {
            value: params.value || 10,
            currency: 'INR',
            num_properties: params.num_properties,
            subscription_value: params.subscription_value,
            predicted_ltv: params.predicted_ltv,
            trial_duration_days: params.trial_duration_days || 14,
            ...(dto.ga4_session_id && { session_id: dto.ga4_session_id }),
          },
        };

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
        };

      default:
        return {
          name: this.sanitizeEventName(eventName),
          params: this.sanitizeParams(params),
        };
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
      AddToWishlist: 'add_to_wishlist',
      AddToCart: 'add_to_cart',
      Search: 'search',
      Schedule: 'schedule',
      // Custom events pass through
      cm_trial_started: 'cm_trial_started',
      cm_subscription_purchase: 'purchase',
      SubscriptionCompleted: 'cm_subscription_completed',
      SubscriptionCancelled: 'cm_subscription_cancelled',
      SubmitHostingLead: 'submit_hosting_lead',
      HostRegistrationStarted: 'host_registration_started',
      GuestDetailsSubmitted: 'guest_details_submitted',
      AbandonCheckout: 'abandon_checkout',
      HostDirectBooking: 'click_book_with_host',
      ManagedServicePageView: 'view_managed_service',
    };

    return mapping[name] || name.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  }

  /**
   * Sanitize items array for GA4 (max 200 items).
   */
  private sanitizeItems(items: unknown): unknown[] {
    if (!items || !Array.isArray(items)) return [];
    return items.slice(0, 200).map((item: any, index: number) => ({
      item_id: item.item_id || item.id || `item_${index}`,
      item_name: item.item_name || item.name || 'Unknown',
      price: item.price || item.value || 0,
      quantity: item.quantity || 1,
      ...(item.item_category && { item_category: item.item_category }),
      ...(item.item_brand && { item_brand: item.item_brand }),
      index,
    }));
  }

  /**
   * Sanitize event name: alphanumeric + underscores, max 40 chars.
   */
  private sanitizeEventName(name: string): string {
    return name
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/^[0-9]/, '_$&')
      .slice(0, 40);
  }

  /**
   * Sanitize params: max 25 params, keys max 40 chars, strings max 100 chars.
   */
  private sanitizeParams(
    params: Record<string, unknown>,
  ): Record<string, unknown> {
    const sanitized: Record<string, unknown> = {};
    const entries = Object.entries(params).slice(0, 25);

    for (const [key, value] of entries) {
      const safeKey = key.slice(0, 40);
      sanitized[safeKey] =
        typeof value === 'string' ? value.slice(0, 100) : value;
    }

    return sanitized;
  }
}
