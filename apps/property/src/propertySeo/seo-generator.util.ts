/**
 * SEO Generator Utility — V2 Spec
 *
 * Generates SEO-friendly titles, slugs, meta descriptions, and keywords
 * based on property data. Follows strict V2 SEO specification rules.
 *
 * Key rules:
 * - shortName: text BEFORE first stop-word in raw title
 * - cleanLocation: deduplicated "{locality}, {city}" or just "{city}"
 * - Slug: preserve existing; generate only when missing
 * - seoTitle: "{shortName} — {bedrooms}-Bedroom {type} in {cleanLocation} | HomeyHuts" (≤60)
 * - metaDescription: complete sentence ending with "HomeyHuts." (≤155)
 * - ogDescription: uses ONLY allowed hooks (no banned phrases)
 * - twitterDescription: same as metaDescription
 * - JSON-LD: omit null/undefined fields entirely; default times 12:00/11:00
 * - breadcrumb string: "Home > {city} > {type} > {shortName}"
 */

export interface PropertySeoInput {
  propertyId: string;
  propertySerialId: number;
  title: string;
  city: string;
  locality?: string;
  stateName?: string;
  propertyTypeName: string;
  amenityNames: string[];
  uniqueFeatureNames: string[];
  description?: string;
  neighbourhood?: string;
  landmark?: string;
  imageUrl?: string;
  latitude?: number;
  longitude?: number;
  defaultPrice?: string | number;
  checkIn?: string | Date;
  checkOut?: string | Date;
  avgRating?: number;
  reviewCount?: number;
  baseUrl?: string;
  existingSlug?: string;
  numberOfRooms?: number;
  streetAddress?: string;
}

export interface GeneratedSeoData {
  slug: string;
  seoTitle: string;
  metaDescription: string;
  keywords: string[];
  primaryKeyword: string;
  secondaryKeywords: string[];
  canonicalUrl: string;
  metaRobots: string;
  indexable: boolean;
  ogTitle: string;
  ogDescription: string;
  ogImage?: string;
  twitterCard: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImage?: string;
  h1Tag: string;
  breadcrumb: string;
  jsonLd: Record<string, any>;
}

// ─── CONSTANTS ───

const BRAND = 'HomeyHuts';
const DEFAULT_BASE_URL = 'https://www.homeyhutz.com';
const DEFAULT_TWITTER_CARD = 'summary_large_image';
const DEFAULT_CHECKIN_TIME = '12:00';
const DEFAULT_CHECKOUT_TIME = '11:00';
const PLUS_CODE_REGEX = /\b[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}\b/gi;

/** Words at which we split the raw title to extract shortName */
const STOP_WORDS = [
  'private', 'pool', 'bonfire', 'barbecue', 'bbq', 'projector',
  'bedroom', 'bedrooms', 'bhk', 'with', 'and', '|', '–', '-',
  'swimming', 'jacuzzi', 'hot tub', 'infinity',
];

/** Banned phrases — must NEVER appear in any output field */
const BANNED_PHRASES = [
  'social-worthy', 'weekend-ready', 'curated', 'nestled',
  'perfect escape', 'handpicked', 'thoughtfully designed',
  'hidden gem', 'one-of-a-kind', 'world-class',
];

/** Allowed hooks for ogDescription (pick best match) */
const OG_HOOKS = [
  (avgRating?: number, reviewCount?: number) =>
    avgRating && reviewCount ? `Rated ${avgRating.toFixed(1)} by ${reviewCount} guests` : null,
  (_ar?: number, _rc?: number, bedrooms?: number) =>
    bedrooms && bedrooms > 0 ? `Sleeps up to ${bedrooms * 2}` : null,
  () => 'Ideal for families',
  () => 'Perfect for groups',
];

/** High-value amenities sorted by SEO impact */
const HIGH_VALUE_AMENITIES = [
  'private pool', 'pool', 'swimming pool', 'infinity pool',
  'sea view', 'ocean view', 'mountain view', 'lake view',
  'valley view', 'river view', 'garden', 'jacuzzi', 'hot tub',
  'rooftop', 'beachfront', 'waterfront', 'terrace', 'balcony',
  'fireplace', 'gym', 'spa', 'sauna', 'home theatre', 'home theater',
  'wifi', 'parking', 'pet friendly', 'bbq', 'barbeque', 'bonfire',
];

