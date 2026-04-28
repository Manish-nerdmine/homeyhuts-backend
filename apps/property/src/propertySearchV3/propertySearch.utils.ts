export type SearchBounds = {
  swLat: number;
  swLng: number;
  neLat: number;
  neLng: number;
};

type SearchBoundsPayload = {
  boundingBox: [[number, number], [number, number]];
  bounds: SearchBounds;
};

type PropertyCoordinate = {
  lat: number;
  lng: number;
};

const KM_PER_LAT_DEGREE = 111.32;
const MIN_VISIBLE_SPAN_KM = 2;
const FITTED_SPAN_MULTIPLIER = 1.12;

/**
 * Calculate the great-circle distance between two points on Earth using the Haversine formula
 * @param lat1 - Latitude of first point in decimal degrees
 * @param lng1 - Longitude of first point in decimal degrees
 * @param lat2 - Latitude of second point in decimal degrees
 * @param lng2 - Longitude of second point in decimal degrees
 * @returns Distance between points in kilometers
 */
export function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  // Earth's radius in kilometers
  const EARTH_RADIUS = 6371;

  // Convert latitude and longitude from degrees to radians
  const toRadians = (degrees: number) => degrees * (Math.PI / 180);

  const lat1Rad = toRadians(lat1);
  const lng1Rad = toRadians(lng1);
  const lat2Rad = toRadians(lat2);
  const lng2Rad = toRadians(lng2);

  // Calculate differences
  const dLat = lat2Rad - lat1Rad;
  const dLng = lng2Rad - lng1Rad;

  // Haversine formula
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1Rad) * Math.cos(lat2Rad) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS * c;
}

/**
 * Calculate a bounding box around a center point based on a given distance
 * @param centerLat - Latitude of center point in decimal degrees
 * @param centerLng - Longitude of center point in decimal degrees
 * @param distance - Distance from center point in kilometers
 * @param existingBounds - Optional existing bounds to use as fallback
 * @param placeType - Optional place type to adjust the distance multiplier
 * @returns Bounding box coordinates and bounds object
 */
export function getBoundFromDis(
  centerLat: number,
  centerLng: number,
  distance: number,
  existingBounds: Partial<SearchBounds> = {},
  placeType?: string,
): SearchBoundsPayload {
  // Default values for bounds
  let { swLat = 0, swLng = 0, neLat = 0, neLng = 0 } = existingBounds;

  if (distance) {
    // Constants
    const EARTH_RADIUS = 6371; // Earth's radius in kilometers
    /**
     * DISTANCE_MULTIPLIER: Expands the calculated bounds beyond the furthest property.
     *
     * Purpose: When properties are found near the edge of the search radius,
     * this multiplier ensures they appear comfortably within the map viewport
     * rather than at the exact edge. This provides better UX by:
     * - Giving visual breathing room around property markers
     * - Allowing users to see context around the furthest properties
     * - Preventing property pins from being cut off at viewport edges
     *
     * For state/country searches, a smaller multiplier (1.2x = 20% padding) is used
     * to avoid inflating already-large bounds. For other place types, the original
     * 1.8x (80% padding) is used.
     */
    const STATE_PLACE_TYPES = ['state', 'administrative_area_level_1', 'country'];
    const DISTANCE_MULTIPLIER = placeType && STATE_PLACE_TYPES.includes(placeType) ? 1.2 : 1.8;
    const DEG_TO_RAD = Math.PI / 180;
    const RAD_TO_DEG = 180 / Math.PI;

    // Calculate the distance in kilometers with multiplier
    const distanceInKm = distance * DISTANCE_MULTIPLIER;

    // Convert center latitude to radians for cosine calculation
    const centerLatRad = centerLat * DEG_TO_RAD;

    // Calculate latitude and longitude distances
    const latDistance = distanceInKm / EARTH_RADIUS;
    const lngDistance = distanceInKm / (EARTH_RADIUS * Math.cos(centerLatRad));

    // Calculate the bounding box coordinates
    swLat = centerLat - latDistance * RAD_TO_DEG;
    swLng = centerLng - lngDistance * RAD_TO_DEG;
    neLat = centerLat + latDistance * RAD_TO_DEG;
    neLng = centerLng + lngDistance * RAD_TO_DEG;
  }

  return createBoundsPayload({
    swLat,
    swLng,
    neLat,
    neLng,
  });
}

