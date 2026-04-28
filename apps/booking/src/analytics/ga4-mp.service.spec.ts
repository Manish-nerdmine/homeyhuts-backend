import { ConfigService } from '@nestjs/config';
import { Ga4MpService } from './ga4-mp.service';

describe('Ga4MpService', () => {
  const createService = () => {
    const config = {
      get: jest.fn((key: string, defaultValue?: string) => {
        const values: Record<string, string> = {
          GA4_MEASUREMENT_ID: 'G-TEST1234',
          GA4_API_SECRET: 'secret',
          GA4_MP_DEBUG: 'false',
        };

        return values[key] ?? defaultValue ?? '';
      }),
    } as unknown as ConfigService;

    return new Ga4MpService(config);
  };

  it.each([
    ['InitiateCheckout', 'begin_checkout'],
    ['AddPaymentInfo', 'add_payment_info'],
    ['ViewContent', 'view_item'],
    ['AddToWishlist', 'add_to_wishlist'],
    ['Schedule', 'schedule'],
    ['SubmitHostingLead', 'submit_hosting_lead'],
    ['HostRegistrationStarted', 'host_registration_started'],
    ['GuestDetailsSubmitted', 'guest_details_submitted'],
    ['AbandonCheckout', 'abandon_checkout'],
    ['HostDirectBooking', 'click_book_with_host'],
    ['ManagedServicePageView', 'view_managed_service'],
  ])('maps %s to %s for GA4', (eventName, expectedGa4Name) => {
    const service = createService();
    const ga4Event = (service as any).buildGa4Event({
      event_name: eventName,
      event_id: 'evt_test_123',
      event_time: 1_770_000_000,
      action_source: 'website',
      params: {},
      user_data: {},
    });

    expect(ga4Event.name).toBe(expectedGa4Name);
  });
});
