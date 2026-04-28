import { AnalyticsEventService } from './analytics-event.service';

describe('AnalyticsEventService', () => {
  const buildDto = (event_name: string) => ({
    event_name,
    event_id: 'evt_test_123',
    event_time: 1_770_000_000,
    action_source: 'website' as const,
    params: {},
    user_data: {},
  });

  const createService = () => {
    const metaCapiService = {
      sendEvent: jest.fn().mockResolvedValue(undefined),
    };
    const ga4MpService = {
      sendEvent: jest.fn().mockResolvedValue(undefined),
    };

    const service = new AnalyticsEventService(
      metaCapiService as any,
      ga4MpService as any,
    );

    return { service, metaCapiService, ga4MpService };
  };

  it.each(['InitiateCheckout', 'AddPaymentInfo'])(
    'relays %s to Meta only',
    async (eventName) => {
      const { service, metaCapiService, ga4MpService } = createService();
      const dto = buildDto(eventName);

      await service.send(dto as any);

      expect(metaCapiService.sendEvent).toHaveBeenCalledWith(dto, undefined);
      expect(ga4MpService.sendEvent).not.toHaveBeenCalled();
    },
  );

  it('continues to fan out non-checkout events to Meta and GA4', async () => {
    const { service, metaCapiService, ga4MpService } = createService();
    const dto = buildDto('ViewContent');

    await service.send(dto as any);

    expect(metaCapiService.sendEvent).toHaveBeenCalledWith(dto, undefined);
    expect(ga4MpService.sendEvent).toHaveBeenCalledWith(dto);
  });
});