export function createBoundsPayload(bounds: SearchBounds): SearchBoundsPayload {
  return {
    boundingBox: [
      [bounds.swLng, bounds.swLat],
      [bounds.neLng, bounds.neLat],
    ],
    bounds,
  };
}

export function getPropertyCoordinates(property: any): PropertyCoordinate | null {
  const geoLocation =
    property?.propertyAddress?.geoLocation ??
    property?.address?.geoLocation ??
    property?.geoLocation;

  if (!Array.isArray(geoLocation) || geoLocation.length < 2) {
    return null;
  }

  const lng = Number(geoLocation[0]);
  const lat = Number(geoLocation[1]);

  if (!isFinite(lat) || !isFinite(lng)) {
    return null;
  }

  return { lat, lng };
}

export function getFittedBoundsFromProperties(properties: any[]): SearchBoundsPayload | null {
  const coordinates = properties
    .map((property) => getPropertyCoordinates(property))
    .filter((coordinate): coordinate is PropertyCoordinate => coordinate !== null);

  if (!coordinates.length) {
    return null;
  }

  let minLat = coordinates[0].lat;
  let maxLat = coordinates[0].lat;
  let minLng = coordinates[0].lng;
  let maxLng = coordinates[0].lng;

  for (const coordinate of coordinates) {
    minLat = Math.min(minLat, coordinate.lat);
    maxLat = Math.max(maxLat, coordinate.lat);
    minLng = Math.min(minLng, coordinate.lng);
    maxLng = Math.max(maxLng, coordinate.lng);
  }

  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;
  const cosLat = Math.max(Math.cos((centerLat * Math.PI) / 180), 0.000001);

  const latSpanKm = Math.max((maxLat - minLat) * KM_PER_LAT_DEGREE, MIN_VISIBLE_SPAN_KM);
  const lngSpanKm = Math.max((maxLng - minLng) * KM_PER_LAT_DEGREE * cosLat, MIN_VISIBLE_SPAN_KM);

  const paddedLatDelta = (latSpanKm * FITTED_SPAN_MULTIPLIER) / 2 / KM_PER_LAT_DEGREE;
  const paddedLngDelta = (lngSpanKm * FITTED_SPAN_MULTIPLIER) / 2 / (KM_PER_LAT_DEGREE * cosLat);

  return createBoundsPayload({
    swLat: centerLat - paddedLatDelta,
    swLng: centerLng - paddedLngDelta,
    neLat: centerLat + paddedLatDelta,
    neLng: centerLng + paddedLngDelta,
  });
}

/**
 * Expansion rules returned by calculateProportionalExpansion().
 * initialRadiusKm is applied on Step 0 (before the first query),
 * then steps 1..maxSteps each add stepKm, up to maxTotalKm.
 */
export type ExpansionRules = {
  initialRadiusKm: number;
  maxSteps: number;
  stepKm: number;
  maxTotalKm: number;
};

/**
 * Density-aware proportional expansion for DB query bounds.
 *
 * Expansion is proportional to the diagonal distance of the place's geocoded bounds,
 * with a tiered factor for city/locality that adapts to the place's size:
 *
 * - Small places (< 5km diagonal):   factor 0.8 — need wider search to find nearby listings
 * - Medium places (5–15km):          factor 0.5 — moderate expansion
 * - Large places (15–30km):          factor 0.3 — already covers a big area
 * - Very large places (> 30km):      factor 0.2 — minimal expansion needed
 *
 * Other placeTypes:
 * - sublocality/neighborhood:  factor 0.3
 * - town:                      factor 0.4
 * - district:                  factor 0.3
 * - state/country:             no expansion
 * - address/landmark/etc:      small fixed expansion (1–2km)
 */

/**
 * Calculates expansion rules for a given placeType and its bounds.
 *
 * Strategy:
 *  - Step 0: caller queries within raw bounds (no radius needed)
 *  - Step 1+: expand bounds by stepKm per step, up to maxSteps
 *  - stepKm and maxTotalKm scale proportionally to the bounds diagonal,
 *    so expansion is naturally larger for big cities and smaller for small ones.
 *  - Hard caps prevent over-expansion for large metros.
 *  - initialRadiusKm is always 0 — initial search is always bounds-within.
 */