// ─── LOW-LEVEL HELPERS ───

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function titleCase(text: string): string {
  return text
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function normalizeSpace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function removePlusCodes(text: string): string {
  return normalizeSpace(
    String(text || '')
      .replace(PLUS_CODE_REGEX, '')
      .replace(/\s+,/g, ',')
      .replace(/,+/g, ',')
      .replace(/^,|,$/g, ''),
  );
}

function splitLocationParts(value: string): string[] {
  return removePlusCodes(value)
    .split(',')
    .map((part) => normalizeSpace(part))
    .filter(Boolean);
}

function uniqueParts(parts: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const part of parts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      output.push(part);
    }
  }
  return output;
}

function truncateAtWord(text: string, maxLength: number): string {
  const normalized = normalizeSpace(text);
  if (normalized.length <= maxLength) return normalized;
  const sliced = normalized.substring(0, maxLength + 1);
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace < Math.floor(maxLength * 0.6)) {
    return normalized.substring(0, maxLength).trim();
  }
  return sliced.substring(0, lastSpace).trim();
}

function toSlug(value: string): string {
  return slugify(value || '');
}

/** Strip banned phrases from any string */
function stripBanned(text: string): string {
  let result = text;
  for (const phrase of BANNED_PHRASES) {
    result = result.replace(new RegExp(phrase, 'gi'), '').replace(/\s+/g, ' ').trim();
  }
  return result;
}

// ─── LOCATION NORMALIZATION ───

function normalizeCityName(city: string): string {
  const parts = uniqueParts(splitLocationParts(city));
  return titleCase(parts[0] || 'India');
}

function normalizeStateName(stateName: string, locality: string, city: string): string {
  const cityParts = splitLocationParts(city).map((i) => i.toLowerCase());
  const localityParts = splitLocationParts(locality).map((i) => i.toLowerCase());
  const parts = uniqueParts(splitLocationParts(stateName)).filter(
    (part) =>
      !cityParts.includes(part.toLowerCase()) &&
      !localityParts.includes(part.toLowerCase()),
  );
  return titleCase(parts[0] || '');
}

function normalizeLocalityName(locality: string, city: string, stateName: string): string {
  const cityParts = splitLocationParts(city).map((i) => i.toLowerCase());
  const stateParts = splitLocationParts(stateName).map((i) => i.toLowerCase());
  const parts = uniqueParts(splitLocationParts(locality)).filter(
    (part) =>
      !cityParts.includes(part.toLowerCase()) &&
      !stateParts.includes(part.toLowerCase()),
  );
  return titleCase(parts[0] || '');
}

/**
 * Build cleanLocation: deduplicated "{locality}, {city}" or just "{city}"
 */
function buildCleanLocation(locality: string, city: string): string {
  if (locality && locality.toLowerCase() !== city.toLowerCase()) {
    return `${locality}, ${city}`;
  }
  return city;
}

// ─── SHORT-NAME EXTRACTION (V2 SPEC) ───

function sanitizeTitle(text: string): string {
  return removePlusCodes(
    normalizeSpace(String(text || '').replace(/[|•]+/g, ' ').replace(/\s+-\s+/g, ' ')),
  );
}

/**
 * Extract shortName from raw title.
 * Split on the first stop-word boundary and take the text before it.
 * If nothing meaningful remains, use first 3 words of sanitized title.
 */
function extractShortName(rawTitle: string): string {
  const sanitized = sanitizeTitle(rawTitle);
  if (!sanitized) return '';

  // Build a regex pattern that matches the first stop-word boundary
  const stopPattern = STOP_WORDS
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const regex = new RegExp(`\\b(${stopPattern})\\b`, 'i');
  const match = sanitized.match(regex);

  let shortName: string;
  if (match && match.index !== undefined && match.index > 0) {
    shortName = sanitized.substring(0, match.index).trim();
  } else {
    // No stop-word found — use first 3 words
    shortName = sanitized.split(' ').filter(Boolean).slice(0, 3).join(' ');
  }

  // Clean trailing punctuation / numbers
  shortName = shortName
    .replace(/\b\d+\s*(bed(room)?|bhk)s?\b/gi, '')
    .replace(/[,\-–|]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!shortName || shortName.length < 2) {
    shortName = sanitized.split(' ').filter(Boolean).slice(0, 3).join(' ');
  }

  return titleCase(shortName);
}

