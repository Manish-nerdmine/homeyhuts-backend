import 'reflect-metadata';
import { validateSync } from 'class-validator';
import { AnalyticsEventDto } from './analytics-event.dto';

describe('AnalyticsEventDto', () => {
  const buildDto = (event_name: string): AnalyticsEventDto =>
    Object.assign(new AnalyticsEventDto(), {
      event_name,
      event_id: 'evt_test_123',
      event_time: 1_770_000_000,
      event_source_url: 'https://www.homeyhuts.com/test',
      action_source: 'website',
      params: {},
      user_data: {},
    });

  it.each([
    'InitiateCheckout',
    'AddPaymentInfo',
    'ViewContent',
    'AddToWishlist',
    'SubmitHostingLead',
    'HostRegistrationStarted',
    'GuestDetailsSubmitted',
    'AbandonCheckout',
    'HostDirectBooking',
    'ManagedServicePageView',
  ])('accepts %s as a valid event name', (eventName) => {
    const errors = validateSync(buildDto(eventName));

    expect(errors).toHaveLength(0);
  });
});
