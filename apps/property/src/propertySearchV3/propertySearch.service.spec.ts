import 'reflect-metadata';
import { Types } from 'mongoose';
import { PropertySearchDto } from './dto';
import {
  calculateProportionalExpansion,
  getCenteredBoundsContainingBounds,
  getFittedBoundsFromProperties,
} from './propertySearch.utils';

jest.mock('@app/common', () => ({
  calculateCenterLocation: jest.fn((bounds) => ({
    lat: (Number(bounds.neLat) + Number(bounds.swLat)) / 2,
    lng: (Number(bounds.neLng) + Number(bounds.swLng)) / 2,
  })),
  propertyMasterSettingIDS: {},
}));

jest.mock('../adminFeesAndTax/adminFeesAndTax.service', () => ({
  AdminFeesAndTaxService: class {},
}));

jest.mock('../property/property.repository', () => ({
  PropertyRepository: class {},
}));

jest.mock('../propertyAddress/propertyAddress.repository', () => ({
  PropertyAddressRepository: class {},
}));

import { PropertySearchService } from './propertySearch.service';

describe('PropertySearchService', () => {
  const createSearchDto = (overrides: Partial<PropertySearchDto> = {}): PropertySearchDto =>
    Object.assign(new PropertySearchDto(), {
      page: 1,
      pageSize: 16,
      searchType: 'autocomplete',
      placeType: 'postal_code',
      neLat: 18.6,
      neLng: 73.9,
      swLat: 18.5,
      swLng: 73.8,
      ...overrides,
    });

  const createPropertyResult = (geoLocation: [number, number]) => ({
    distance: 1,
    propertyAddress: {
      geoLocation,
    },
  });

  const executeSearchAndGetSortStage = async (overrides: Partial<PropertySearchDto> = {}) => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);

    jest.spyOn(service as any, 'formatSearchResults').mockReturnValue({ data: [] });
    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });

    const executeAggregation = jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
      {
        data: [createPropertyResult([73.85, 18.55])],
        totalCount: 1,
        totalPages: 1,
      },
    ]);

    await service.propertySearchV3(createSearchDto(overrides), new Types.ObjectId());

    const pipeline = executeAggregation.mock.calls[0][0] as any[];
    return pipeline.find((stage) => stage.$sort)?.$sort;
  };

  const originalBounds = {
    swLat: 18.5,
    swLng: 73.8,
    neLat: 18.6,
    neLng: 73.9,
  };

  const expectBoundsToMatch = (
    actualBounds: {
      swLat: number;
      swLng: number;
      neLat: number;
      neLng: number;
    },
    expectedBounds: {
      swLat: number;
      swLng: number;
      neLat: number;
      neLng: number;
    },
  ) => {
    expect(actualBounds.swLat).toBeCloseTo(expectedBounds.swLat);
    expect(actualBounds.swLng).toBeCloseTo(expectedBounds.swLng);
    expect(actualBounds.neLat).toBeCloseTo(expectedBounds.neLat);
    expect(actualBounds.neLng).toBeCloseTo(expectedBounds.neLng);
  };

  // Pre-compute expected proportional expansion values for the default postal_code bounds
  const postalCodeExpansion = calculateProportionalExpansion(originalBounds, 'postal_code');

  const getExpectedFittedBounds = (properties: any[]) =>
    getFittedBoundsFromProperties(properties)?.bounds;

  const getExpectedCityCenteredBounds = (properties: any[]) =>
    getCenteredBoundsContainingBounds({
      bounds: getExpectedFittedBounds(properties)!,
      center: {
        lat: (originalBounds.swLat + originalBounds.neLat) / 2,
        lng: (originalBounds.swLng + originalBounds.neLng) / 2,
      },
    }).bounds;

  it('uses totalPrice as the primary descending sort key for highToLow searches', async () => {
    const sortStage = await executeSearchAndGetSortStage({ sortBy: 'highToLow' });

    expect(sortStage.totalPrice).toBe(-1);
    expect(Object.keys(sortStage)[0]).toBe('totalPrice');
    expect(Object.keys(sortStage).filter((key) => key === 'totalPrice')).toHaveLength(1);
  });

  it('uses totalPrice as the primary ascending sort key for lowToHigh searches', async () => {
    const sortStage = await executeSearchAndGetSortStage({ sortBy: 'lowToHigh' });

    expect(sortStage.totalPrice).toBe(1);
    expect(Object.keys(sortStage)[0]).toBe('totalPrice');
    expect(Object.keys(sortStage).filter((key) => key === 'totalPrice')).toHaveLength(1);
  });

  it('keeps the default V3 sort key order when no explicit price sort is requested', async () => {
    const sortStage = await executeSearchAndGetSortStage();

    expect(Object.keys(sortStage)).toEqual([
      'serviceSortOrder',
      'isChannelManagerActive',
      'distance',
      'hotPrice',
      'totalPrice',
      'totalDiscountAmount',
      'uniqueFeatureCount',
      'propertyViewCount',
      'createdAt',
    ]);
    expect(sortStage).toEqual({
      serviceSortOrder: 1,
      isChannelManagerActive: -1,
      distance: 1,
      hotPrice: -1,
      totalPrice: 1,
      totalDiscountAmount: -1,
      uniqueFeatureCount: -1,
      propertyViewCount: -1,
      createdAt: -1,
    });
  });

  it('auto-expands step-0 city results onto fitted pin bounds even when all results are inside the original bounds', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });
    const { initialRadiusKm } = (service as any).getExpansionRules('city', originalBounds);
    const hiddenExpandedBounds = (service as any).expandBoundsByKm(originalBounds, initialRadiusKm);

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
      {
        data: [createPropertyResult([73.85, 18.55])],
        totalCount: 1,
        totalPages: 1,
      },
    ]);

    await service.propertySearchV3(createSearchDto({ placeType: 'city' }), new Types.ObjectId());

    const args = formatSearchResults.mock.calls[0][0] as any;

    expect(args.isFallback).toBe(false);
    expect(args.expansionKm).toBeUndefined();
    expect(args.autoExpandMap).toBe(true);
    expect(args.hasOutsideResults).toBe(false);
    expect(args.insideResultCount).toBe(1);
    expect(args.outsideResultCount).toBe(0);
    expect(args.originalBounds).toEqual(originalBounds);
    expectBoundsToMatch(args.mapBounds.bounds, getExpectedCityCenteredBounds(args.properties.data));
    expect(args.mapBounds.bounds).toEqual(args.suggestedBounds);
    expect(args.mapCenter).toEqual({ lat: 18.55, lng: 73.85 });
    expect(args.suggestedMapCenter).toEqual(args.mapCenter);
    expect(args.properties.data[0].isWithinOriginalBounds).toBe(true);
    expect(args.propertySearchDto).toEqual(expect.objectContaining(hiddenExpandedBounds));
  });

  it('auto-expands mixed step-0 city results onto fitted pin bounds and returns all results immediately', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
      {
        data: [createPropertyResult([73.85, 18.55]), createPropertyResult([74.05, 18.55])],
        totalCount: 2,
        totalPages: 1,
      },
    ]);

    await service.propertySearchV3(createSearchDto({ placeType: 'city' }), new Types.ObjectId());

    const args = formatSearchResults.mock.calls[0][0] as any;

    expect(args.isFallback).toBe(false);
    expect(args.autoExpandMap).toBe(true);
    expect(args.hasOutsideResults).toBe(true);
    expect(args.insideResultCount).toBe(1);
    expect(args.outsideResultCount).toBe(1);
    expect(args.originalBounds).toEqual(originalBounds);
    expectBoundsToMatch(args.mapBounds.bounds, getExpectedCityCenteredBounds(args.properties.data));
    expect(args.mapBounds.bounds).toEqual(args.suggestedBounds);
    expect(args.mapCenter).toEqual({ lat: 18.55, lng: 73.85 });
    expect(args.mapBounds.bounds.neLng).toBeGreaterThanOrEqual(74.05);
    expect(args.properties.data.map((property) => property.isWithinOriginalBounds)).toEqual([
      true,
      false,
    ]);
  });

  it('auto-expands the city map on step 0 when all results are outside the original bounds', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
      {
        data: [createPropertyResult([74.05, 18.55])],
        totalCount: 1,
        totalPages: 1,
      },
    ]);

    await service.propertySearchV3(createSearchDto({ placeType: 'city' }), new Types.ObjectId());

    const args = formatSearchResults.mock.calls[0][0] as any;

    expect(args.isFallback).toBe(false);
    expect(args.autoExpandMap).toBe(true);
    expect(args.hasOutsideResults).toBe(true);
    expect(args.insideResultCount).toBe(0);
    expect(args.outsideResultCount).toBe(1);
    expect(args.originalBounds).toEqual(originalBounds);
    expectBoundsToMatch(args.mapBounds.bounds, getExpectedCityCenteredBounds(args.properties.data));
    expect(args.mapBounds.bounds).toEqual(args.suggestedBounds);
    expect(args.mapCenter).toEqual({ lat: 18.55, lng: 73.85 });
    expect(args.suggestedMapCenter).toEqual(args.mapCenter);
    expect(args.properties.data[0].isWithinOriginalBounds).toBe(false);
  });

  it('treats near-edge properties as inside for both city and locality (unified behavior)', async () => {
    const cityService = new PropertySearchService({} as any, {} as any, {} as any);
    const cityFormatSearchResults = jest
      .spyOn(cityService as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(cityService as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(cityService as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest.spyOn(cityService as any, 'executeAggregation').mockResolvedValue([
      {
        data: [createPropertyResult([73.92, 18.55])],
        totalCount: 1,
        totalPages: 1,
      },
    ]);

    await cityService.propertySearchV3(
      createSearchDto({ placeType: 'city' }),
      new Types.ObjectId(),
    );

    const cityArgs = cityFormatSearchResults.mock.calls[0][0] as any;

    expect(cityArgs.autoExpandMap).toBe(true);
    expect(cityArgs.originalBounds).toEqual(originalBounds);
    expectBoundsToMatch(
      cityArgs.mapBounds.bounds,
      getExpectedCityCenteredBounds(cityArgs.properties.data),
    );
    expect(cityArgs.mapBounds.bounds).toEqual(cityArgs.suggestedBounds);
    expect(cityArgs.mapCenter).toEqual({ lat: 18.55, lng: 73.85 });
    expect(cityArgs.properties.data[0].isWithinOriginalBounds).toBe(true);

    // Locality now gets the same 1.5x effective bounds expansion as city,
    // so near-edge properties are classified as inside (unified behavior)
    const localityService = new PropertySearchService({} as any, {} as any, {} as any);
    const localityFormatSearchResults = jest
      .spyOn(localityService as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(localityService as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(localityService as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest.spyOn(localityService as any, 'executeAggregation').mockResolvedValue([
      {
        data: [createPropertyResult([73.92, 18.55])],
        totalCount: 1,
        totalPages: 1,
      },
    ]);

    await localityService.propertySearchV3(
      createSearchDto({ placeType: 'locality' }),
      new Types.ObjectId(),
    );

    const localityArgs = localityFormatSearchResults.mock.calls[0][0] as any;

    expect(localityArgs.autoExpandMap).toBe(true);
    expect(localityArgs.originalBounds).toEqual(originalBounds);
    expect(localityArgs.mapBounds.bounds).toEqual(localityArgs.suggestedBounds);
    // Unified: near-edge property is now inside the effective bounds (same as city)
    expect(localityArgs.properties.data[0].isWithinOriginalBounds).toBe(true);
  });

  it('auto-expands locality mixed step-0 results with centered display bounds (unified with city)', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
      {
        // One property inside, one clearly outside the 1.5x effective bounds
        data: [createPropertyResult([73.85, 18.55]), createPropertyResult([74.2, 18.55])],
        totalCount: 2,
        totalPages: 1,
      },
    ]);

    await service.propertySearchV3(
      createSearchDto({ placeType: 'locality' }),
      new Types.ObjectId(),
    );

    const args = formatSearchResults.mock.calls[0][0] as any;

    // Unified: locality now always auto-expands like city
    expect(args.autoExpandMap).toBe(true);
    expect(args.hasOutsideResults).toBe(true);
    expect(args.insideResultCount).toBe(1);
    expect(args.outsideResultCount).toBe(1);
    expect(args.originalBounds).toEqual(originalBounds);
    // mapCenter should be the original place center (not display bounds center)
    expect(args.mapCenter).toEqual({ lat: 18.55, lng: 73.85 });
    expect(args.properties.data.map((property) => property.isWithinOriginalBounds)).toEqual([
      true,
      false,
    ]);
  });

  it('marks city autocomplete fallback results as expanded only after step 1', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest
      .spyOn(service as any, 'executeAggregation')
      .mockResolvedValueOnce([{ data: [], totalCount: 0, totalPages: 0 }])
      .mockResolvedValueOnce([
        {
          data: [createPropertyResult([73.92, 18.55])],
          totalCount: 1,
          totalPages: 1,
        },
      ]);

    await service.propertySearchV3(createSearchDto({ placeType: 'city' }), new Types.ObjectId());

    const args = formatSearchResults.mock.calls[0][0] as any;

    expect(args.isFallback).toBe(true);
    expect(args.autoExpandMap).toBe(true);
    expect(args.expansionKm).toBeUndefined();
    expect(args.insideResultCount).toBe(1);
    expect(args.outsideResultCount).toBe(0);
    expect(args.originalBounds).toEqual(originalBounds);
    expectBoundsToMatch(args.mapBounds.bounds, getExpectedCityCenteredBounds(args.properties.data));
    expect(args.mapBounds.bounds).toEqual(args.suggestedBounds);
    expect(args.mapCenter).toEqual({ lat: 18.55, lng: 73.85 });
    expect(args.suggestedMapCenter).toEqual(args.mapCenter);
  });

  it('does not mark step-0 autocomplete results as expanded when all step-0 results stay inside the original bounds', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
      {
        data: [createPropertyResult([73.85, 18.55])],
        totalCount: 1,
        totalPages: 1,
      },
    ]);

    await service.propertySearchV3(createSearchDto(), new Types.ObjectId());

    const args = formatSearchResults.mock.calls[0][0] as any;

    expect(args.isFallback).toBe(false);
    expect(args.expansionKm).toBeUndefined();
    expect(args.originalBounds).toBeUndefined();
    expect(args.suggestedBounds).toBeUndefined();
  });

  it('marks step-0 autocomplete results as fallback and expanded when all results are outside the original bounds', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
      {
        data: [createPropertyResult([73.92, 18.55])],
        totalCount: 1,
        totalPages: 1,
      },
    ]);

    await service.propertySearchV3(createSearchDto(), new Types.ObjectId());

    const args = formatSearchResults.mock.calls[0][0] as any;

    expect(args.isFallback).toBe(true);
    expect(args.expansionKm).toBe(postalCodeExpansion.initialRadiusKm);
    expect(args.originalBounds).toEqual(originalBounds);
    expect(args.suggestedBounds).toEqual(
      expect.objectContaining({
        swLat: expect.any(Number),
        swLng: expect.any(Number),
        neLat: expect.any(Number),
        neLng: expect.any(Number),
      }),
    );
  });

  it('marks step-0 autocomplete results as expanded without fallback when results are mixed inside and outside the original bounds', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
      {
        data: [createPropertyResult([73.85, 18.55]), createPropertyResult([73.92, 18.55])],
        totalCount: 2,
        totalPages: 1,
      },
    ]);

    await service.propertySearchV3(createSearchDto(), new Types.ObjectId());

    const args = formatSearchResults.mock.calls[0][0] as any;

    expect(args.isFallback).toBe(false);
    expect(args.expansionKm).toBe(postalCodeExpansion.initialRadiusKm);
    expect(args.originalBounds).toEqual(originalBounds);
    expect(args.suggestedBounds).toEqual(
      expect.objectContaining({
        swLat: expect.any(Number),
        swLng: expect.any(Number),
        neLat: expect.any(Number),
        neLng: expect.any(Number),
      }),
    );
  });

  it('keeps later fallback autocomplete results marked as expanded', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
    jest
      .spyOn(service as any, 'executeAggregation')
      .mockResolvedValueOnce([{ data: [], totalCount: 0, totalPages: 0 }])
      .mockResolvedValueOnce([
        {
          data: [createPropertyResult([73.92, 18.55])],
          totalCount: 1,
          totalPages: 1,
        },
      ]);

    await service.propertySearchV3(createSearchDto(), new Types.ObjectId());

    const args = formatSearchResults.mock.calls[0][0] as any;

    expect(args.isFallback).toBe(true);
    // Step 1: expandKm = initialRadiusKm + 1 * stepKm
    expect(args.expansionKm).toBeCloseTo(postalCodeExpansion.initialRadiusKm + postalCodeExpansion.stepKm);
    expect(args.originalBounds).toEqual(originalBounds);
    expect(args.suggestedBounds).toEqual(
      expect.objectContaining({
        swLat: expect.any(Number),
        swLng: expect.any(Number),
        neLat: expect.any(Number),
        neLng: expect.any(Number),
      }),
    );
  });

  it('caps extendSearch geoNear queries and keeps active filters in the fallback pipeline', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });
    const executeAggregation = jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
      {
        data: [createPropertyResult([74.05, 18.55])],
        totalCount: 1,
        totalPages: 1,
      },
    ]);

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });

    const propertyTypeId = '653fff4b664cb56609c25c4d';

    await service.propertySearchV3(
      createSearchDto({
        extendSearch: 'true',
        placeType: 'city',
        propertyType: propertyTypeId,
        hotPrice: 'instantDiscount',
      }),
      new Types.ObjectId(),
    );

    const pipeline = executeAggregation.mock.calls[0][0] as any[];
    const geoNearStage = pipeline.find((stage) => stage.$geoNear)?.$geoNear;
    const args = formatSearchResults.mock.calls[0][0] as any;

    expect(geoNearStage.maxDistance).toBe(80000);
    expect(String(geoNearStage.query.propertyTypeId)).toBe(propertyTypeId);
    expect(geoNearStage.query.status).toBe(true);

    expect(args.isFallback).toBe(true);
    expect(args.originalBounds).toEqual(originalBounds);
    expect(args.insideResultCount).toBe(0);
    expect(args.outsideResultCount).toBe(1);
    expect(args.hasOutsideResults).toBe(true);
    expect(args.properties.data[0].isWithinOriginalBounds).toBe(false);
  });

  it('returns an exhausted empty response when extendSearch finds nothing within the capped radius', async () => {
    const service = new PropertySearchService({} as any, {} as any, {} as any);
    const formatSearchResults = jest
      .spyOn(service as any, 'formatSearchResults')
      .mockReturnValue({ data: [] });

    jest
      .spyOn(service as any, 'getAdminFeesAndTax')
      .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
    jest
      .spyOn(service as any, 'executeAggregation')
      .mockResolvedValue([{ data: [], totalCount: 0, totalPages: 0 }]);

    await service.propertySearchV3(
      createSearchDto({
        extendSearch: 'true',
        placeType: 'city',
      }),
      new Types.ObjectId(),
    );

    const args = formatSearchResults.mock.calls[0][0] as any;

    expect(args.isFallback).toBe(false);
    expect(args.originalBounds).toEqual(originalBounds);
    expect(args.suggestedBounds).toBeNull();
    expect(args.insideResultCount).toBe(0);
    expect(args.outsideResultCount).toBe(0);
    expect(args.hasOutsideResults).toBe(false);
    expect(args.expansionExhausted).toBe(true);
    expect(args.maxExpansionKm).toBe(80);
  });

  describe('state and country search behavior', () => {
    // State bounds representing Maharashtra, India
    const stateBounds = {
      swLat: 15.6,
      swLng: 72.6,
      neLat: 22.0,
      neLng: 80.9,
    };

    const createStateSearchDto = (placeType: string, overrides: Partial<PropertySearchDto> = {}): PropertySearchDto =>
      Object.assign(new PropertySearchDto(), {
        page: 1,
        pageSize: 16,
        searchType: 'autocomplete',
        placeType,
        neLat: stateBounds.neLat,
        neLng: stateBounds.neLng,
        swLat: stateBounds.swLat,
        swLng: stateBounds.swLng,
        ...overrides,
      });

    it('always passes originalBounds for state searches so frontend can frame the map on the administrative boundary', async () => {
      for (const placeType of ['state', 'administrative_area_level_1', 'country']) {
        const service = new PropertySearchService({} as any, {} as any, {} as any);
        const formatSearchResults = jest
          .spyOn(service as any, 'formatSearchResults')
          .mockReturnValue({ data: [] });

        jest
          .spyOn(service as any, 'getAdminFeesAndTax')
          .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
        jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
        jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
          {
            data: [{ distance: 50, propertyAddress: { geoLocation: [76.0, 18.5] } }],
            totalCount: 1,
            totalPages: 1,
          },
        ]);

        await service.propertySearchV3(createStateSearchDto(placeType), new Types.ObjectId());

        const args = formatSearchResults.mock.calls[0][0] as any;

        // originalBounds must ALWAYS be present for state/country so the frontend
        // uses the geocoded admin boundary as the map viewport (not a property-distance circle).
        expect(args.originalBounds).toEqual(stateBounds);

        // mapCenter must point to the geocoded center of the state boundary
        const expectedCenter = {
          lat: (stateBounds.swLat + stateBounds.neLat) / 2,
          lng: (stateBounds.swLng + stateBounds.neLng) / 2,
        };
        expect(args.mapCenter).toEqual(expectedCenter);

        // No expansion should occur for state/country
        expect(args.expansionKm).toBeUndefined();
        expect(args.suggestedBounds).toBeUndefined();

        jest.clearAllMocks();
      }
    });

    it('passes originalBounds for state even when all results are inside the original bounds (shouldDecorateStep0Expansion is false)', async () => {
      // This tests the key fix: previously originalBounds was undefined when
      // shouldDecorateStep0Expansion was false (all results inside bounds, no expansion).
      // For state/country, originalBounds must always be passed regardless.
      const service = new PropertySearchService({} as any, {} as any, {} as any);
      const formatSearchResults = jest
        .spyOn(service as any, 'formatSearchResults')
        .mockReturnValue({ data: [] });

      jest
        .spyOn(service as any, 'getAdminFeesAndTax')
        .mockResolvedValue({ amount: 0, lesserGst: 0, greaterGst: 0 });
      jest.spyOn(service as any, 'buildAggregationPipeline').mockReturnValue([]);
      // Property clearly inside the state bounds — shouldDecorateStep0Expansion would be false
      jest.spyOn(service as any, 'executeAggregation').mockResolvedValue([
        {
          data: [{ distance: 50, propertyAddress: { geoLocation: [76.0, 18.5] } }],
          totalCount: 1,
          totalPages: 1,
        },
      ]);

      await service.propertySearchV3(createStateSearchDto('state'), new Types.ObjectId());

      const args = formatSearchResults.mock.calls[0][0] as any;

      // The crucial assertion: originalBounds is present even though no expansion happened
      expect(args.originalBounds).toEqual(stateBounds);
      expect(args.mapCenter).toEqual({
        lat: (stateBounds.swLat + stateBounds.neLat) / 2,
        lng: (stateBounds.swLng + stateBounds.neLng) / 2,
      });
    });
  });
});
