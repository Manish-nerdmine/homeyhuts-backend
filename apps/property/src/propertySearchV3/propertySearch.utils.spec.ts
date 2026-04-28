import {
  calculateProportionalExpansion,
  getBoundFromDis,
  getCenteredBoundsContainingBounds,
  getFittedBoundsFromProperties,
  getPropertyCoordinates,
  haversine,
} from './propertySearch.utils';

const KM_PER_LAT_DEGREE = 111.32;

const getLatSpanKm = (swLat: number, neLat: number) => (neLat - swLat) * KM_PER_LAT_DEGREE;

const getLngSpanKm = (swLng: number, neLng: number, centerLat: number) =>
  (neLng - swLng) * KM_PER_LAT_DEGREE * Math.cos((centerLat * Math.PI) / 180);

const createProperty = (geoLocation: any) => ({
  propertyAddress: {
    geoLocation,
  },
});

describe('propertySearch.utils', () => {
  it('extracts property coordinates from supported geoLocation fields', () => {
    expect(
      getPropertyCoordinates({
        propertyAddress: { geoLocation: [73.85, 18.55] },
      }),
    ).toEqual({ lng: 73.85, lat: 18.55 });

    expect(
      getPropertyCoordinates({
        address: { geoLocation: [73.86, 18.56] },
      }),
    ).toEqual({ lng: 73.86, lat: 18.56 });

    expect(
      getPropertyCoordinates({
        geoLocation: [73.87, 18.57],
      }),
    ).toEqual({ lng: 73.87, lat: 18.57 });
  });

  it('fits bounds to returned pins with 12 percent span padding', () => {
    const result = getFittedBoundsFromProperties([
      createProperty([73.8, 18.5]),
      createProperty([73.9, 18.6]),
    ]);

    expect(result).not.toBeNull();
    expect(result?.bounds.swLat).toBeLessThan(18.5);
    expect(result?.bounds.neLat).toBeGreaterThan(18.6);
    expect(result?.bounds.swLng).toBeLessThan(73.8);
    expect(result?.bounds.neLng).toBeGreaterThan(73.9);

    const centerLat = (Number(result?.bounds.swLat) + Number(result?.bounds.neLat)) / 2;
    expect(getLatSpanKm(result!.bounds.swLat, result!.bounds.neLat)).toBeCloseTo(12.47, 1);
    expect(getLngSpanKm(result!.bounds.swLng, result!.bounds.neLng, centerLat)).toBeCloseTo(
      11.83,
      1,
    );
  });

  it('enforces a 2km minimum visible span for single-pin results', () => {
    const result = getFittedBoundsFromProperties([createProperty([73.85, 18.55])]);

    expect(result).not.toBeNull();

    const centerLat = (Number(result?.bounds.swLat) + Number(result?.bounds.neLat)) / 2;
    expect(getLatSpanKm(result!.bounds.swLat, result!.bounds.neLat)).toBeCloseTo(2.24, 1);
    expect(getLngSpanKm(result!.bounds.swLng, result!.bounds.neLng, centerLat)).toBeCloseTo(
      2.24,
      1,
    );
  });

  it('ignores invalid coordinates while fitting bounds', () => {
    const result = getFittedBoundsFromProperties([
      createProperty([73.85, 18.55]),
      createProperty(['bad', 'data']),
      createProperty([73.86]),
    ]);

    expect(result).not.toBeNull();
    expect(result?.bounds.swLat).toBeLessThan(18.55);
    expect(result?.bounds.neLat).toBeGreaterThan(18.55);
    expect(result?.bounds.swLng).toBeLessThan(73.85);
    expect(result?.bounds.neLng).toBeGreaterThan(73.85);
  });

  it('returns null when no valid property coordinates are present', () => {
    expect(
      getFittedBoundsFromProperties([createProperty(['bad', 'data']), createProperty([])]),
    ).toBeNull();
  });

  it('centers bounds on the requested point while fully containing the fitted bounds', () => {
    const result = getCenteredBoundsContainingBounds({
      bounds: {
        swLat: 18.5,
        swLng: 73.8,
        neLat: 18.6,
        neLng: 73.9,
      },
      center: {
        lat: 18.55,
        lng: 73.85,
      },
    });

    expect(result.bounds.swLat).toBeCloseTo(18.5);
    expect(result.bounds.neLat).toBeCloseTo(18.6);
    expect(result.bounds.swLng).toBeCloseTo(73.8);
    expect(result.bounds.neLng).toBeCloseTo(73.9);

    expect((result.bounds.swLat + result.bounds.neLat) / 2).toBeCloseTo(18.55);
    expect((result.bounds.swLng + result.bounds.neLng) / 2).toBeCloseTo(73.85);
  });

  it('widens only the necessary axis for asymmetric outliers while keeping all pins visible', () => {
    const result = getCenteredBoundsContainingBounds({
      bounds: {
        swLat: 18.5,
        swLng: 73.8,
        neLat: 18.6,
        neLng: 74.0,
      },
      center: {
        lat: 18.55,
        lng: 73.85,
      },
    });

    expect((result.bounds.swLat + result.bounds.neLat) / 2).toBeCloseTo(18.55);
    expect((result.bounds.swLng + result.bounds.neLng) / 2).toBeCloseTo(73.85);

    expect(result.bounds.swLat).toBeCloseTo(18.5);
    expect(result.bounds.neLat).toBeCloseTo(18.6);
    expect(result.bounds.swLng).toBeCloseTo(73.7);
    expect(result.bounds.neLng).toBeCloseTo(74.0);

    expect(result.bounds.swLat).toBeLessThanOrEqual(18.5);
    expect(result.bounds.neLat).toBeGreaterThanOrEqual(18.6);
    expect(result.bounds.swLng).toBeLessThanOrEqual(73.8);
    expect(result.bounds.neLng).toBeGreaterThanOrEqual(74.0);
  });

  describe('calculateProportionalExpansion', () => {
    const smallTownBounds = {
      swLat: 17.36,
      swLng: 78.38,
      neLat: 17.38,
      neLng: 78.40,
    };

    const largeCityBounds = {
      swLat: 18.87,
      swLng: 72.77,
      neLat: 19.27,
      neLng: 72.99,
    };

    const stateBounds = {
      swLat: 15.6,
      swLng: 72.6,
      neLat: 22.0,
      neLng: 80.9,
    };

    it('returns zero expansion for state/country placeTypes', () => {
      for (const placeType of ['state', 'administrative_area_level_1', 'country']) {
        const rules = calculateProportionalExpansion(stateBounds, placeType);
        expect(rules.initialRadiusKm).toBe(0);
        expect(rules.maxSteps).toBe(0);
        expect(rules.stepKm).toBe(0);
        expect(rules.maxTotalKm).toBe(0);
      }
    });

    it('uses fixed small expansion for point-like placeTypes', () => {
      const addressRules = calculateProportionalExpansion(smallTownBounds, 'address');
      expect(addressRules.initialRadiusKm).toBe(1);
      expect(addressRules.maxSteps).toBe(3);
      expect(addressRules.stepKm).toBe(1);
      expect(addressRules.maxTotalKm).toBe(4);

      const landmarkRules = calculateProportionalExpansion(smallTownBounds, 'landmark');
      expect(landmarkRules.initialRadiusKm).toBe(2);
      expect(landmarkRules.maxSteps).toBe(3);
      expect(landmarkRules.stepKm).toBe(2);
      expect(landmarkRules.maxTotalKm).toBe(8);
    });

    it('scales expansion proportionally to bounds diagonal for city placeType with tiered factor', () => {
      const smallRules = calculateProportionalExpansion(smallTownBounds, 'city');
      const largeRules = calculateProportionalExpansion(largeCityBounds, 'city');

      // Small town diagonal is much smaller → smaller absolute expansion
      expect(smallRules.initialRadiusKm).toBeLessThan(largeRules.initialRadiusKm);

      // Tiered factor: smallTownBounds diagonal (~2.96km < 5km) → factor 0.8
      const smallDiagonal = haversine(
        smallTownBounds.swLat, smallTownBounds.swLng,
        smallTownBounds.neLat, smallTownBounds.neLng,
      );
      expect(smallRules.initialRadiusKm).toBeCloseTo(smallDiagonal * 0.8, 1);

      // Tiered factor: largeCityBounds diagonal (~49km > 30km) → factor 0.2
      const largeDiagonal = haversine(
        largeCityBounds.swLat, largeCityBounds.swLng,
        largeCityBounds.neLat, largeCityBounds.neLng,
      );
      expect(largeRules.initialRadiusKm).toBeCloseTo(largeDiagonal * 0.2, 1);
    });

    it('uses factor 0.3 for sublocality and postal_code placeTypes', () => {
      const sublocalityRules = calculateProportionalExpansion(smallTownBounds, 'sublocality');
      const postalRules = calculateProportionalExpansion(smallTownBounds, 'postal_code');

      const diagonal = haversine(
        smallTownBounds.swLat, smallTownBounds.swLng,
        smallTownBounds.neLat, smallTownBounds.neLng,
      );

      expect(sublocalityRules.initialRadiusKm).toBeCloseTo(diagonal * 0.3, 1);
      expect(postalRules.initialRadiusKm).toBeCloseTo(diagonal * 0.3, 1);
    });

    it('sets stepKm to half of initialRadiusKm and maxTotalKm to double', () => {
      const rules = calculateProportionalExpansion(largeCityBounds, 'city');
      expect(rules.stepKm).toBeCloseTo(rules.initialRadiusKm * 0.5, 1);
      expect(rules.maxTotalKm).toBeCloseTo(rules.initialRadiusKm * 2.0, 1);
      expect(rules.maxSteps).toBe(3);
    });
  });

  describe('getBoundFromDis', () => {
    const centerLat = 18.55;
    const centerLng = 73.85;
    const distance = 10; // 10km

    it('uses a smaller distance multiplier for state placeTypes', () => {
      const stateResult = getBoundFromDis(centerLat, centerLng, distance, {}, 'state');
      const cityResult = getBoundFromDis(centerLat, centerLng, distance, {}, 'city');

      // State uses 1.2x multiplier, city uses 1.8x — state bounds should be tighter
      const stateLatSpan = stateResult.bounds.neLat - stateResult.bounds.swLat;
      const cityLatSpan = cityResult.bounds.neLat - cityResult.bounds.swLat;
      expect(stateLatSpan).toBeLessThan(cityLatSpan);

      const stateLngSpan = stateResult.bounds.neLng - stateResult.bounds.swLng;
      const cityLngSpan = cityResult.bounds.neLng - cityResult.bounds.swLng;
      expect(stateLngSpan).toBeLessThan(cityLngSpan);
    });

    it('applies 1.2x multiplier for administrative_area_level_1 and country', () => {
      const stateResult = getBoundFromDis(centerLat, centerLng, distance, {}, 'state');
      const adminResult = getBoundFromDis(centerLat, centerLng, distance, {}, 'administrative_area_level_1');
      const countryResult = getBoundFromDis(centerLat, centerLng, distance, {}, 'country');

      // All three should produce identical bounds
      expect(adminResult.bounds).toEqual(stateResult.bounds);
      expect(countryResult.bounds).toEqual(stateResult.bounds);
    });

    it('applies 1.8x multiplier for non-state placeTypes', () => {
      const localityResult = getBoundFromDis(centerLat, centerLng, distance, {}, 'locality');
      const postalResult = getBoundFromDis(centerLat, centerLng, distance, {}, 'postal_code');
      const undefinedResult = getBoundFromDis(centerLat, centerLng, distance, {});

      // locality, postal_code, and undefined placeType all use 1.8x
      expect(localityResult.bounds).toEqual(postalResult.bounds);
      expect(localityResult.bounds).toEqual(undefinedResult.bounds);
    });

    it('centers bounds around the given coordinates', () => {
      const result = getBoundFromDis(centerLat, centerLng, distance, {}, 'city');
      const computedCenterLat = (result.bounds.swLat + result.bounds.neLat) / 2;
      const computedCenterLng = (result.bounds.swLng + result.bounds.neLng) / 2;

      expect(computedCenterLat).toBeCloseTo(centerLat);
      expect(computedCenterLng).toBeCloseTo(centerLng);
    });
  });
});