// ─── USP / AMENITY HELPERS ───

function normalizeUsp(value: string): string {
  const normalized = titleCase(removePlusCodes(value || ''));
  if (/swimming pool/i.test(normalized)) return 'Private Pool';
  return normalized;
}

function pickTopAmenities(amenityNames: string[], max: number = 2): string[] {
  const lowered = amenityNames.map((a) => a.toLowerCase());
  const matched: string[] = [];

  for (const highValue of HIGH_VALUE_AMENITIES) {
    if (matched.length >= max) break;
    const found = lowered.find((a) => a.includes(highValue) || highValue.includes(a));
    if (found) matched.push(titleCase(found));
  }

  if (matched.length < max) {
    for (const name of amenityNames) {
      if (matched.length >= max) break;
      if (!matched.find((m) => m.toLowerCase() === name.toLowerCase())) {
        matched.push(titleCase(name));
      }
    }
  }

  return matched;
}

// ─── PRICE / TIME HELPERS ───

function normalizePriceRange(price?: string | number): string | undefined {
  if (price === undefined || price === null || price === '') return undefined;
  const amount = Number(price);
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  return `₹${Math.round(amount)}`;
}

function normalizeTimeValue(value?: string | Date): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value.toISOString().slice(11, 16);
  const text = String(value).trim();
  if (!text) return undefined;
  const hhmmMatch = text.match(/(\d{1,2}:\d{2})/);
  if (hhmmMatch) return hhmmMatch[1];
  return text;
}

// ─── SLUG ───

function createStableSuffix(propertyId: string): string {
  const seed = propertyId.replace(/[^a-fA-F0-9]/g, '');
  let hash = 0;
  for (let index = 0; index < seed.length; index++) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36).slice(-6).padStart(6, '0');
}

function buildSlugBase(parts: string[]): string {
  return slugify(parts.filter(Boolean).join(' '));
}

