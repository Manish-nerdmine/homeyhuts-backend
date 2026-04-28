import 'reflect-metadata';

jest.mock('@app/common', () => ({
  calculateCenterLocation: jest.fn(),
}));

jest.mock('../adminFeesAndTax/adminFeesAndTax.service', () => ({
  AdminFeesAndTaxService: class {},
}));

jest.mock('../property/property.service', () => ({
  PropertyService: class {},
}));

jest.mock('../property/property.repository', () => ({
  PropertyRepository: class {},
}));

jest.mock('../propertyAddress/propertyAddress.repository', () => ({
  PropertyAddressRepository: class {},
}));

import { PropertySearchService } from './propertySearch.service';

describe('PropertySearchService homepage V6 hot price filter', () => {
  const createService = ({ failOnModelAccess = false } = {}) => {
    const aggregate = jest.fn().mockResolvedValue([{ metaData: [], records: [] }]);
    const adminFeesAndTaxService = {
      getAdminFeesAndTax: jest.fn().mockResolvedValue({
        amount: 0,
        lesserGst: 5,
        greaterGst: 18,
      }),
    };

    const propertyRepository: any = { aggregate };
    if (failOnModelAccess) {
      Object.defineProperty(propertyRepository, 'model', {
        get() {
          throw new Error('model should not be used');
        },
      });
    }

    return {
      aggregate,
      service: new PropertySearchService(
        {} as any,
        adminFeesAndTaxService as any,
        {} as any,
        propertyRepository,
      ),
    };
  };

  it('filters hot price results after computing the displayed instant discount', async () => {
    const { aggregate, service } = createService({ failOnModelAccess: true });

    await service.propertyListHomePageV6Optimized({
      page: 1,
      pageSize: 48,
      propertyUnique: 'featured',
      hotPrice: 'instantDiscount',
    } as any);

    const pipeline = aggregate.mock.calls[0][0] as any[];
    const hotPriceMatchIndex = pipeline.findIndex(
      (stage) => stage.$match && stage.$match.hotPrice === true,
    );
    const facetIndex = pipeline.findIndex((stage) => stage.$facet);

    expect(hotPriceMatchIndex).toBeGreaterThan(2);
    expect(facetIndex).toBeGreaterThan(hotPriceMatchIndex);
    expect(pipeline[facetIndex].$facet).toEqual({
      metaData: [{ $count: 'total' }],
      records: [{ $skip: 0 }, { $limit: 48 }],
    });
  });

  it('derives response hotPrice from the applied instant-discount flag', async () => {
    const { aggregate, service } = createService();

    await service.propertyListHomePageV6Optimized({
      page: 1,
      pageSize: 20,
      hotPrice: 'instantDiscount',
    } as any);

    const pipeline = aggregate.mock.calls[0][0] as any[];
    const hotPriceStage = pipeline.find((stage) => stage.$addFields?.hotPrice);

    expect(hotPriceStage.$addFields.hotPrice).toEqual({
      $ifNull: ['$_isInstantDiscountApplied', false],
    });
  });

  it('keeps pagination before expensive computations when hot price is not requested', async () => {
    const { aggregate, service } = createService();

    await service.propertyListHomePageV6Optimized({
      page: 2,
      pageSize: 20,
    } as any);

    const pipeline = aggregate.mock.calls[0][0] as any[];
    const facet = pipeline.find((stage) => stage.$facet);

    expect(pipeline.some((stage) => stage.$match?.hotPrice === true)).toBe(false);
    expect(facet.$facet.records[0]).toEqual({ $skip: 20 });
    expect(facet.$facet.records[1]).toEqual({ $limit: 20 });
  });
});