export function calculateProportionalExpansion(
  bounds: SearchBounds,
  placeType: string,
): ExpansionRules {
  // State / country: no expansion — search within the geocoded bounds only
  if (['state', 'administrative_area_level_1', 'country'].includes(placeType)) {
    return { initialRadiusKm: 0, maxSteps: 0, stepKm: 0, maxTotalKm: 0 };
  }

  // For point-like placeTypes (address, landmark, etc.), keep small fixed
  // expansion since they have near-zero viewport bounds.
  const pointLikePlaceTypes = [
    'address',
    'street_address',
    'premise',
    'intersection',
    'landmark',
    'establishment',
    'point_of_interest',
    'natural_feature',
    'park',
    'airport',
    'train_station',
    'bus_station',
    'route',
  ];
  if (pointLikePlaceTypes.includes(placeType)) {
    const isAddress = ['address', 'street_address', 'premise', 'intersection'].includes(placeType);
    const initialRadiusKm = isAddress ? 1 : 2;
    return {
      initialRadiusKm,
      maxSteps: 3,
      stepKm: initialRadiusKm,
      maxTotalKm: initialRadiusKm * 4,
    };
  }

  // Compute diagonal distance of the bounds
  const diagonalKm = haversine(bounds.swLat, bounds.swLng, bounds.neLat, bounds.neLng);

  // Proportional factor by placeType — city/locality uses tiered factor based on size
  let factor: number;
  switch (placeType) {
    case 'sublocality':
    case 'sublocality_level_1':
    case 'sublocality_level_2':
    case 'neighborhood':
    case 'postal_code':
      factor = 0.3;
      break;
    case 'town':
    case 'colloquial_area':
      factor = 0.4;
      break;
    case 'district':
    case 'administrative_area_level_2':
    case 'administrative_area_level_3':
      factor = 0.3;
      break;
    case 'city':
    case 'locality':
    default:
      // Tiered factor: smaller places get wider relative search,
      // larger places already cover enough area.
      if (diagonalKm < 5) {
        factor = 0.8;
      } else if (diagonalKm < 15) {
        factor = 0.9;
      } else if (diagonalKm < 25) {
        factor = 0.8;
      } else if (diagonalKm < 35) {
        factor = 1;
      } else if (diagonalKm >= 41 && diagonalKm <= 45) {
        factor = 0.5;
      } else {
        factor = 0.2;
      }
      break;
  }

  const initialRadiusKm = diagonalKm * factor;
  const stepKm = initialRadiusKm * 0.5;
  const maxTotalKm = initialRadiusKm * 2.0;

  console.log(
    `[SEARCH] Proportional expansion — placeType: "${placeType}", ` +
      `diagonalKm: ${diagonalKm.toFixed(2)}, factor: ${factor}, ` +
      `initialRadiusKm: ${initialRadiusKm.toFixed(2)}, ` +
      `stepKm: ${stepKm.toFixed(2)}, maxTotalKm: ${maxTotalKm.toFixed(2)}`,
  );
  return {
    initialRadiusKm: Math.round(initialRadiusKm * 100) / 100,
    maxSteps: 3,
    stepKm: Math.round(stepKm * 100) / 100,
    maxTotalKm: Math.round(maxTotalKm * 100) / 100,
  };
}

export function getCenteredBoundsContainingBounds({
  bounds,
  center,
}: {
  bounds: SearchBounds;
  center: PropertyCoordinate;
}): SearchBoundsPayload {
  const latHalfSpan = Math.max(
    Math.abs(center.lat - Number(bounds.swLat)),
    Math.abs(Number(bounds.neLat) - center.lat),
  );
  const lngHalfSpan = Math.max(
    Math.abs(center.lng - Number(bounds.swLng)),
    Math.abs(Number(bounds.neLng) - center.lng),
  );

  return createBoundsPayload({
    swLat: center.lat - latHalfSpan,
    swLng: center.lng - lngHalfSpan,
    neLat: center.lat + latHalfSpan,
    neLng: center.lng + lngHalfSpan,
  });
}