function normalizeBaseUrl(baseUrl: string): string {
  const normalized = (baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
  if (/(localhost|dev|staging|uat)/i.test(normalized)) return DEFAULT_BASE_URL;
  return normalized;
}

// ─── SEO TITLE (V2 SPEC) ───

/**
 * Build seoTitle following V2 spec:
 *   "{shortName} — {bedrooms}-Bedroom {type} in {cleanLocation} | HomeyHuts"
 *
 * Verification: must be ≤ 60 chars.
 * Fallback chain:
 *   1. Drop bedrooms label
 *   2. Drop locality (use city only)
 *   3. Never drop shortName or "| HomeyHuts"
 */
function buildSeoTitle(
  shortName: string,
  typeName: string,
  bedrooms: number | undefined,
  cleanLocation: string,
  cityName: string,
): string {
  const brandSuffix = ` | ${BRAND}`;
  const maxTotal = 60;

  const bedroomLabel = bedrooms && bedrooms > 0 ? `${bedrooms}-Bedroom ` : '';

  // Variant 1: full — "{shortName} — {N}-Bedroom {type} in {cleanLocation}"
  const v1 = `${shortName} — ${bedroomLabel}${typeName} in ${cleanLocation}${brandSuffix}`;
  if (v1.length <= maxTotal) return v1;

  // Variant 2: drop bedrooms — "{shortName} — {type} in {cleanLocation}"
  const v2 = `${shortName} — ${typeName} in ${cleanLocation}${brandSuffix}`;
  if (v2.length <= maxTotal) return v2;

  // Variant 3: drop locality — "{shortName} — {type} in {city}"
  const v3 = `${shortName} — ${typeName} in ${cityName}${brandSuffix}`;
  if (v3.length <= maxTotal) return v3;

  // Variant 4: minimal — "{shortName} — {type}"
  const v4 = `${shortName} — ${typeName}${brandSuffix}`;
  if (v4.length <= maxTotal) return v4;

  // Last resort: truncate shortName to fit
  const available = maxTotal - ` — ${typeName}${brandSuffix}`.length;
  const truncatedName = truncateAtWord(shortName, Math.max(available, 5));
  return `${truncatedName} — ${typeName}${brandSuffix}`;
}

// ─── META DESCRIPTION (V2 SPEC) ───

/**
 * Build metaDescription as a complete sentence ending with "HomeyHuts."
 * Must be ≤ 155 chars. The brand name must NEVER be truncated.
 */
function buildMetaDescription(
  shortName: string,
  typeName: string,
  bedrooms: number | undefined,
  cleanLocation: string,
  topUsps: string[],
): string {
  const bedroomLabel = bedrooms && bedrooms > 0 ? `${bedrooms}-bedroom ` : '';
  const uspOne = topUsps[0] ? ` Enjoy ${topUsps[0].toLowerCase()}` : '';
  const uspTwo = topUsps[1] ? ` and ${topUsps[1].toLowerCase()}` : '';
  const brandEnd = `Book direct on ${BRAND}.`;

  // Variant 1: full with USPs
  const v1 = `Escape to ${shortName}, a ${bedroomLabel}${typeName.toLowerCase()} in ${cleanLocation}.${uspOne}${uspTwo}. ${brandEnd}`;
  const c1 = removePlusCodes(v1);
  if (c1.length <= 155) return stripBanned(c1);

  // Variant 2: single USP
  const v2 = `Escape to ${shortName}, a ${bedroomLabel}${typeName.toLowerCase()} in ${cleanLocation}.${uspOne}. ${brandEnd}`;
  const c2 = removePlusCodes(v2);
  if (c2.length <= 155) return stripBanned(c2);

  // Variant 3: no USPs
  const v3 = `Escape to ${shortName}, a ${bedroomLabel}${typeName.toLowerCase()} in ${cleanLocation}. ${brandEnd}`;
  const c3 = removePlusCodes(v3);
  if (c3.length <= 155) return stripBanned(c3);

  // Variant 4: no bedrooms
  const v4 = `Escape to ${shortName}, a ${typeName.toLowerCase()} in ${cleanLocation}. ${brandEnd}`;
  const c4 = removePlusCodes(v4);
  if (c4.length <= 155) return stripBanned(c4);

  // Variant 5: minimal
  const v5 = `${shortName} — ${typeName.toLowerCase()} in ${cleanLocation}. ${brandEnd}`;
  const c5 = removePlusCodes(v5);
  if (c5.length <= 155) return stripBanned(c5);

  // Final fallback: truncate before brand
  const prefix = truncateAtWord(`${shortName}, ${typeName.toLowerCase()} in ${cleanLocation}`, 155 - brandEnd.length - 2);
  return stripBanned(`${prefix}. ${brandEnd}`);
}

// ─── OG DESCRIPTION (V2 SPEC — ALLOWED HOOKS ONLY) ───

/**
 * Build ogDescription using ONLY the allowed hooks.
 * No banned phrases. ≤ 155 chars.
 */
function buildOgDescription(
  shortName: string,
  typeName: string,
  bedrooms: number | undefined,
  cleanLocation: string,
  avgRating?: number,
  reviewCount?: number,
): string {
  const brandEnd = `Book direct on ${BRAND}.`;

  // Pick the best applicable hook
  let hook = '';
  for (const hookFn of OG_HOOKS) {
    const result = hookFn(avgRating, reviewCount, bedrooms);
    if (result) {
      hook = result;
      break;
    }
  }

  // Variant 1: with hook
  if (hook) {
    const v1 = `${shortName} — ${typeName.toLowerCase()} in ${cleanLocation}. ${hook}. ${brandEnd}`;
    const c1 = removePlusCodes(v1);
    if (c1.length <= 155) return stripBanned(c1);
  }

  // Variant 2: simple
  const v2 = `${shortName} — ${typeName.toLowerCase()} in ${cleanLocation}. ${brandEnd}`;
  const c2 = removePlusCodes(v2);
  if (c2.length <= 155) return stripBanned(c2);

  // Fallback
  const prefix = truncateAtWord(`${shortName}, ${typeName.toLowerCase()} in ${cleanLocation}`, 155 - brandEnd.length - 2);
  return stripBanned(`${prefix}. ${brandEnd}`);
}

// ─── JSON-LD (V2 SPEC — OMIT NULL FIELDS) ───

function buildJsonLd(input: {
  propertyTitle: string;
  typeName: string;
  canonicalUrl: string;
  metaDescription: string;
  imageUrl?: string;
  cityName: string;
  locality?: string;
  stateName?: string;
  latitude?: number;
  longitude?: number;
  priceRange?: string;
  checkIn: string;
  checkOut: string;
  avgRating?: number;
  reviewCount?: number;
  amenityNames: string[];
  breadcrumbItems: Array<{ name: string; item: string }>;
  baseUrl: string;
  numberOfRooms?: number;
  shortName: string;
  cleanLocation: string;
  bedrooms?: number;
  topUsps: string[];
  streetAddress?: string;
}): Record<string, any> {
  const {
    propertyTitle,
    typeName,
    canonicalUrl,
    metaDescription,
    imageUrl,
    cityName,
    locality,
    stateName,
    latitude,
    longitude,
    priceRange,
    checkIn,
    checkOut,
    avgRating,
    reviewCount,
    amenityNames,
    breadcrumbItems,
    baseUrl,
    numberOfRooms,
    shortName,
    cleanLocation,
    bedrooms,
    topUsps,
    streetAddress,
  } = input;

  // Build address — addressRegion = state/province only, addressCountry = ISO code
  const address: Record<string, any> = {
    '@type': 'PostalAddress',
    addressLocality: locality ? `${locality}, ${cityName}` : cityName,
    addressCountry: 'IN',
  };
  if (stateName) address.addressRegion = stateName;
  if (streetAddress) address.streetAddress = streetAddress;

  // Build lodging object — omit undefined/null fields
  const lodging: Record<string, any> = {
    '@type': 'LodgingBusiness',
    name: propertyTitle || `${typeName} in ${cityName}`,
    description: metaDescription,
    url: canonicalUrl,
    checkinTime: checkIn,
    checkoutTime: checkOut,
    address,
    brand: { '@type': 'Brand', name: BRAND },
    mainEntityOfPage: canonicalUrl,
    sameAs: [baseUrl],
  };

  if (imageUrl) lodging.image = [imageUrl];
  if (priceRange) lodging.priceRange = priceRange;
  if (numberOfRooms && numberOfRooms > 0) lodging.numberOfRooms = numberOfRooms;

  if (latitude !== undefined && longitude !== undefined) {
    lodging.geo = { '@type': 'GeoCoordinates', latitude, longitude };
  }

  if (avgRating && reviewCount) {
    lodging.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(avgRating.toFixed(1)),
      reviewCount,
    };
  }

  if (amenityNames.length > 0) {
    lodging.amenityFeature = amenityNames.map((amenity) => ({
      '@type': 'LocationFeatureSpecification',
      name: amenity,
      value: true,
    }));
  }

  // ─── FAQ SCHEMA (V2 SPEC) ───
  const faqItems = buildFaqItems({
    shortName,
    typeName,
    cleanLocation,
    cityName,
    bedrooms,
    numberOfRooms,
    checkIn,
    checkOut,
    topUsps,
    priceRange,
  });

  const graph: Record<string, any>[] = [
    {
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        item: item.item,
      })),
    },
    lodging,
  ];

  // Only add FAQPage if we have Q&A pairs
  if (faqItems.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: faqItems.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

// ─── FAQ ITEMS BUILDER ───

/**
 * Build FAQ Q&A pairs based on available property data.
 * Returns only questions where the answer is meaningful.
 */
function buildFaqItems(input: {
  shortName: string;
  typeName: string;
  cleanLocation: string;
  cityName: string;
  bedrooms?: number;
  numberOfRooms?: number;
  checkIn: string;
  checkOut: string;
  topUsps: string[];
  priceRange?: string;
}): Array<{ question: string; answer: string }> {
  const {
    shortName,
    typeName,
    cleanLocation,
    cityName,
    bedrooms,
    numberOfRooms,
    checkIn,
    checkOut,
    topUsps,
    priceRange,
  } = input;

  const typeLC = typeName.toLowerCase();
  const faqs: Array<{ question: string; answer: string }> = [];

  // Q1: What is {shortName}?
  const bedroomInfo = bedrooms && bedrooms > 0 ? `${bedrooms}-bedroom ` : '';
  const roomInfo = numberOfRooms && numberOfRooms > 0 ? ` with ${numberOfRooms} rooms` : '';
  const uspInfo = topUsps.length > 0 ? `, featuring ${topUsps.slice(0, 2).map(u => u.toLowerCase()).join(' and ')}` : '';
  faqs.push({
    question: `What is ${shortName}?`,
    answer: `${shortName} is a ${bedroomInfo}${typeLC}${roomInfo} located in ${cleanLocation}${uspInfo}.`,
  });

  // Q2: Check-in / check-out times
  faqs.push({
    question: `What are the check-in and check-out times at ${shortName}?`,
    answer: `Check-in is at ${checkIn} and check-out is at ${checkOut}.`,
  });

  // Q3: Amenities (only if we have USPs)
  if (topUsps.length > 0) {
    faqs.push({
      question: `What amenities does ${shortName} offer?`,
      answer: `${shortName} offers ${topUsps.map(u => u.toLowerCase()).join(', ')}, and more. Book direct on ${BRAND} for the best experience.`,
    });
  }

  // Q4: Location
  faqs.push({
    question: `Where is ${shortName} located?`,
    answer: `${shortName} is located in ${cleanLocation}. It is easily accessible and ideal for a weekend getaway from ${cityName}.`,
  });

  // Q5: Price range (only if available)
  if (priceRange) {
    faqs.push({
      question: `What is the price range for ${shortName}?`,
      answer: `The price starts at ${priceRange} per night. Check ${BRAND} for the latest rates and availability.`,
    });
  }

  // Q6: How to book
  faqs.push({
    question: `How do I book ${shortName}?`,
    answer: `You can book ${shortName} directly on ${BRAND}. Select your dates, choose your room, and confirm your booking instantly.`,
  });

  return faqs;
}

// ─── KEYWORDS ───

function buildIntentKeywords(input: {
  typeName: string;
  cityName: string;
  locality: string;
  landmark: string;
  topAmenities: string[];
  uniqueFeatureNames: string[];
}): string[] {
  const { typeName, cityName, locality, landmark, topAmenities, uniqueFeatureNames } = input;
  const typeLC = typeName.toLowerCase();
  const cityLC = cityName.toLowerCase();
  const areaLC = (locality || landmark || '').toLowerCase();
  const intentKeywords = [
    `${typeLC} for weekend trip near ${cityLC}`,
    `${typeLC} for group outing in ${cityLC}`,
    `${typeLC} for family stay in ${cityLC}`,
    topAmenities[0] ? `${topAmenities[0].toLowerCase()} ${typeLC} in ${cityLC}` : '',
    topAmenities[0] ? `${topAmenities[0].toLowerCase()} ${typeLC} near ${cityLC}` : '',
    areaLC ? `${typeLC} in ${areaLC}` : '',
    areaLC ? `${typeLC} near ${areaLC}` : '',
    uniqueFeatureNames[0] ? `${uniqueFeatureNames[0].toLowerCase()} ${typeLC} ${cityLC}` : '',
  ];
  return intentKeywords.filter(Boolean).map((keyword) => removePlusCodes(keyword));
}

// ─── MAIN EXPORT ───

/**
 * Generate complete SEO data for a property (V2 Spec)
 */
export function generatePropertySeo(input: PropertySeoInput): GeneratedSeoData {
  const {
    propertyId,
    title,
    city,
    locality = '',
    stateName = '',
    propertyTypeName,
    amenityNames = [],
    uniqueFeatureNames = [],
    description = '',
    landmark = '',
    imageUrl,
    latitude,
    longitude,
    defaultPrice,
    checkIn,
    checkOut,
    avgRating,
    reviewCount,
    baseUrl = DEFAULT_BASE_URL,
    existingSlug,
  } = input;

  // ─── NORMALIZE INPUTS ───
  const cityName = normalizeCityName(city?.trim() || 'India');
  const cleanStateName = normalizeStateName(stateName || '', locality || '', cityName);
  const cleanLocality = normalizeLocalityName(locality || '', cityName, cleanStateName);
  const typeName = titleCase(propertyTypeName?.trim() || 'Property');
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);

  // ─── SHORT NAME (V2) ───
  const shortName = extractShortName(title?.trim() || '') || typeName;

  // ─── CLEAN LOCATION (V2) ───
  const cleanLocation = buildCleanLocation(cleanLocality, cityName);

  // ─── AMENITY USPs ───
  const topAmenities = pickTopAmenities(amenityNames, 2).map(normalizeUsp);
  const topUsps = [
    ...new Set([...topAmenities, ...uniqueFeatureNames.map((i) => normalizeUsp(i))]),
  ].filter(Boolean);

  // ─── BEDROOMS (parse from title + description) ───
  const bedroomsMatch = `${title} ${description}`.match(/(\d+)\s*(bed(room)?|bhk)/i);
  const bedrooms = bedroomsMatch ? Number(bedroomsMatch[1]) : undefined;

  // ─── SLUG (V2: preserve existing) ───
  const stableSuffix = createStableSuffix(propertyId);
  let slug: string;
  if (existingSlug) {
    slug = existingSlug;
  } else {
    const slugBase = buildSlugBase([shortName || typeName, typeName, topUsps[0] || '', cityName]);
    slug = `${truncateAtWord(slugBase, 70).replace(/\s+/g, '-')}-${stableSuffix}`;
  }

  // ─── SEO TITLE (V2) ───
  const seoTitle = buildSeoTitle(shortName, typeName, bedrooms, cleanLocation, cityName);

  // ─── H1 TAG ───
  const topUsp = topUsps[0] || '';
  const h1Raw = `${shortName} ${typeName}${topUsp ? ` with ${topUsp}` : ''} — ${cleanLocation}`;
  const h1Tag = truncateAtWord(removePlusCodes(h1Raw), 150);

  // ─── META DESCRIPTION (V2) ───
  const metaDescription = buildMetaDescription(
    shortName,
    typeName,
    bedrooms,
    cleanLocation,
    topUsps.slice(0, 2),
  );

  // ─── OG DESCRIPTION (V2 — allowed hooks only) ───
  const ogDescription = buildOgDescription(
    shortName,
    typeName,
    bedrooms,
    cleanLocation,
    avgRating,
    reviewCount,
  );

  // ─── TWITTER DESCRIPTION (V2: same as metaDescription) ───
  const twitterDescription = metaDescription;

  // ─── KEYWORDS ───
  const keywords: string[] = [];
  const typeLC = typeName.toLowerCase();
  const cityLC = cityName.toLowerCase();

  keywords.push(`${typeLC} in ${cityLC}`);
  keywords.push(
    shortName
      ? `${shortName.toLowerCase()} ${cityLC}`
      : `book ${typeLC} in ${cityLC}`,
  );
  keywords.push(`best ${typeLC} in ${cityLC}`);

  for (const amenity of amenityNames.slice(0, 3)) {
    const amenityLC = amenity.toLowerCase();
    if (['private pool', 'swimming pool', 'pool'].some((p) => amenityLC.includes(p))) {
      keywords.push(`${amenityLC} ${typeLC} near ${cityLC}`);
    }
  }

  for (const feature of uniqueFeatureNames.slice(0, 3)) {
    keywords.push(`${feature.toLowerCase()} ${typeLC} in ${cityLC}`);
  }

  if (landmark) {
    keywords.push(removePlusCodes(`${typeLC} near ${landmark.toLowerCase()}`));
  }

  keywords.push(`${cityLC} ${typeLC} homeyhuts`);
  keywords.push(`homeyhuts ${cityLC}`);
  if (cleanLocality) {
    keywords.push(`${typeLC} in ${cleanLocality.toLowerCase()}`);
  }
  keywords.push(
    ...buildIntentKeywords({
      typeName,
      cityName,
      locality: cleanLocality,
      landmark,
      topAmenities: topUsps,
      uniqueFeatureNames: topUsps,
    }),
  );

  const uniqueKeywords = [
    ...new Set(keywords.map((i) => removePlusCodes(i.trim())).filter(Boolean)),
  ];
  const primaryKeyword = uniqueKeywords[0] || `${typeLC} in ${cityLC}`;
  const secondaryKeywords = uniqueKeywords.slice(1, 10);

  // ─── OG/TWITTER TITLES ───
  const socialTitleBase = truncateAtWord(
    `${shortName} — ${topUsp || typeName}`,
    55 - ` | ${BRAND}`.length,
  );
  const ogTitle = `${socialTitleBase} | ${BRAND}`;
  const twitterTitle = ogTitle;

  // ─── CANONICAL URL ───
  const canonicalUrl = `${normalizedBaseUrl}/property/${slug}`;
  const metaRobots = 'index,follow';
  const indexable = true;

  // ─── TIME VALUES (V2: default 12:00 / 11:00) ───
  const rawCheckIn = normalizeTimeValue(checkIn);
  const rawCheckOut = normalizeTimeValue(checkOut);
  const finalCheckIn = rawCheckIn && rawCheckIn >= '06:00' ? rawCheckIn : DEFAULT_CHECKIN_TIME;
  const finalCheckOut = rawCheckOut && rawCheckOut >= '08:00' ? rawCheckOut : DEFAULT_CHECKOUT_TIME;

  const priceRange = normalizePriceRange(defaultPrice);

  // ─── BREADCRUMB (V2: "Home > {city}, {locality} > {type} > {shortName}") ───
  const citySlug = toSlug(cityName);
  const typeSlug = toSlug(typeName);
  const localitySlug = cleanLocality ? toSlug(cleanLocality) : '';
  const breadcrumbCityName = cleanLocality ? `${cityName}, ${cleanLocality}` : cityName;
  const step2Url = localitySlug
    ? `${normalizedBaseUrl}/search?city=${encodeURIComponent(citySlug)}&locality=${encodeURIComponent(localitySlug)}`
    : `${normalizedBaseUrl}/search?city=${encodeURIComponent(citySlug)}`;
  const step3Url = localitySlug
    ? `${normalizedBaseUrl}/search?city=${encodeURIComponent(citySlug)}&locality=${encodeURIComponent(localitySlug)}&type=${encodeURIComponent(typeSlug)}`
    : `${normalizedBaseUrl}/search?city=${encodeURIComponent(citySlug)}&type=${encodeURIComponent(typeSlug)}`;
  const breadcrumbItems = [
    { name: 'Home', item: `${normalizedBaseUrl}/` },
    { name: breadcrumbCityName, item: step2Url },
    { name: typeName, item: step3Url },
    { name: shortName || `${typeName} Stay`, item: canonicalUrl },
  ];
  const breadcrumb = breadcrumbItems.map((i) => i.name).join(' > ');

  // ─── JSON-LD (V2: omit null fields, default times) ───
  const jsonLd = buildJsonLd({
    propertyTitle: shortName,
    typeName,
    canonicalUrl,
    metaDescription,
    imageUrl,
    cityName,
    locality: cleanLocality || undefined,
    stateName: cleanStateName || undefined,
    latitude,
    longitude,
    priceRange,
    checkIn: finalCheckIn,
    checkOut: finalCheckOut,
    avgRating,
    reviewCount,
    amenityNames: amenityNames
      .map((i) => titleCase(removePlusCodes(i)))
      .filter(Boolean),
    breadcrumbItems,
    baseUrl: normalizedBaseUrl,
    numberOfRooms: input.numberOfRooms,
    shortName,
    cleanLocation,
    bedrooms,
    topUsps,
    streetAddress: input.streetAddress,
  });

  return {
    slug,
    seoTitle,
    metaDescription,
    keywords: uniqueKeywords,
    primaryKeyword,
    secondaryKeywords,
    canonicalUrl,
    metaRobots,
    indexable,
    ogTitle,
    ogDescription,
    ogImage: imageUrl,
    twitterCard: DEFAULT_TWITTER_CARD,
    twitterTitle,
    twitterDescription,
    twitterImage: imageUrl,
    h1Tag,
    breadcrumb,
    jsonLd,
  };
}
