import { ConfigService } from '@nestjs/config';
import { CircuitBreakerService } from './circuit-breaker.service';
import { MetaCapiService } from './meta-capi.service';

describe('MetaCapiService', () => {
  const createService = () => {
    const config = {
      get: jest.fn((key: string, defaultValue?: string) => {
        const values: Record<string, string> = {
          META_PIXEL_ID: 'pixel-id',
          META_CAPI_ACCESS_TOKEN: 'access-token',
          META_TEST_EVENT_CODE: '',
        };

        return values[key] ?? defaultValue ?? '';
      }),
    } as unknown as ConfigService;

    return new MetaCapiService(config, new CircuitBreakerService());
  };

  it.each([
    'InitiateCheckout',
    'AddPaymentInfo',
    'ViewContent',
    'AddToWishlist',
    'Schedule',
    'SubmitHostingLead',
    'HostRegistrationStarted',
    'GuestDetailsSubmitted',
    'AbandonCheckout',
    'HostDirectBooking',
    'ManagedServicePageView',
  ])('preserves %s for Meta relay', (eventName) => {
    const service = createService();
    const metaEvent = (service as any).buildMetaEvent({
      event_name: eventName,
      event_id: 'evt_test_123',
      event_time: 1_770_000_000,
      action_source: 'website',
      params: {},
      user_data: {},
    });

    expect(metaEvent.event_name).toBe(eventName);
  });

  describe('custom_data allowlisting', () => {
    it('preserves safe commerce fields in custom_data', () => {
      const service = createService();
      const metaEvent = (service as any).buildMetaEvent({
        event_name: 'Purchase',
        event_id: 'evt_test_safe',
        event_time: 1_770_000_000,
        action_source: 'website',
        params: {
          value: 5000,
          currency: 'INR',
          content_name: 'Beach Villa',
          content_category: 'booking',
          content_type: 'product',
          content_ids: ['42'],
          num_items: 1,
          order_id: 'order_123',
          checkin_date: '2026-04-20',
          checkout_date: '2026-04-22',
          num_guests: 4,
          stay_duration: 2,
          coupon: 'SUMMER10',
          payment_method: 'upi',
          content_group: 'homestay',
        },
        user_data: {},
      });

      expect(metaEvent.custom_data).toEqual(
        expect.objectContaining({
          value: 5000,
          currency: 'INR',
          content_name: 'Beach Villa',
          content_category: 'booking',
          content_type: 'product',
          content_ids: ['42'],
          num_items: 1,
          order_id: 'order_123',
          checkin_date: '2026-04-20',
          checkout_date: '2026-04-22',
          num_guests: 4,
          stay_duration: 2,
          coupon: 'SUMMER10',
          payment_method: 'upi',
          content_group: 'homestay',
        }),
      );
    });

    it('excludes raw PII and contact fields from custom_data', () => {
      const service = createService();
      const metaEvent = (service as any).buildMetaEvent({
        event_name: 'Lead',
        event_id: 'evt_test_pii',
        event_time: 1_770_000_000,
        action_source: 'website',
        params: {
          value: 1000,
          currency: 'INR',
          email: 'user@example.com',
          phone: '+919876543210',
          name: 'John Doe',
          first_name: 'John',
          last_name: 'Doe',
          page_location: '/contactus?ref=email',
          page_referrer: 'https://google.com',
          pageLocation: '/contactus',
          contactInfo: { name: 'John', email: 'john@example.com' },
        },
        user_data: {},
      });

      expect(metaEvent.custom_data).toEqual(
        expect.not.objectContaining({
          email: expect.anything(),
          phone: expect.anything(),
          name: expect.anything(),
          first_name: expect.anything(),
          last_name: expect.anything(),
          page_location: expect.anything(),
          page_referrer: expect.anything(),
          pageLocation: expect.anything(),
          contactInfo: expect.anything(),
        }),
      );

      // Safe fields should still be present
      expect(metaEvent.custom_data.value).toBe(1000);
      expect(metaEvent.custom_data.currency).toBe('INR');
    });

    it('excludes unknown/arbitrary fields from custom_data', () => {
      const service = createService();
      const metaEvent = (service as any).buildMetaEvent({
        event_name: 'Purchase',
        event_id: 'evt_test_unknown',
        event_time: 1_770_000_000,
        action_source: 'website',
        params: {
          value: 3000,
          currency: 'INR',
          some_random_field: 'should be excluded',
          internal_debug_data: { foo: 'bar' },
          userAgent: 'Mozilla/5.0',
        },
        user_data: {},
      });

      expect(metaEvent.custom_data).not.toHaveProperty('some_random_field');
      expect(metaEvent.custom_data).not.toHaveProperty('internal_debug_data');
      expect(metaEvent.custom_data).not.toHaveProperty('userAgent');
      expect(metaEvent.custom_data.value).toBe(3000);
    });

    it('still converts GA4 items[] to Meta contents[] format', () => {
      const service = createService();
      const metaEvent = (service as any).buildMetaEvent({
        event_name: 'Purchase',
        event_id: 'evt_test_items',
        event_time: 1_770_000_000,
        action_source: 'website',
        params: {
          value: 5000,
          currency: 'INR',
          items: [
            { item_id: 'prop-42', quantity: 1, price: 5000, item_name: 'Villa' },
          ],
        },
        user_data: {},
      });

      expect(metaEvent.custom_data.contents).toEqual([
        expect.objectContaining({ id: 'prop-42', quantity: 1, item_price: 5000 }),
      ]);
      expect(metaEvent.custom_data.content_type).toBe('product');
      expect(metaEvent.custom_data.num_items).toBe(1);
      expect(metaEvent.custom_data).not.toHaveProperty('items');
    });
  });
});
