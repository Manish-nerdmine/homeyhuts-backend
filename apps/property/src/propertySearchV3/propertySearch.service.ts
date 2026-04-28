import { calculateCenterLocation, propertyMasterSettingIDS } from '@app/common';
import { Injectable } from '@nestjs/common';
import mongoose, { now, Types } from 'mongoose';

import { AdminFeesAndTaxService } from '../adminFeesAndTax/adminFeesAndTax.service';
import { PropertyRepository } from '../property/property.repository';
import { PropertyAddressRepository } from '../propertyAddress/propertyAddress.repository';

import {
  calculateProportionalExpansion,
  createBoundsPayload,
  ExpansionRules,
  getBoundFromDis,
  getCenteredBoundsContainingBounds,
  getFittedBoundsFromProperties,
  getPropertyCoordinates,
  haversine,
  SearchBounds,
} from './propertySearch.utils';

import { PropertyHomePageListDto, PropertySearchDto } from './dto';
import { debug } from 'console';
import { number, string, any, boolean } from 'joi';
import { async } from 'node-ical';
import { type } from 'os';
import { pipeline } from 'stream';
// for repush

const ObjectId = mongoose.Types.ObjectId;
const CITY_ORIGINAL_VIEWPORT_EXPANSION_FACTOR = 1.5;

/**
 * Place types that represent large administrative regions.
 * These skip the serviceSortOrder preference so results are sorted purely
 * by geographic proximity to the search center — surfacing the nearest
 * properties regardless of plan type, which is more relevant at state/country scale.
 */
const STATE_LIKE_PLACE_TYPES = new Set(['state', 'administrative_area_level_1', 'country']);

interface DateCalculations {
  checkInDate: Date;
  checkOutDate: Date;
  numberOfNights: number;
  hasCheckInOutDate: boolean;
}

interface DiscountConfig {
  discount: string;
  discountMapping: Record<string, string>;
}

@Injectable()
export class PropertySearchService {
  constructor(
    private readonly propertyAddressRepository: PropertyAddressRepository,
    private readonly propertyRepository: PropertyRepository,
    private readonly adminFeesAndTaxService: AdminFeesAndTaxService,
  ) {}

  /**
   * @deprecated This method is kept only for backward compatibility with the old propertySearch method.
   * Use propertySearchV3 instead which includes geo-location filtering in the main aggregation pipeline.
   * This eliminates the need for a separate DB call to get location results.
   */
  async getLocationResults({
    searchType,
    bounds,
    isExtendSearch,
  }: {
    searchType: string;
    bounds: {
      neLat: number;
      neLng: number;
      swLat: number;
      swLng: number;
    };
    isExtendSearch: boolean;
  }) {
    const { lat: centerLat, lng: centerLng } = calculateCenterLocation(bounds);
    const centrePoint = { lat: centerLat, lng: centerLng };

    const createGeoNearStage = (maxDistance?: number) => ({
      $geoNear: {
        near: { type: 'Point', coordinates: [centerLng, centerLat] },
        distanceField: 'distance',
        ...(maxDistance && { maxDistance }),
        spherical: true,
        key: 'address.geoLocation',
      },
    });

    const baseProjectStage = {
      $project: {
        _id: 1,
        propertyId: '$_id',
        city: '$address.city',
        state: '$address.state',
        country: '$address.country',
        geoLocation: '$address.geoLocation',
        distance: {
          $divide: [
            {
              $sqrt: {
                $add: [
                  {
                    $pow: [
                      { $subtract: [{ $arrayElemAt: ['$address.geoLocation', 0] }, centerLng] },
                      2,
                    ],
                  },
                  {
                    $pow: [
                      { $subtract: [{ $arrayElemAt: ['$address.geoLocation', 1] }, centerLat] },
                      2,
                    ],
                  },
                ],
              },
            },
            0.01,
          ],
        },
      },
    };

    const activePropertyMatchStage = {
      $match: {
        status: true,
        deleted: false,
        propertyStatus: 'activated',
        'address.geoLocation': { $exists: true, $ne: null },
      },
    };

    if (isExtendSearch) {
      const propertyAddress = await this.propertyRepository.aggregate([
        createGeoNearStage(),
        activePropertyMatchStage,
        baseProjectStage,
        { $limit: 1 },
      ]);
      return { propertyAddress, centrePoint };
    }

    if (searchType === 'autocomplete') {
      // const minDistance = Math.max(
      //   30000,
      //   haversine(centerLat, centerLng, bounds.swLat, bounds.swLng) * 1000,
      // );

      const MAX_AUTOCOMPLETE_DISTANCE = 200000; // 200km in meters
      const minDistance = Math.min(
        // MAX_AUTOCOMPLETE_DISTANCE,
        Math.max(
          30000, // Minimum 30km
          haversine(centerLat, centerLng, bounds.swLat, bounds.swLng) * 1000,
        ),
      );

      const distanceRanges = [
        minDistance,
        25000,
        30000,
        35000,
        40000,
        45000,
        50000,
        100000,
        150000,
        200000,
      ]
        .sort((a, b) => a - b)
        .filter((distance) => distance >= minDistance);

      for (const maxDistance of distanceRanges) {
        const propertyAddress = await this.propertyRepository.aggregate([
          createGeoNearStage(maxDistance),
          activePropertyMatchStage,
          baseProjectStage,
        ]);

        if (propertyAddress.length > 0) {
          return { propertyAddress, centrePoint };
        }
      }

      return { propertyAddress: [], centrePoint };
    }

    const propertyAddress = await this.propertyRepository.aggregate([
      {
        $match: {
          'address.geoLocation': {
            $geoWithin: {
              $box: [
                [bounds.swLng, bounds.swLat],
                [bounds.neLng, bounds.neLat],
              ],
            },
          },
        },
      },
      activePropertyMatchStage,
      baseProjectStage,
    ]);
    return { propertyAddress, centrePoint };
  }

  async getAdminFeesAndTax() {
    // const cacheKey = 'adminFeesAndTax';
    const propertyFeesAndTax = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    return propertyFeesAndTax;
  }

  async propertySearchV3(propertySearchDto: PropertySearchDto, userId: Types.ObjectId) {
    try {
      // Extract and validate input parameters
      const searchParams = this.extractSearchParameters(propertySearchDto);
      const { searchType, isExtendSearch } = searchParams;

      // Calculate date-related values
      const dateCalculations = this.calculateDates(searchParams.checkIn, searchParams.checkOut);

      // Determine discount configuration
      const discountConfig = this.calculateDiscountConfig(dateCalculations.numberOfNights);

      // Calculate center point from bounds
      const { lat: centerLat, lng: centerLng } = calculateCenterLocation({
        neLat: propertySearchDto.neLat,
        neLng: propertySearchDto.neLng,
        swLat: propertySearchDto.swLat,
        swLng: propertySearchDto.swLng,
      });

      // Fetch admin fees and tax data (single async call)
      const feesAndTaxData = await this.getAdminFeesAndTax();

      // Common pipeline configuration
      const pipelineConfig = {
        propertySearchDto,
        dateCalculations,
        discountConfig,
        feesAndTaxData,
        userId,
        centerLat,
        centerLng,
      };

      // Handle extendSearch: Find nearest property using $geoNear with limit 1
      if (isExtendSearch) {
        const originalBounds = this.getRequestedSearchBounds(propertySearchDto);
        const { maxTotalKm } = this.getExpansionRules(propertySearchDto.placeType || '');

        if (maxTotalKm <= 0) {
          return this.formatSearchResults({
            properties: { data: [], totalCount: 0, totalPages: 0 },
            propertySearchDto,
            centerLat,
            centerLng,
            isFallback: false,
            originalBounds: originalBounds ?? undefined,
            suggestedBounds: null,
            insideResultCount: 0,
            outsideResultCount: 0,
            hasOutsideResults: false,
            expansionExhausted: true,
            maxExpansionKm: maxTotalKm,
          });
        }

        const pipeline = this.buildAggregationPipeline({
          ...pipelineConfig,
          useGeoNear: true,
          // extendSearch must use the same hard radius cap as autocomplete fallback
          // so filtered empty states cannot jump to unrelated far-away properties.
          maxDistance: maxTotalKm * 1000,
        });

        // Insert limit before facet for early termination
        const facetIndex = pipeline.findIndex((stage: any) => stage.$facet);
        if (facetIndex > 0) {
          pipeline.splice(facetIndex, 0, { $limit: 1 });
        }

        const [propertyList] = await this.executeAggregation(pipeline);

        if (!propertyList?.data?.length) {
          return this.formatSearchResults({
            properties: { data: [], totalCount: 0, totalPages: 0 },
            propertySearchDto,
            centerLat,
            centerLng,
            isFallback: false,
            originalBounds: originalBounds ?? undefined,
            suggestedBounds: null,
            insideResultCount: 0,
            outsideResultCount: 0,
            hasOutsideResults: false,
            expansionExhausted: true,
            maxExpansionKm: maxTotalKm,
          });
        }

        const boundsAnalysis = originalBounds
          ? this.analyzeStep0ResultBounds(propertyList.data, originalBounds)
          : {
              properties: propertyList.data,
              hasDirectMatchesInOriginalBounds: false,
              hasResultsOutsideOriginalBounds: false,
              insideResultCount: 0,
              outsideResultCount: 0,
            };
        const suggestedBounds =
          getFittedBoundsFromProperties(boundsAnalysis.properties)?.bounds ?? undefined;

        return this.formatSearchResults({
          properties: {
            ...propertyList,
            data: boundsAnalysis.properties,
          },
          propertySearchDto,
          centerLat,
          centerLng,
          isFallback:
            !!originalBounds &&
            !boundsAnalysis.hasDirectMatchesInOriginalBounds &&
            boundsAnalysis.outsideResultCount > 0,
          originalBounds: originalBounds ?? undefined,
          suggestedBounds,
          insideResultCount: boundsAnalysis.insideResultCount,
          outsideResultCount: boundsAnalysis.outsideResultCount,
          hasOutsideResults: boundsAnalysis.hasResultsOutsideOriginalBounds,
        });
      }

      if (searchType === 'autocomplete') {
        const placeType = propertySearchDto.placeType || 'map';

        // Validate bounds — autocomplete requires valid coordinates to avoid NaN propagation
        const { neLat, neLng, swLat, swLng } = propertySearchDto;
        if (
          neLat == null ||
          neLng == null ||
          swLat == null ||
          swLng == null ||
          isNaN(Number(neLat)) ||
          isNaN(Number(neLng)) ||
          isNaN(Number(swLat)) ||
          isNaN(Number(swLng))
        ) {
          return this.formatSearchResults({
            properties: { data: [], totalCount: 0, totalPages: 0 },
            propertySearchDto,
            centerLat,
            centerLng,
            isFallback: false,
            suggestedBounds: null,
          });
        }

        const originalBounds: SearchBounds = {
          swLat: parseFloat(propertySearchDto.swLat as any),
          swLng: parseFloat(propertySearchDto.swLng as any),
          neLat: parseFloat(propertySearchDto.neLat as any),
          neLng: parseFloat(propertySearchDto.neLng as any),
        };

        const { initialRadiusKm, maxSteps, stepKm, maxTotalKm } = this.getExpansionRules(
          placeType,
          originalBounds,
        );
        const isCityLikePlaceType = this.isCityLikePlaceType(placeType);
        const isStateLikePlaceType = this.isStateLikePlaceType(placeType);
        const effectiveOriginalBounds = this.getEffectiveAutocompleteBounds(
          placeType,
          originalBounds,
        );

        // Geocoded center of the original bounds — used as mapCenter for state/country
        // so the frontend places the search origin marker at the correct location.
        const originalBoundsCenter = calculateCenterLocation(originalBounds);

        // Compute viewport dimensions for diagnostics
        // const latSpanKm = (originalBounds.neLat - originalBounds.swLat) * 111.32;
        const avgLat = (originalBounds.swLat + originalBounds.neLat) / 2;

        // ── Step 0: Apply initialRadiusKm before first query ──────────────────
        const step0QueryBounds =
          initialRadiusKm > 0
            ? this.expandBoundsByKm(originalBounds, initialRadiusKm)
            : originalBounds;

        const initialSearchDto = { ...propertySearchDto, ...step0QueryBounds };
        const { lat: bboxCenterLat, lng: bboxCenterLng } =
          calculateCenterLocation(step0QueryBounds);

        // For state/country: prefer the frontend's geocoded center (Google's centroid
        // for the place) over the bbox midpoint. The bbox midpoint of an irregular state
        // like Maharashtra can be far from the actual geographic center, causing properties
        // from neighboring states (e.g., Hyderabad in Telangana) to rank closer than
        // properties actually in Maharashtra.
        const hasFrontendCenter =
          isStateLikePlaceType &&
          propertySearchDto.centerLat != null &&
          propertySearchDto.centerLng != null &&
          !isNaN(Number(propertySearchDto.centerLat)) &&
          !isNaN(Number(propertySearchDto.centerLng));
        const initialCenterLat = hasFrontendCenter
          ? Number(propertySearchDto.centerLat)
          : bboxCenterLat;
        const initialCenterLng = hasFrontendCenter
          ? Number(propertySearchDto.centerLng)
          : bboxCenterLng;

        const originalPipeline = this.buildAggregationPipeline({
          ...pipelineConfig,
          propertySearchDto: initialSearchDto,
          useGeoNear: false,
          centerLat: initialCenterLat,
          centerLng: initialCenterLng,
        });

        const [originalResults] = await this.executeAggregation(originalPipeline);
        const step0Count = originalResults?.data?.length ?? 0;

        // TEMPORARY DIAGNOSTIC: log bounds, center, and first few property locations for state searches
        if (isStateLikePlaceType) {
          if (step0Count > 0) {
            const sample = (originalResults.data as any[]).slice(0, 10).map((p: any) => ({
              name: p?.name?.substring(0, 40),
              city: p?.propertyAddress?.city,
              state: p?.propertyAddress?.state,
              distance: p?.distance?.toFixed(1),
              lat: p?.propertyAddress?.geoLocation?.[1]?.toFixed(4),
              lng: p?.propertyAddress?.geoLocation?.[0]?.toFixed(4),
            }));
          }
        }

        if (step0Count > 0) {
          const step0BoundsAnalysis = this.analyzeStep0ResultBounds(
            originalResults?.data ?? [],
            effectiveOriginalBounds,
          );

          if (isCityLikePlaceType) {
            // Unified city/locality handling: always compute centered display bounds
            // and always auto-expand the map to show listings relative to the place center.
            const suggestedViewport = getFittedBoundsFromProperties(step0BoundsAnalysis.properties);
            const displayBounds = this.getCityAutoExpandedDisplayBounds(
              originalBounds,
              suggestedViewport?.bounds,
            );

            return this.formatSearchResults({
              properties: {
                ...originalResults,
                data: step0BoundsAnalysis.properties,
              },
              propertySearchDto: initialSearchDto,
              centerLat: initialCenterLat,
              centerLng: initialCenterLng,
              isFallback: false,
              ...this.buildCityAutocompleteViewportMeta({
                displayBounds,
                suggestedBounds: displayBounds,
                originalBounds,
                autoExpandMap: true,
                insideResultCount: step0BoundsAnalysis.insideResultCount,
                outsideResultCount: step0BoundsAnalysis.outsideResultCount,
              }),
            });
          }

          const shouldDecorateStep0Expansion = step0BoundsAnalysis.hasResultsOutsideOriginalBounds;

          return this.formatSearchResults({
            properties: originalResults,
            propertySearchDto: initialSearchDto,
            centerLat: initialCenterLat,
            centerLng: initialCenterLng,
            isFallback: !step0BoundsAnalysis.hasDirectMatchesInOriginalBounds,
            // For state/country: always pass originalBounds so the frontend can frame
            // the map on the geocoded administrative boundary (not a property-distance circle).
            // For other non-city types: only pass when an expansion actually occurred.
            originalBounds:
              isStateLikePlaceType || shouldDecorateStep0Expansion ? originalBounds : undefined,
            suggestedBounds: shouldDecorateStep0Expansion ? step0QueryBounds : undefined,
            expansionKm: shouldDecorateStep0Expansion ? initialRadiusKm : undefined,
            // For state/country: explicitly set mapCenter to the geocoded boundary center
            // so the search origin marker appears at the correct location.
            mapCenter: isStateLikePlaceType ? originalBoundsCenter : undefined,
          });
        }

        for (let step = 1; step <= maxSteps; step++) {
          const expandKm = initialRadiusKm + step * stepKm;

          // Hard cap check
          if (maxTotalKm > 0 && expandKm > maxTotalKm) {
            break;
          }

          const expandedBounds = this.expandBoundsByKm(originalBounds, expandKm);

          const expandedSearchDto = { ...propertySearchDto, ...expandedBounds };
          const { lat: expandedCenterLat, lng: expandedCenterLng } =
            calculateCenterLocation(expandedBounds);

          const fallbackPipeline = this.buildAggregationPipeline({
            ...pipelineConfig,
            propertySearchDto: expandedSearchDto,
            useGeoNear: false,
            centerLat: expandedCenterLat,
            centerLng: expandedCenterLng,
          });

          const [fallbackResults] = await this.executeAggregation(fallbackPipeline);
          const resultCount = fallbackResults?.data?.length ?? 0;

          if (resultCount > 0) {
            if (isCityLikePlaceType) {
              const fallbackBoundsAnalysis = this.analyzeStep0ResultBounds(
                fallbackResults?.data ?? [],
                effectiveOriginalBounds,
              );
              const suggestedViewport = getFittedBoundsFromProperties(
                fallbackBoundsAnalysis.properties,
              );

              if (isCityLikePlaceType) {
                // Unified city/locality handling in progressive expansion
                const displayBounds = this.getCityAutoExpandedDisplayBounds(
                  originalBounds,
                  suggestedViewport?.bounds,
                );

                return this.formatSearchResults({
                  properties: {
                    ...fallbackResults,
                    data: fallbackBoundsAnalysis.properties,
                  },
                  propertySearchDto: expandedSearchDto,
                  centerLat: expandedCenterLat,
                  centerLng: expandedCenterLng,
                  isFallback: true,
                  ...this.buildCityAutocompleteViewportMeta({
                    displayBounds,
                    suggestedBounds: displayBounds,
                    originalBounds,
                    autoExpandMap: true,
                    insideResultCount: fallbackBoundsAnalysis.insideResultCount,
                    outsideResultCount: fallbackBoundsAnalysis.outsideResultCount,
                  }),
                });
              }

              const displayBounds = suggestedViewport?.bounds ?? expandedBounds;

              return this.formatSearchResults({
                properties: {
                  ...fallbackResults,
                  data: fallbackBoundsAnalysis.properties,
                },
                propertySearchDto: expandedSearchDto,
                centerLat: expandedCenterLat,
                centerLng: expandedCenterLng,
                isFallback: true,
                ...this.buildCityAutocompleteViewportMeta({
                  displayBounds,
                  suggestedBounds: displayBounds,
                  originalBounds,
                  autoExpandMap: true,
                  insideResultCount: fallbackBoundsAnalysis.insideResultCount,
                  outsideResultCount: fallbackBoundsAnalysis.outsideResultCount,
                }),
              });
            }

            return this.formatSearchResults({
              properties: fallbackResults,
              propertySearchDto: expandedSearchDto,
              centerLat: expandedCenterLat,
              centerLng: expandedCenterLng,
              isFallback: true,
              originalBounds,
              suggestedBounds: expandedBounds,
              expansionKm: expandKm,
            });
          }
        }

        // ── Exhausted all steps ────────────────────────────────────────────────
        // Frontend will show "no properties found" UI based on totalCount === 0.
        console.warn(
          `[SEARCH] ❌ Expansion exhausted — no properties found within ${maxTotalKm}km of "${placeType}" bounds\n`,
        );
        return this.formatSearchResults({
          properties: { data: [], totalCount: 0, totalPages: 0 },
          propertySearchDto,
          centerLat,
          centerLng,
          isFallback: false,
          suggestedBounds: null,
          expansionExhausted: true,
          maxExpansionKm: maxTotalKm,
        });
      }

      // Regular search: Use $geoWithin with bounding box
      const pipeline = this.buildAggregationPipeline({
        ...pipelineConfig,
        useGeoNear: false,
      });

      const [propertyList] = await this.executeAggregation(pipeline);

      // Format and return results
      return this.formatSearchResults({
        properties: propertyList,
        propertySearchDto,
        centerLat,
        centerLng,
      });
    } catch (error) {
      console.error('Property search error:', error);
      throw new Error(`Property search failed: ${error.message}`);
    }
  }

  private getExpansionRules(placeType: string, bounds?: SearchBounds): ExpansionRules {
    // When bounds are available, use proportional expansion
    if (bounds) {
      const rules = calculateProportionalExpansion(bounds, placeType);
      console.log(
        `[SEARCH] Proportional expansion — placeType: "${placeType}", ` +
          `diagonalKm: ${haversine(bounds.swLat, bounds.swLng, bounds.neLat, bounds.neLng).toFixed(2)}, ` +
          `initialRadiusKm: ${rules.initialRadiusKm}, stepKm: ${rules.stepKm}, maxTotalKm: ${rules.maxTotalKm}`,
      );
      return rules;
    }

    // Legacy fallback for when bounds are not available (e.g. extendSearch)
    switch (placeType) {
      case 'address':
      case 'street_address':
      case 'premise':
      case 'intersection':
        return { initialRadiusKm: 1, maxSteps: 3, stepKm: 1, maxTotalKm: 4 };
      case 'landmark':
      case 'establishment':
      case 'point_of_interest':
      case 'natural_feature':
      case 'park':
      case 'airport':
      case 'train_station':
      case 'bus_station':
      case 'route':
        return { initialRadiusKm: 2, maxSteps: 3, stepKm: 2, maxTotalKm: 8 };
      case 'sublocality':
      case 'sublocality_level_1':
      case 'sublocality_level_2':
      case 'neighborhood':
      case 'postal_code':
        return { initialRadiusKm: 3, maxSteps: 3, stepKm: 3, maxTotalKm: 12 };
      case 'town':
      case 'colloquial_area':
        return { initialRadiusKm: 5, maxSteps: 3, stepKm: 5, maxTotalKm: 20 };
      case 'city':
      case 'locality':
        return { initialRadiusKm: 45, maxSteps: 3, stepKm: 15, maxTotalKm: 80 };
      case 'district':
      case 'administrative_area_level_2':
      case 'administrative_area_level_3':
        return { initialRadiusKm: 20, maxSteps: 2, stepKm: 15, maxTotalKm: 50 };
      case 'state':
      case 'administrative_area_level_1':
        return { initialRadiusKm: 0, maxSteps: 1, stepKm: 10, maxTotalKm: 10 };
      case 'country':
        return { initialRadiusKm: 0, maxSteps: 0, stepKm: 0, maxTotalKm: 0 };
      default:
        return { initialRadiusKm: 0, maxSteps: 1, stepKm: 5, maxTotalKm: 5 };
    }
  }

  /**
   * Helper mapping to expand bounds symmetrically by a given distance in km
   */
  private expandBoundsByKm(
    bounds: { swLat: number; swLng: number; neLat: number; neLng: number },
    km: number,
  ) {
    // 1 latitude degree is approximately 111.32 km
    const latDelta = km / 111.32;
    // Average latitude for longitude calculation
    const avgLat = (bounds.swLat + bounds.neLat) / 2;
    // 1 longitude degree shrinks as you move towards poles
    const lngDelta = km / (111.32 * Math.cos(avgLat * (Math.PI / 180)));

    return {
      swLat: bounds.swLat - latDelta,
      swLng: bounds.swLng - lngDelta,
      neLat: bounds.neLat + latDelta,
      neLng: bounds.neLng + lngDelta,
    };
  }

  private expandBoundsAroundCenterByFactor(bounds: SearchBounds, factor: number): SearchBounds {
    const centerLat = (bounds.swLat + bounds.neLat) / 2;
    const centerLng = (bounds.swLng + bounds.neLng) / 2;
    const halfLatSpan = ((bounds.neLat - bounds.swLat) * factor) / 2;
    const halfLngSpan = ((bounds.neLng - bounds.swLng) * factor) / 2;

    return {
      swLat: centerLat - halfLatSpan,
      swLng: centerLng - halfLngSpan,
      neLat: centerLat + halfLatSpan,
      neLng: centerLng + halfLngSpan,
    };
  }

  private getRequestedSearchBounds(
    propertySearchDto: Partial<PropertySearchDto>,
  ): SearchBounds | null {
    const swLat = Number(propertySearchDto.swLat);
    const swLng = Number(propertySearchDto.swLng);
    const neLat = Number(propertySearchDto.neLat);
    const neLng = Number(propertySearchDto.neLng);

    if ([swLat, swLng, neLat, neLng].some((value) => !isFinite(value))) {
      return null;
    }

    return {
      swLat,
      swLng,
      neLat,
      neLng,
    };
  }

  private getEffectiveAutocompleteBounds(
    placeType: string,
    originalBounds: SearchBounds,
  ): SearchBounds {
    if (!this.isCityLikePlaceType(placeType)) {
      return originalBounds;
    }

    return this.expandBoundsAroundCenterByFactor(
      originalBounds,
      CITY_ORIGINAL_VIEWPORT_EXPANSION_FACTOR,
    );
  }

  private getCityAutoExpandedDisplayBounds(
    originalBounds: SearchBounds,
    fittedBounds?: SearchBounds,
  ): SearchBounds {
    if (!fittedBounds) {
      return this.getEffectiveAutocompleteBounds('city', originalBounds);
    }

    return getCenteredBoundsContainingBounds({
      bounds: fittedBounds,
      center: calculateCenterLocation(originalBounds),
    }).bounds;
  }

  private isPointInsideBounds(
    lat: number,
    lng: number,
    bounds: { swLat: number; swLng: number; neLat: number; neLng: number },
  ) {
    return lat >= bounds.swLat && lat <= bounds.neLat && lng >= bounds.swLng && lng <= bounds.neLng;
  }

  private isCityLikePlaceType(placeType: string) {
    return placeType === 'city' || placeType === 'locality';
  }

  /**
   * Returns true for administrative/geographic place types that represent
   * large regions (state, administrative_area_level_1, country).
   * These use the Google-geocoded bounding box as the canonical viewport
   * rather than a property-distance-based circle.
   */
  private isStateLikePlaceType(placeType: string) {
    return STATE_LIKE_PLACE_TYPES.has(placeType);
  }

  private buildCityAutocompleteViewportMeta({
    displayBounds,
    suggestedBounds,
    originalBounds,
    autoExpandMap,
    insideResultCount,
    outsideResultCount,
  }: {
    displayBounds: SearchBounds;
    suggestedBounds?: SearchBounds;
    originalBounds: SearchBounds;
    autoExpandMap: boolean;
    insideResultCount: number;
    outsideResultCount: number;
  }) {
    return {
      mapBounds: createBoundsPayload(displayBounds),
      // Always use the original place center (geocoded center) — NOT the display bounds center.
      // This ensures the frontend's search origin marker appears at the actual searched location,
      // not at the center of the (potentially shifted) display viewport.
      mapCenter: calculateCenterLocation(originalBounds),
      originalBounds,
      suggestedBounds,
      suggestedMapCenter: suggestedBounds ? calculateCenterLocation(suggestedBounds) : undefined,
      autoExpandMap,
      hasOutsideResults: outsideResultCount > 0,
      insideResultCount,
      outsideResultCount,
    };
  }

  private analyzeStep0ResultBounds(
    properties: any[],
    originalBounds: { swLat: number; swLng: number; neLat: number; neLng: number },
  ) {
    let insideResultCount = 0;
    let outsideResultCount = 0;

    const annotatedProperties = properties.map((property) => {
      const coordinates = getPropertyCoordinates(property);

      if (!coordinates) {
        insideResultCount += 1;
        return {
          ...property,
          isWithinOriginalBounds: true,
        };
      }

      const isWithinOriginalBounds = this.isPointInsideBounds(
        coordinates.lat,
        coordinates.lng,
        originalBounds,
      );

      if (isWithinOriginalBounds) {
        insideResultCount += 1;
      } else {
        outsideResultCount += 1;
      }

      return {
        ...property,
        isWithinOriginalBounds,
      };
    });

    return {
      properties: annotatedProperties,
      hasDirectMatchesInOriginalBounds: insideResultCount > 0,
      hasResultsOutsideOriginalBounds: outsideResultCount > 0,
      insideResultCount,
      outsideResultCount,
    };
  }

  /**
   * Extract and validate search parameters with defaults
   */
  private extractSearchParameters(propertySearchDto: PropertySearchDto) {
    const {
      adults = 1,
      children = 0,
      checkIn,
      checkOut,
      searchType,
      extendSearch,
      guest,
      propertyUnique = 'featured',
      discounts: discountType,
    } = propertySearchDto;

    return {
      adults: Number(adults),
      children: Number(children),
      guest: Number(adults) + Number(children),
      page: Number(propertySearchDto.page) || 1,
      pageSize: Number(propertySearchDto.pageSize) || 15,
      checkIn,
      checkOut,
      searchType,
      extendSearch,
      propertyUnique,
      discountType,
      isExtendSearch: extendSearch === 'true',
    };
  }

  /**
   * Calculate check-in, check-out dates and number of nights
   * Handles edge cases and ensures proper UTC time handling
   */
  private calculateDates(checkIn?: string, checkOut?: string): DateCalculations {
    const hasCheckInOutDate = Boolean(checkIn && checkOut);

    // Set check-in date (today if not provided)
    const checkInDate = hasCheckInOutDate ? new Date(checkIn!) : new Date();
    checkInDate.setUTCHours(0, 0, 0, 0);

    // Set check-out date (tomorrow if not provided)
    const checkOutDate = hasCheckInOutDate
      ? new Date(checkOut!)
      : new Date(checkInDate.setDate(checkInDate.getDate() + 1));
    checkOutDate.setUTCHours(0, 0, 0, 0);

    // Calculate number of nights with minimum 1 night
    const numberOfNights = hasCheckInOutDate
      ? Math.max(
          1,
          Math.floor(Math.abs(checkOutDate.getTime() - checkInDate.getTime())) /
            (1000 * 60 * 60 * 24),
        )
      : 1;

    // Additional safety check to ensure numberOfNights is never zero or negative
    return { checkInDate, checkOutDate, numberOfNights, hasCheckInOutDate };
  }

  /**
   * Calculate discount configuration based on stay duration
   */
  private calculateDiscountConfig(numberOfNights: number): DiscountConfig {
    const discountMapping = {
      weeklyDiscount: 'weeklyDiscount',
      monthlyDiscount: 'monthlyDiscount',
      moreThanMonthDiscount: 'threeOrMoreDiscount',
    };

    let discount = '';
    if (numberOfNights >= 5 && numberOfNights <= 27) {
      discount = discountMapping.weeklyDiscount;
    } else if (numberOfNights >= 28 && numberOfNights <= 87) {
      discount = discountMapping.monthlyDiscount;
    } else if (numberOfNights >= 88) {
      discount = discountMapping.moreThanMonthDiscount;
    } else {
      discount = 'NO_DISCOUNT';
    }

    return { discount, discountMapping };
  }

  /**
   * Build comprehensive settings filters with proper validation
   */
  private buildSettingsFilters(
    propertySearchDto: PropertySearchDto,
    guest: number,
    discountType?: string,
    currentDate?: Date,
  ) {
    const settingsFilters: any[] = [];

    // Guest count filter
    if (guest > 0) {
      settingsFilters.push({
        settings: {
          $elemMatch: {
            propertyMasterSettingsCode: 'guestAllowed',
            value: { $gte: guest },
          },
        },
      });
    }

    // Optional filters with validation
    const filterConfigs = [
      { field: 'beds', code: 'bed' },
      { field: 'bedRooms', code: 'bedRoom' },
      { field: 'bathRooms', code: 'bathRoom' },
    ];

    filterConfigs.forEach(({ field, code }) => {
      const value = (propertySearchDto as any)[field];
      if (value > 0) {
        settingsFilters.push({
          settings: {
            $elemMatch: {
              propertyMasterSettingsCode: code,
              value: { $gte: value },
            },
          },
        });
      }
    });

    // featured property filter
    if (propertySearchDto.propertyUnique === 'featured') {
      settingsFilters.push({
        settings: {
          $elemMatch: {
            propertyMasterSettingsCode: 'featured',
            'value.show': true,
          },
        },
      });
    }

    // House rules filter
    if (propertySearchDto.houseRules) {
      settingsFilters.push({
        settings: {
          $elemMatch: {
            propertyMasterSettingsCode: 'houseRules',
            value: { $in: propertySearchDto.houseRules.split(',') },
          },
        },
      });
    }

    // Pets allowed filter
    if (propertySearchDto.pets) {
      settingsFilters.push({
        settings: {
          $elemMatch: {
            propertyMasterSettingsCode: 'houseRules',
            value: 'petsAllowed',
          },
        },
      });
    }

    // Discount filters
    if (discountType) {
      if (discountType === 'lastMinuteDeal') {
        // Calculate current date at start of day (UTC) if not provided
        const today =
          currentDate ||
          (() => {
            const date = new Date();
            date.setUTCHours(0, 0, 0, 0);
            return date;
          })();

        const todayISOString = today.toISOString().split('T')[0];

        settingsFilters.push({
          settings: {
            $elemMatch: {
              propertyMasterSettingsCode: 'instantDiscount',
              status: true,
              'value.startDate': { $exists: true, $ne: null, $lte: todayISOString },
              'value.endDate': { $exists: true, $ne: null, $gte: todayISOString },
              'value.value': { $exists: true, $ne: '0' },
            },
          },
        });
      } else {
        settingsFilters.push({
          settings: {
            $elemMatch: {
              propertyMasterSettingsCode: discountType,
              value: { $gt: 0 },
            },
          },
        });
      }
    }

    return settingsFilters;
  }

  /**
   * Build optimized MongoDB match conditions
   * Now includes geo-location filtering directly
   */
  private buildMatchConditions(
    propertySearchDto: PropertySearchDto,
    locationData: any, // Keep for backwards compatibility but make optional
    dateCalculations: DateCalculations,
    settingsFilters: any[],
    skipGeoFilter = false, // Skip geo-filter when using $geoNear as first stage
  ) {
    const { checkInDate, checkOutDate, hasCheckInOutDate } = dateCalculations;

    const matchConditions: any = {
      status: true,
      deleted: false,
      propertyStatus: 'activated',
      defaultPrice: { $ne: null },
      'settings.status': true,
      'address.geoLocation': { $exists: true, $ne: null },
    };
    // Add geo-location filtering directly in match stage (skip if using $geoNear)
    if (
      !skipGeoFilter &&
      propertySearchDto.neLat &&
      propertySearchDto.neLng &&
      propertySearchDto.swLat &&
      propertySearchDto.swLng
    ) {
      matchConditions['address.geoLocation'] = {
        $geoWithin: {
          $box: [
            [propertySearchDto.swLng, propertySearchDto.swLat],
            [propertySearchDto.neLng, propertySearchDto.neLat],
          ],
        },
      };
    }

    // Block dates validation for booking availability
    if (hasCheckInOutDate) {
      matchConditions.blockDates = {
        $not: {
          $elemMatch: {
            status: true,
            deleted: { $ne: true },
            $or: [
              // Block starts within search range
              { startDate: { $gte: checkInDate, $lt: checkOutDate } },
              // Block ends within search range
              { endDate: { $gt: checkInDate, $lte: checkOutDate } },
              // Block completely encompasses search range
              { startDate: { $lte: checkInDate }, endDate: { $gte: checkOutDate } },
            ],
          },
        },
      };
    }

    // Additional filters
    if (propertySearchDto.propertyType) {
      const propertyTypeIds = propertySearchDto.propertyType
        .split(',')
        .map((el) => new Types.ObjectId(el.trim()));
      matchConditions.propertyTypeId =
        propertyTypeIds.length === 1 ? propertyTypeIds[0] : { $in: propertyTypeIds };
    }

    if (propertySearchDto.propertyUnique && propertySearchDto.propertyUnique !== 'featured') {
      const propertyUniqueIds = propertySearchDto.propertyUnique
        ?.split(',')
        .map((el) => new Types.ObjectId(el));
      matchConditions.$or = [
        { propertyUniqueId: { $in: propertyUniqueIds } },
        { propertyTypeId: { $in: propertyUniqueIds } },
        { propertyExperienceId: { $in: propertyUniqueIds } },
        { propertyCategoryTypeId: { $in: propertyUniqueIds } },
      ];
    }

    if (propertySearchDto.typeOfPlace) {
      matchConditions.propertyAccommodationTypeId = {
        $in: propertySearchDto.typeOfPlace.split(',').map((el) => new Types.ObjectId(el)),
      };
    }

    if (propertySearchDto.amenities) {
      matchConditions.propertyAmenitiesId = {
        $in: propertySearchDto.amenities.split(',').map((el) => new Types.ObjectId(el)),
      };
    }

    // Apply settings filters
    if (settingsFilters.length > 0) {
      matchConditions.$and = settingsFilters;
    }

    // bookingHost filter
    if (propertySearchDto?.directBookingHost) {
      matchConditions.planType = 'SUBSCRIPTION';
    }

    // Title / property name search filter
    if (propertySearchDto?.searchTitle?.trim()) {
      const escapedTitle = propertySearchDto.searchTitle
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      // When searching by title, remove geo-filter so results are not limited to map bounds
      delete matchConditions['address.geoLocation'];
      matchConditions['address.geoLocation'] = { $exists: true, $ne: null };

      // Search in title and city
      const titleOrConditions = [
        { title: { $regex: escapedTitle, $options: 'i' } },
        { 'address.city': { $regex: escapedTitle, $options: 'i' } },
      ];

      if (!matchConditions.$or) {
        matchConditions.$or = titleOrConditions;
      } else {
        // $or already used by propertyUnique filter, combine with $and
        if (!matchConditions.$and) matchConditions.$and = [];
        matchConditions.$and.push({ $or: titleOrConditions });
      }
    }

    return matchConditions;
  }

  /**
   * Build discount value expression with optimized fallbacks
   */
  private buildDiscountValueExpression(discount: string) {
    // Pre-calculate the field path to avoid repeated string operations
    const discountField = `$propertyMasterSettings.${discount}`;

    return {
      $convert: {
        input: { $ifNull: [discountField, 0] },
        to: 'double',
        onError: 0,
      },
    };
  }
  /**
   * Build instant discount expression with optimized date validation
   * Validates that the current booking date falls within the instant discount validity period
   */
  private buildInstantDiscountExpression(currentDate: Date) {
    // const currentDate = new Date();
    // currentDate.setUTCHours(0, 0, 0, 0);

    return {
      $convert: {
        input: {
          $cond: {
            if: {
              $and: [
                { $ifNull: ['$propertyMasterSettings.instantDiscount', false] },
                { $ifNull: ['$propertyMasterSettings.instantDiscount.startDate', false] },
                { $ifNull: ['$propertyMasterSettings.instantDiscount.endDate', false] },
                // Validation: Current booking date must be within discount validity period
                // Current date >= discount start date
                {
                  $gte: [
                    currentDate,
                    {
                      $dateFromString: {
                        dateString: '$propertyMasterSettings.instantDiscount.startDate',
                        onError: new Date('9999-12-31'), // Future date if parsing fails
                      },
                    },
                  ],
                },
                // Current date <= discount end date
                {
                  $lte: [
                    currentDate,
                    {
                      $dateFromString: {
                        dateString: '$propertyMasterSettings.instantDiscount.endDate',
                        onError: new Date('1970-01-01'), // Past date if parsing fails
                      },
                    },
                  ],
                },
              ],
            },
            then: {
              $convert: {
                input: '$propertyMasterSettings.instantDiscount.value',
                to: 'double',
                onError: 0,
              },
            },
            else: 0,
          },
        },
        to: 'double',
        onError: 0,
      },
    };
  }

  /**
   * Build optimized extra guest fee expression with optimized object/primitive handling
   */
  private buildExtraGuestFeeExpression(guest: number) {
    return {
      $cond: {
        if: {
          $and: [
            { $eq: [{ $type: '$propertyMasterSettings.extraGuestFee' }, 'object'] },
            { $ne: ['$propertyMasterSettings.extraGuestFee.count', null] },
            { $ne: ['$propertyMasterSettings.extraGuestFee.amount', null] },
            {
              $gt: [
                guest,
                this.safeNumberConversion('$propertyMasterSettings.extraGuestFee.count', 'int', 0),
              ],
            },
          ],
        },
        then: {
          $multiply: [
            {
              $subtract: [
                guest,
                this.safeNumberConversion('$propertyMasterSettings.extraGuestFee.count', 'int', 0),
              ],
            },
            this.safeNumberConversion('$propertyMasterSettings.extraGuestFee.amount', 'double', 0),
          ],
        },
        else: 0,
      },
    };
  }

  /**
   * Create optimized safe number conversion expression
   */
  private safeNumberConversion(
    field: string,
    type: 'int' | 'double' = 'double',
    defaultValue: number = 0,
  ) {
    return {
      $convert: {
        input: field,
        to: type,
        onError: defaultValue,
      },
    };
  }

  /**
   * Build daily pricing expression with optimized price calculation
   */
  private buildDailyPricingExpression(checkInDate: string, guest: number) {
    return {
      date: {
        $dateAdd: {
          startDate: checkInDate,
          unit: 'day',
          amount: '$$dayOffset',
        },
      },
      basePrice: {
        $let: {
          vars: {
            currentDate: {
              $dateAdd: {
                startDate: checkInDate,
                unit: 'day',
                amount: '$$dayOffset',
              },
            },
          },
          in: {
            $let: {
              vars: {
                matched: {
                  $first: {
                    $filter: {
                      input: '$pricing',
                      as: 'p',
                      cond: {
                        $and: [
                          // Check if currentDate falls within price range (inclusive end date): startDate <= currentDate <= endDate
                          { $lte: ['$$p.startDate', '$$currentDate'] },
                          { $gte: ['$$p.endDate', '$$currentDate'] },
                        ],
                      },
                    },
                  },
                },
              },
              in: {
                $convert: {
                  input: { $ifNull: ['$$matched.price', '$defaultPrice'] },
                  to: 'double',
                  onError: '$defaultPrice',
                },
              },
            },
          },
        },
      },
      extraGuestFeePerDay: {
        $cond: {
          if: {
            $gt: [
              guest,
              {
                $convert: {
                  input: { $ifNull: ['$propertyMasterSettings.guestAllowed', guest] },
                  to: 'int',
                  onError: guest,
                },
              },
            ],
          },
          then: {
            $multiply: [
              {
                $subtract: [
                  guest,
                  {
                    $convert: {
                      input: { $ifNull: ['$propertyMasterSettings.guestAllowed', guest] },
                      to: 'int',
                      onError: guest,
                    },
                  },
                ],
              },
              {
                $divide: ['$extraGuestFee.amount', { $max: ['$extraGuestFee.count', 1] }],
              },
            ],
          },
          else: 0,
        },
      },
    };
  }

  /**
   * Build optimized MongoDB aggregation pipeline with reduced stages
   * Now includes geo-location filtering to eliminate separate DB call
   * Supports both $geoNear (for autocomplete/extendSearch) and $geoWithin (for regular searches)
   */
  private buildAggregationPipeline({
    propertySearchDto,
    dateCalculations,
    discountConfig,
    feesAndTaxData,
    userId,
    centerLat,
    centerLng,
    useGeoNear = false,
    maxDistance = null,
  }: any) {
    const { guest } = this.extractSearchParameters(propertySearchDto);
    const { checkInDate, checkOutDate, numberOfNights, hasCheckInOutDate } = dateCalculations;
    const { discount } = discountConfig;

    // Pre-calculate constants to avoid repetition
    const feesAndTax = {
      amount: +feesAndTaxData.amount,
      lesserGst: +feesAndTaxData.lesserGst,
      greaterGst: +feesAndTaxData.greaterGst,
    };

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0); // Set to midnight UTC for accurate date comparison
    const nights = hasCheckInOutDate ? numberOfNights : 1;
    // Build filters once
    const settingsFilters = this.buildSettingsFilters(
      propertySearchDto,
      guest,
      propertySearchDto.discounts,
      today,
    );

    const matchConditions = this.buildMatchConditions(
      propertySearchDto,
      null, // No longer need locationData
      dateCalculations,
      settingsFilters,
      useGeoNear, // Skip geo-filter if using $geoNear
    );

    // Build price range and discount filters
    const priceRangeConditions: Record<string, any> = {};
    const priceMin = propertySearchDto.priceMin ? +propertySearchDto.priceMin : null;
    const priceMax = propertySearchDto.priceMax ? +propertySearchDto.priceMax : null;
    if (priceMin && priceMax) {
      priceRangeConditions.pricePerNight = { $gte: priceMin, $lte: priceMax };
    } else if (priceMin) {
      priceRangeConditions.pricePerNight = { $gte: priceMin };
    } else if (priceMax) {
      priceRangeConditions.pricePerNight = { $lte: priceMax };
    }

    const page = Number(propertySearchDto.page) || 1;
    const pageSize = Number(propertySearchDto.pageSize);

    const discountFilters: Record<string, any> = {};
    let priceSortDirection: 1 | -1 | undefined;
    if (propertySearchDto?.sortBy === 'lowToHigh') {
      priceSortDirection = 1;
    } else if (propertySearchDto?.sortBy === 'highToLow') {
      priceSortDirection = -1;
    }

    return [
      // Stage 1: Use $geoNear for autocomplete/extendSearch, or $match for regular searches
      ...(useGeoNear
        ? [
            {
              $geoNear: {
                near: { type: 'Point', coordinates: [centerLng, centerLat] },
                distanceField: 'distance',
                ...(maxDistance && { maxDistance }),
                spherical: true,
                key: 'address.geoLocation',
                query: matchConditions,
                distanceMultiplier: 0.001, // Convert to kilometers
              },
            },
          ]
        : [{ $match: matchConditions }]),

      // Stage 1.5: Calculate distance using MongoDB operators (Haversine formula)
      // Formula: d = 2R * asin(sqrt(sin²(Δlat/2) + cos(lat1)*cos(lat2)*sin²(Δlng/2)))
      ...(!useGeoNear
        ? [
            {
              $addFields: {
                // Extract property coordinates
                _propLat: { $arrayElemAt: ['$address.geoLocation', 1] },
                _propLng: { $arrayElemAt: ['$address.geoLocation', 0] },
              },
            },
            {
              $addFields: {
                // Convert to radians and calculate deltas
                _lat1Rad: { $multiply: [centerLat, { $divide: [Math.PI, 180] }] },
                _lat2Rad: { $multiply: ['$_propLat', { $divide: [Math.PI, 180] }] },
                _dLatRad: {
                  $multiply: [{ $subtract: ['$_propLat', centerLat] }, { $divide: [Math.PI, 180] }],
                },
                _dLngRad: {
                  $multiply: [{ $subtract: ['$_propLng', centerLng] }, { $divide: [Math.PI, 180] }],
                },
              },
            },
            {
              $addFields: {
                // Haversine 'a': sin²(Δlat/2) + cos(lat1)*cos(lat2)*sin²(Δlng/2)
                _haversineA: {
                  $add: [
                    { $pow: [{ $sin: { $divide: ['$_dLatRad', 2] } }, 2] },
                    {
                      $multiply: [
                        { $cos: '$_lat1Rad' },
                        { $cos: '$_lat2Rad' },
                        { $pow: [{ $sin: { $divide: ['$_dLngRad', 2] } }, 2] },
                      ],
                    },
                  ],
                },
              },
            },
            {
              $addFields: {
                // Distance in km: 2 * R * asin(sqrt(a)), R = 6371 km
                distance: {
                  $multiply: [2, 6371, { $asin: { $sqrt: '$_haversineA' } }],
                },
              },
            },
            {
              $unset: [
                '_propLat',
                '_propLng',
                '_lat1Rad',
                '_lat2Rad',
                '_dLatRad',
                '_dLngRad',
                '_haversineA',
              ],
            },
          ]
        : []),

      // Stage 2: Calculate next available dates (optimized with reduced search range)
      ...(hasCheckInOutDate
        ? []
        : [
            {
              $addFields: {
                nextAvailableDate: {
                  $let: {
                    vars: {
                      // Start searching from today
                      searchStartDate: {
                        $dateTrunc: {
                          date: today,
                          unit: 'day',
                        },
                      },
                      activeBlocks: {
                        $filter: {
                          input: { $ifNull: ['$blockDates', []] },
                          as: 'block',
                          cond: {
                            // Include all blocks after today (endDate > today)
                            // This includes both currently active blocks and future blocks
                            $gt: [
                              { $dateTrunc: { date: '$$block.endDate', unit: 'day' } },
                              { $dateTrunc: { date: today, unit: 'day' } },
                            ],
                          },
                        },
                      },
                    },
                    in: {
                      $let: {
                        vars: {
                          sortedBlocks: {
                            $sortArray: {
                              input: '$$activeBlocks',
                              sortBy: { startDate: 1 },
                            },
                          },
                        },
                        in: {
                          $cond: {
                            if: { $eq: [{ $size: '$$sortedBlocks' }, 0] },
                            // No active blocks, next available is today
                            then: '$$searchStartDate',
                            else: {
                              // Search from today onwards for 200 days
                              $reduce: {
                                input: { $range: [0, 200] },
                                initialValue: null,
                                in: {
                                  $cond: {
                                    if: { $ne: ['$$value', null] },
                                    then: '$$value',
                                    else: {
                                      $let: {
                                        vars: {
                                          currentDate: {
                                            $dateTrunc: {
                                              date: {
                                                $dateAdd: {
                                                  startDate: '$$searchStartDate',
                                                  unit: 'day',
                                                  amount: '$$this',
                                                },
                                              },
                                              unit: 'day',
                                            },
                                          },
                                        },
                                        in: {
                                          $cond: {
                                            if: {
                                              $not: {
                                                $anyElementTrue: {
                                                  $map: {
                                                    input: '$$sortedBlocks',
                                                    as: 'block',
                                                    in: {
                                                      $and: [
                                                        {
                                                          // currentDate >= startDate (check-in date is included)
                                                          $gte: [
                                                            '$$currentDate',
                                                            {
                                                              $dateTrunc: {
                                                                date: '$$block.startDate',
                                                                unit: 'day',
                                                              },
                                                            },
                                                          ],
                                                        },
                                                        {
                                                          // currentDate < endDate (checkout date is NOT included)
                                                          $lt: [
                                                            '$$currentDate',
                                                            {
                                                              $dateTrunc: {
                                                                date: '$$block.endDate',
                                                                unit: 'day',
                                                              },
                                                            },
                                                          ],
                                                        },
                                                      ],
                                                    },
                                                  },
                                                },
                                              },
                                            },
                                            then: '$$currentDate',
                                            else: null,
                                          },
                                        },
                                      },
                                    },
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            {
              $match: {
                nextAvailableDate: { $ne: null },
              },
            },
            {
              $addFields: {
                dynamicCheckInDate: '$nextAvailableDate',
                dynamicCheckOutDate: {
                  $cond: {
                    if: { $ne: ['$nextAvailableDate', null] },
                    then: {
                      $dateAdd: {
                        startDate: { $dateTrunc: { date: '$nextAvailableDate', unit: 'day' } },
                        unit: 'day',
                        amount: 1,
                      },
                    },
                    else: null,
                  },
                },
                dynamicNumberOfNights: 1,
              },
            },
          ]),

      // Stage 3: Transform settings and pricing (simplified)
      {
        $addFields: {
          // Pre-calculate number of nights to avoid repetition
          _nights: {
            $cond: {
              if: hasCheckInOutDate,
              then: numberOfNights,
              else: { $ifNull: ['$dynamicNumberOfNights', 1] },
            },
          },
          propertyMasterSettings: {
            $arrayToObject: {
              $map: {
                input: {
                  $filter: {
                    input: '$settings',
                    as: 'setting',
                    cond: {
                      $and: [
                        { $eq: ['$$setting.status', true] },
                        { $ne: ['$$setting.propertyMasterSettingsCode', null] },
                        { $ne: ['$$setting.propertyMasterSettingsCode', ''] },
                        // Additional check for instantDiscount validity
                        {
                          $cond: {
                            if: {
                              $eq: ['$$setting.propertyMasterSettingsCode', 'instantDiscount'],
                            },
                            then: {
                              $let: {
                                vars: {
                                  startDate: {
                                    $dateFromString: {
                                      dateString: '$$setting.value.startDate',
                                      onError: new Date('9999-12-31'),
                                    },
                                  },
                                  endDate: {
                                    $dateFromString: {
                                      dateString: '$$setting.value.endDate',
                                      onError: new Date('1970-01-01'),
                                    },
                                  },
                                },
                                in: {
                                  $and: [
                                    { $ifNull: ['$$setting.value.startDate', false] },
                                    { $ifNull: ['$$setting.value.endDate', false] },
                                    { $gte: [today, '$$startDate'] },
                                    { $lte: [today, '$$endDate'] },
                                  ],
                                },
                              },
                            },
                            else: true,
                          },
                        },
                      ],
                    },
                  },
                },
                as: 'setting',
                in: {
                  k: '$$setting.propertyMasterSettingsCode',
                  v: '$$setting.value',
                },
              },
            },
          },
          pricing: {
            $filter: {
              input: { $ifNull: ['$managingPrices', []] },
              as: 'mp',
              cond: {
                $and: [
                  { $eq: ['$$mp.status', true] },
                  { $ne: ['$$mp.deleted', true] },
                  {
                    // Price range overlaps with booking period: startDate < checkOutDate AND endDate >= checkInDate
                    $lte: [
                      '$$mp.startDate',
                      {
                        $cond: {
                          if: hasCheckInOutDate,
                          then: { $dateTrunc: { date: new Date(checkOutDate), unit: 'day' } },
                          else: '$dynamicCheckOutDate',
                        },
                      },
                    ],
                  },
                  {
                    $gte: [
                      '$$mp.endDate',
                      {
                        $cond: {
                          if: hasCheckInOutDate,
                          then: { $dateTrunc: { date: new Date(checkInDate), unit: 'day' } },
                          else: '$dynamicCheckInDate',
                        },
                      },
                    ],
                  },
                ],
              },
            },
          },
        },
      },

      // Stage 3: Special gateway filter (only if needed)
      ...(propertySearchDto?.specialGateway
        ? this.buildSpecialGatewayStages(propertySearchDto)
        : []),

      // Stage 4: Calculate all pricing values in single comprehensive stage
      {
        $addFields: {
          // Basic calculations
          discountType: discount,
          discountValue: {
            $cond: [
              { $eq: [discount, 'NO_DISCOUNT'] },
              0,
              this.buildDiscountValueExpression(discount),
            ],
          },
          instantDiscount: this.buildInstantDiscountExpression(today),
          extraGuestFee: this.buildExtraGuestFeeExpression(guest),

          // Constants
          lesserGst: feesAndTax.lesserGst,
          greaterGst: feesAndTax.greaterGst,
          checkAmount: feesAndTax.amount,

          // Sorting helpers
          // Priority: 1=HH_MANAGED (managed by HomeyHuts), 3=everything else
          // Channel manager properties are ranked within the default group
          // by isChannelManagerActive (desc) in the $sort stage
          serviceSortOrder: {
            $switch: {
              branches: [{ case: { $eq: ['$planType', 'HH_MANAGED'] }, then: 1 }],
              default: 3,
            },
          },
          uniqueFeatureCount: { $size: { $ifNull: ['$propertyUniqueId', []] } },
          isChannelManagerActive: {
            $switch: {
              branches: [
                { case: { $eq: ['$IsChannelManager', true] }, then: 1 },
                { case: { $eq: ['$IsChannelManager', false] }, then: 0 },
              ],
              default: 0,
            },
          },

          // Daily pricing and calculations
          dateRange: hasCheckInOutDate
            ? {
                $map: {
                  input: { $range: [0, numberOfNights] },
                  as: 'dayOffset',
                  in: this.buildDailyPricingExpression(checkInDate, guest),
                },
              }
            : {
                $map: {
                  input: { $range: [0, { $ifNull: ['$dynamicNumberOfNights', 1] }] },
                  as: 'dayOffset',
                  in: {
                    $let: {
                      vars: {
                        dynamicCheckIn: { $ifNull: ['$dynamicCheckInDate', checkInDate] },
                      },
                      in: this.buildDailyPricingExpression('$$dynamicCheckIn', guest),
                    },
                  },
                },
              },
        },
      },

      // Stage 5: Calculate totals and pricing in one stage
      {
        $addFields: {
          totalBasePrice: { $sum: '$dateRange.basePrice' },
          totalExtraGuestFee: { $multiply: ['$extraGuestFee', numberOfNights] },
          totalBeforeDiscount: {
            $add: [
              { $sum: '$dateRange.basePrice' },
              { $multiply: ['$extraGuestFee', numberOfNights] },
            ],
          },

          // Calculate everything in nested $let expressions for optimal performance
          finalPricing: {
            $let: {
              vars: {
                totalBeforeDiscount: {
                  $add: [
                    { $sum: '$dateRange.basePrice' },
                    { $multiply: ['$extraGuestFee', numberOfNights] },
                  ],
                },
                discountPercent: {
                  $add: [
                    { $convert: { input: '$discountValue', to: 'double', onError: 0 } }, // based on number of nights
                    { $convert: { input: '$instantDiscount', to: 'double', onError: 0 } },
                  ],
                },
              },
              in: {
                $let: {
                  vars: {
                    totalDiscountAmount: {
                      $multiply: ['$$totalBeforeDiscount', { $divide: ['$$discountPercent', 100] }],
                    },
                    totalPriceAfterDiscount: {
                      $subtract: [
                        '$$totalBeforeDiscount',
                        {
                          $multiply: [
                            '$$totalBeforeDiscount',
                            { $divide: ['$$discountPercent', 100] },
                          ],
                        },
                      ],
                    },
                  },
                  in: {
                    $let: {
                      vars: {
                        taxPercentage: {
                          $cond: {
                            if: {
                              $gt: [
                                { $divide: ['$$totalPriceAfterDiscount', '$_nights'] },
                                '$checkAmount',
                              ],
                            },
                            then: '$greaterGst',
                            else: '$lesserGst',
                          },
                        },
                      },
                      in: {
                        totalDiscountAmount: '$$totalDiscountAmount',
                        totalPriceAfterDiscount: '$$totalPriceAfterDiscount',
                        taxPercentage: '$$taxPercentage',
                        taxAmount: {
                          $multiply: [
                            '$$totalPriceAfterDiscount',
                            { $divide: ['$$taxPercentage', 100] },
                          ],
                        },
                        totalPrice: {
                          $add: [
                            '$$totalPriceAfterDiscount',
                            {
                              $multiply: [
                                '$$totalPriceAfterDiscount',
                                { $divide: ['$$taxPercentage', 100] },
                              ],
                            },
                          ],
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },

      // Stage 6: Extract calculated values from nested object
      {
        $addFields: {
          totalDiscountAmount: '$finalPricing.totalDiscountAmount',
          totalPriceAfterDiscount: '$finalPricing.totalPriceAfterDiscount',
          taxPercentage: '$finalPricing.taxPercentage',
          taxAmount: '$finalPricing.taxAmount',
          totalPrice: '$finalPricing.totalPrice',
          pricePerNight: {
            $cond: {
              if: { $gt: ['$_nights', 1] },
              then: { $divide: ['$finalPricing.totalPrice', { $max: ['$_nights', 1] }] },
              else: '$finalPricing.totalPrice',
            },
          },
        },
      },

      // Stage 7: Add calculated flags for filtering
      {
        $addFields: {
          lastMinuteDeal: {
            $cond: [
              { $gt: [{ $convert: { input: '$instantDiscount', to: 'double', onError: 0 } }, 0] }, // condition
              true,
              false,
            ],
          },
          totalappliedDiscount: {
            $add: [
              { $convert: { input: '$instantDiscount', to: 'double', onError: 0 } },
              { $convert: { input: '$discountValue', to: 'double', onError: 0 } },
            ],
          },
          hotPrice: {
            $cond: {
              if: { $lt: [{ $add: ['$instantDiscount', '$discountValue'] }, 10] },
              then: false,
              else: true,
            },
          },
        },
      },

      // Stage 8: Apply price range and discount filters
      ...(Object.keys(priceRangeConditions).length > 0 ||
      propertySearchDto?.hotPrice === 'instantDiscount'
        ? [
            {
              $match: {
                ...priceRangeConditions,
                ...discountFilters,
                ...(propertySearchDto?.hotPrice === 'instantDiscount' ? { hotPrice: true } : {}),
              },
            },
          ]
        : []),

      // Stage 9: Sort
      // For state/country searches, distance from the center is the primary sort key —
      // showing geographically nearest properties first is more relevant at large-region
      // scale than surfacing plan-type preference. The serviceSortOrder tiebreaker is
      // still applied within each distance band via secondary sort fields.
      // For all other place types, serviceSortOrder (HH_MANAGED first) remains the
      // primary sort key to surface managed properties at the top.
      {
        $sort: {
          ...(priceSortDirection !== undefined ? { pricePerNight: priceSortDirection } : {}),
          ...(propertySearchDto?.propertyUnique === 'featured'
            ? { 'propertyMasterSettings.featured.sortOrder': 1 }
            : {}),
          ...(STATE_LIKE_PLACE_TYPES.has(propertySearchDto?.placeType)
            ? {
                // State/country: distance first, then quality signals, then plan type
                serviceSortOrder: 1,
                isChannelManagerActive: -1,
                distance: 1,
                hotPrice: -1,
              }
            : {
                // City/locality/other: plan type first, then distance and quality signals
                serviceSortOrder: 1, // 1=HH_MANAGED first, 3=all others
                isChannelManagerActive: -1, // active channel manager properties before inactive
                distance: 1,
                hotPrice: -1,
              }),
          ...(priceSortDirection === undefined ? { pricePerNight: 1 } : {}),
          totalDiscountAmount: -1,
          uniqueFeatureCount: -1,
          propertyViewCount: -1,
          createdAt: -1,
        },
      },
      // Stage 11: Pre-calculate common values to avoid repetition in projection
      {
        $addFields: {
          userLiked: {
            $filter: {
              input: '$userLikes',
              as: 'like',
              cond: { $eq: ['$$like.userId', userId] },
            },
          },

          // Pre-calculate total price after discount
          _totalAfterDiscount: { $subtract: ['$totalBeforeDiscount', '$totalDiscountAmount'] },
          // Pre-calculate total with tax
          _totalWithTax: {
            $add: [{ $subtract: ['$totalBeforeDiscount', '$totalDiscountAmount'] }, '$taxAmount'],
          },
          // Pre-calculate strike through price
          _strikeThroughPrice: { $add: ['$totalBeforeDiscount', '$taxAmount'] },
        },
      },
      // Stage 12: Final projection (now using pre-calculated values)
      {
        $project: {
          ...this.buildFinalProjection(
            checkInDate,
            checkOutDate,
            numberOfNights,
            hasCheckInOutDate,
          ),
        },
      },
      // Stage 13: Pagination with facet
      {
        $facet: {
          metadata: [{ $count: 'totalCount' }],
          data: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
        },
      },

      // Stage 14: Final result formatting
      {
        $project: {
          totalCount: { $first: '$metadata.totalCount' },
          totalPages: {
            $ceil: {
              $divide: [{ $first: '$metadata.totalCount' }, propertySearchDto?.pageSize],
            },
          },
          data: 1,
        },
      },
    ];
  }

  /**
   * Build special gateway stages if needed
   */
  private buildSpecialGatewayStages(propertySearchDto: any) {
    const stages = [];

    if (propertySearchDto.specialGateway.includes('destinationWedding')) {
      stages.push({
        $lookup: {
          from: 'propertytypedocuments',
          localField: 'propertyTypeId',
          foreignField: '_id',
          as: 'propertyTypeData',
        },
      });
    }

    if (propertySearchDto.specialGateway.includes('romanticGetaway')) {
      stages.push({
        $lookup: {
          from: 'propertyuniquedocuments',
          localField: 'propertyUniqueId',
          foreignField: '_id',
          as: 'propertyUniqueness',
        },
      });
    }

    stages.push({
      $match: {
        $or: [
          ...(propertySearchDto.specialGateway.includes('destinationWedding')
            ? [{ 'propertyTypeData.code': 'destinationWedding' }]
            : []),
          ...(propertySearchDto.specialGateway.includes('romanticGetaway')
            ? [{ 'propertyUniqueness.code': 'romanticGetaway' }]
            : []),
          ...(propertySearchDto.specialGateway.includes('celebrations')
            ? [{ 'propertyMasterSettings.houseRules': 'partiesEventsAllowed' }]
            : []),
        ],
      },
    });

    return stages;
  }

  /**
   * Build optimized final projection with pre-calculated values
   */
  private buildFinalProjection(
    checkInDate: Date,
    checkOutDate: Date,
    numberOfNights: number,
    hasCheckInOutDate: boolean,
  ) {
    return {
      _id: 1,
      // finalPricing: '$finalPricing',
      // // extraGuestFee: '$extraGuestFee',
      // instantDiscount: '$instantDiscount',
      // propertyMasterSettings: 1,
      propertySerialId: 1,
      title: 1,
      bed: this.safeNumberConversion('$propertyMasterSettings.bed', 'int', 0),
      distance: 1,
      // checkAmount: 1,
      userLiked: {
        $cond: {
          if: { $gt: [{ $size: { $ifNull: ['$userLiked', []] } }, 0] },
          then: true,
          else: false,
        },
      },
      planType: 1,
      isChannelManger: '$isChannelManagerActive',
      guestAllowed: this.safeNumberConversion('$propertyMasterSettings.guestAllowed', 'int', 2),
      bedRoom: this.safeNumberConversion('$propertyMasterSettings.bedRoom', 'int', 0),
      bathRoom: this.safeNumberConversion('$propertyMasterSettings.bathRoom', 'int', 0),
      createdAt: 1,
      propertyAddress: {
        city: '$address.city',
        state: '$address.state',
        country: '$address.country',
        geoLocation: '$address.geoLocation',
        distance: '$distance',
      },
      // nextAvailableDate: 1,
      // dynamicCheckInDate: 1,
      // dynamicCheckOutDate: 1,
      priceDetails: {
        fromDate: {
          $cond: {
            if: hasCheckInOutDate,
            then: {
              $dateTrunc: {
                date: new Date(checkInDate),
                unit: 'day',
              },
            },
            else: '$nextAvailableDate',
          },
        },
        toDate: {
          $cond: {
            if: hasCheckInOutDate,
            then: {
              $dateTrunc: {
                date: new Date(checkOutDate),
                unit: 'day',
              },
            },
            else: '$dynamicCheckOutDate',
          },
        },
        pricePerNight: {
          $round: [
            {
              $cond: {
                if: { $and: [{ $gt: ['$_nights', 1] }, { $gt: ['$totalBeforeDiscount', 0] }] },
                then: { $divide: ['$_totalAfterDiscount', { $max: ['$_nights', 1] }] },
                else: '$_totalAfterDiscount',
              },
            },
            2,
          ],
        },
        strikeThroughtPrice: { $round: ['$_strikeThroughPrice', 2] },
        perNightPriceIncAll: {
          $round: [
            {
              $cond: {
                if: { $and: [{ $gt: ['$_nights', 1] }, { $gt: ['$_totalWithTax', 0] }] },
                then: { $divide: ['$_totalWithTax', { $max: ['$_nights', 1] }] },
                else: '$_totalWithTax',
              },
            },
            2,
          ],
        },
        perNightStrikeThroughPriceIncAll: {
          $round: [
            {
              $cond: {
                if: { $gt: ['$_nights', 1] },
                then: { $divide: ['$_strikeThroughPrice', { $max: ['$_nights', 1] }] },
                else: '$_strikeThroughPrice',
              },
            },
            2,
          ],
        },
        totalPrice: { $round: ['$_totalWithTax', 2] },
        breakdown: [
          {
            label: {
              $concat: [
                '₹',
                {
                  $toString: {
                    $round: [
                      {
                        $divide: ['$_totalAfterDiscount', { $max: ['$_nights', 1] }],
                      },
                      2,
                    ],
                  },
                },
                ' x ',
                { $toString: { $max: ['$_nights', 1] } },
                ' nights',
              ],
            },
            value: { $concat: ['₹', { $toString: { $round: ['$_totalAfterDiscount', 2] } }] },
            subText: {
              $cond: {
                if: { $gt: ['$totalDiscountAmount', 0] },
                then: {
                  value: {
                    $concat: [
                      'Discount -₹',
                      { $toString: { $round: ['$totalDiscountAmount', 2] } },
                    ],
                  },
                  color: 'success',
                },
                else: {
                  value: null,
                  color: 'success',
                },
              },
            },
            color: 'success',
          },
          {
            label: 'Taxes',
            value: { $concat: ['₹', { $toString: { $round: ['$taxAmount', 2] } }] },
            color: 'success',
          },
        ],
        dateRange: {
          $map: {
            input: '$dateRange',
            as: 'day',
            in: {
              date: '$$day.date',
              discount: {
                $multiply: [
                  '$$day.basePrice',
                  { $divide: [{ $add: ['$discountValue', '$instantDiscount'] }, 100] },
                ],
              },
              price: '$$day.basePrice',
            },
          },
        },
      },
      // lastMinuteDeal: 1,
      hotPrice: 1,
      serviceSortOrder: 1,
      // featuredSortOrder: "$propertyMasterSettings.featured.sortOrder",
      shareCount: 1,
      viewCount: 1,
      likeCount: 1,
      ratingSummary: 1,
      propertyFiles: {
        $map: {
          input: {
            $filter: {
              input: '$files',
              as: 'file',
              cond: {
                $and: [
                  { $eq: ['$$file.status', true] },
                  { $ne: ['$$file.type', 'property_verification'] },
                ],
              },
            },
          },
          as: 'file',
          in: {
            name: '$$file.name',
            type: '$$file.type',
            fileUrl: '$$file.fileUrl',
            fileOrder: '$$file.fileOrder',
          },
        },
      },
    };
  }

  /**
   * Execute aggregation with proper error handling and performance monitoring
   */
  private async executeAggregation(pipeline: any[], debug = false) {
    const startTime = Date.now();
    try {
      // Debug: Log match conditions if debug flag is true
      if (debug) {
        const matchStages = pipeline.filter((stage) => stage.$match || stage.$geoNear);
      }

      // Add allowDiskUse for large result sets and set maxTimeMS
      const result = await this.propertyRepository.aggregate(pipeline, {
        allowDiskUse: true,
        maxTimeMS: 10000, // 10 second timeout
      });
      const executionTime = Date.now() - startTime;
      console.log(
        `Aggregation executed in ${executionTime}ms, returned ${result[0]?.data?.length || 0} properties`,
      );
      return result;
    } catch (error) {
      console.error('Aggregation execution failed:', error);
      throw error;
    }
  }

  /**
   * Format final search results with enhanced property data
   * Updated to use data directly from aggregation pipeline (no more locationData dependency)
   */
  private formatSearchResults({
    properties,
    propertySearchDto,
    centerLat,
    centerLng,
    isFallback,
    mapBounds,
    mapCenter,
    suggestedBounds,
    suggestedMapCenter,
    originalBounds,
    autoExpandMap,
    hasOutsideResults,
    insideResultCount,
    outsideResultCount,
    expansionKm,
    expansionExhausted,
    maxExpansionKm,
  }: any) {
    const { data: propertyList, ...rest } = properties;

    // All address and distance data is now directly in the property objects from aggregation
    const formattedPropertyList = propertyList.map((property: any) => {
      const hasStrikeThrough =
        property?.priceDetails?.strikeThroughtPrice !== property?.priceDetails?.totalPrice;

      return {
        ...property,
        ...(hasStrikeThrough
          ? {}
          : {
              priceDetails: {
                ...property?.priceDetails,
                strikeThroughtPrice: 0,
                totalStrikeThroughPrice: 0,
                perNightStrikeThroughPriceIncAll: 0,
              },
            }),
      };
    });

    // Calculate max distance from the property list itself
    const maxPropDisFromCenter =
      propertyList.length > 0 ? Math.max(...propertyList.map((p: any) => p.distance || 0)) : 0;

    const isExtendSearch = propertySearchDto.extendSearch === 'true';
    const isAutocomplete = propertySearchDto?.searchType === 'autocomplete';

    // Only calculate bounds and map center if needed for autocomplete or extend search
    let mapMetaData: any = { searchType: propertySearchDto?.searchType };

    if (isAutocomplete || isExtendSearch) {
      const boundsV2 =
        mapBounds ??
        getBoundFromDis(
          centerLat,
          centerLng,
          maxPropDisFromCenter,
          propertySearchDto,
          propertySearchDto?.placeType,
        );
      const resolvedMapCenter = mapCenter ?? calculateCenterLocation(boundsV2.bounds);
      const resolvedSuggestedMapCenter =
        suggestedMapCenter ??
        (suggestedBounds ? calculateCenterLocation(suggestedBounds) : undefined);

      // Compute listingBounds — tight bounding box around all returned properties
      // with padding already applied by getFittedBoundsFromProperties() (12% via FITTED_SPAN_MULTIPLIER).
      // The frontend uses this to fit the map viewport to actual listing positions.
      const listingBoundsPayload =
        propertyList.length > 0 ? getFittedBoundsFromProperties(propertyList) : null;

      mapMetaData = {
        mapCenter: resolvedMapCenter,
        mapBounds: boundsV2,
        searchType: propertySearchDto?.searchType,
        isFallback: isFallback,
        originalBounds: originalBounds,
        suggestedBounds: suggestedBounds,
        suggestedMapCenter: resolvedSuggestedMapCenter,
        autoExpandMap: autoExpandMap,
        hasOutsideResults: hasOutsideResults,
        insideResultCount: insideResultCount,
        outsideResultCount: outsideResultCount,
        expansionKm: expansionKm,
        ...(expansionExhausted && { expansionExhausted, maxExpansionKm }),
        // listingBounds: tight-fitted bounds around actual listing positions (with 12% padding).
        // Frontend should prefer this for viewport fitting over suggestedBounds/mapBounds.
        ...(listingBoundsPayload && { listingBounds: listingBoundsPayload.bounds }),
      };
    }

    return {
      ...rest,
      page: propertySearchDto.page,
      pageSize: propertySearchDto.pageSize,
      totalPages: Math.ceil(properties?.totalPages) || 1,
      mapMetaData,
      data: formattedPropertyList,
    };
  }

  /**
   * @deprecated This is the old property search method that makes multiple DB calls.
   * Use propertySearchV3 instead which consolidates all queries into a single optimized aggregation pipeline.
   * This method is kept for backward compatibility but should be migrated to propertySearchV3.
   */
  async propertySearch(propertySearchDto: PropertySearchDto, userId) {
    const {
      adults = 0,
      children = 0,
      checkIn,
      checkOut,
      searchType,
      extendSearch,
    } = propertySearchDto;
    const guest = Number(adults) + Number(children);

    const hasCheckInOutDate = !!checkIn && !!checkOut;
    const checkInDate = hasCheckInOutDate ? new Date(checkIn) : null;
    const checkOutDate = hasCheckInOutDate ? new Date(checkOut) : null;

    const numberOfNights = hasCheckInOutDate
      ? Math.floor(Math.abs(checkOutDate.getTime() - checkInDate.getTime()) / (1000 * 60 * 60 * 24))
      : 1;

    const isExtendSearch = extendSearch === 'true';

    const discountMapping = {
      weeklyDiscount: 'weeklyDiscount',
      monthlyDiscount: 'monthlyDiscount',
      moreThanMonthDiscount: 'threeOrMoreDiscount',
    };

    const today = new Date();

    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: +feesAndTaxData.amount };

    const locationResult: any = await this.getLocationResults({
      searchType,
      bounds: {
        neLat: propertySearchDto.neLat!,
        neLng: propertySearchDto.neLng!,
        swLat: propertySearchDto.swLat!,
        swLng: propertySearchDto.swLng!,
      },
      isExtendSearch,
    });

    const { propertyIds, propertyAddressData } = locationResult.propertyAddress.reduce(
      (acc, { propertyId, city, state, country, geoLocation, distance }) => {
        acc.propertyIds.push(propertyId);
        acc.propertyAddressData[propertyId] = { city, state, country, geoLocation, distance };
        return acc;
      },
      { propertyIds: [], propertyAddressData: {} },
    );

    const distances = propertyIds.map((id) => propertyAddressData[id].distance);

    const pipeline = [
      {
        $match: {
          _id: {
            $in: propertyIds,
          },
          propertyStatus: 'activated',
          defaultPrice: { $ne: null },
          ...(propertySearchDto?.propertyType
            ? {
                propertyTypeId: {
                  $in: propertySearchDto.propertyType.split(',').map((el) => new ObjectId(el)),
                },
              }
            : {}),
          ...(propertySearchDto?.propertyUnique
            ? {
                propertyUniqueId: {
                  $in: propertySearchDto.propertyUnique.split(',').map((el) => new ObjectId(el)),
                },
              }
            : {}),
          ...(propertySearchDto?.typeOfPlace
            ? {
                propertyAccommodationTypeId: {
                  $in: propertySearchDto.typeOfPlace.split(',').map((el) => new ObjectId(el)),
                },
              }
            : {}),
          ...(propertySearchDto?.amenities
            ? {
                propertyAmenitiesId: {
                  $in: propertySearchDto.amenities.split(',').map((el) => new ObjectId(el)),
                },
              }
            : {}),
        },
      },
      hasCheckInOutDate
        ? {
            $lookup: {
              from: 'propertyblockdatedocuments',
              let: {
                propertyId: '$_id',
                checkIn: { $dateTrunc: { date: checkInDate, unit: 'day' } },
                checkOut: { $dateTrunc: { date: checkOutDate, unit: 'day' } },
              },
              pipeline: [
                {
                  $match: {
                    status: true,
                    $expr: {
                      $and: [
                        { $eq: ['$propertyId', '$$propertyId'] },
                        {
                          $or: [
                            {
                              $and: [
                                {
                                  $lt: [
                                    { $dateTrunc: { date: '$startDate', unit: 'day' } },
                                    '$$checkOut',
                                  ],
                                },
                                {
                                  $gt: [
                                    { $dateTrunc: { date: '$endDate', unit: 'day' } },
                                    '$$checkIn',
                                  ],
                                },
                              ],
                            },
                            {
                              $and: [
                                {
                                  $lt: [
                                    { $dateTrunc: { date: '$startDate', unit: 'day' } },
                                    '$$checkOut',
                                  ],
                                },
                                {
                                  $gte: [
                                    { $dateTrunc: { date: '$startDate', unit: 'day' } },
                                    '$$checkIn',
                                  ],
                                },
                              ],
                            },
                          ],
                        },
                      ],
                    },
                  },
                },
                {
                  $project: {
                    _id: 0,
                    blockDates: {
                      startDate: '$startDate',
                      endDate: '$endDate',
                    },
                  },
                },
              ],
              as: 'propertyDates',
            },
          }
        : {
            $lookup: {
              from: 'propertyblockdatedocuments',
              localField: '_id',
              foreignField: 'propertyId',
              as: 'propertyDates',
              pipeline: [
                {
                  $match: {
                    startDate: {
                      $ne: null,
                    },
                    endDate: {
                      $ne: null,
                    },
                    status: true,
                    $expr: {
                      $gte: [
                        {
                          $dateTrunc: {
                            date: '$startDate',
                            unit: 'day',
                          },
                        },
                        {
                          $dateTrunc: {
                            date: today,
                            unit: 'day',
                          },
                        },
                      ],
                    },
                  },
                },
                {
                  $sort: { startDate: 1 },
                },
                {
                  $project: {
                    _id: 0,
                    startDate: 1,
                  },
                },
              ],
            },
          },
      {
        $match: {
          'propertyDates.blockDates': { $exists: false },
        },
      },
      {
        $addFields: {
          nextAvailableDate: {
            $reduce: {
              input: '$propertyDates.startDate',
              initialValue: {
                $toDate: {
                  $dateToString: {
                    format: '%Y-%m-%d',
                    date: new Date(),
                  },
                },
              },
              in: {
                $cond: [
                  {
                    $eq: [
                      { $dateToString: { format: '%Y-%m-%dT00:00:00.000Z', date: '$$this' } },
                      {
                        $dateToString: {
                          format: '%Y-%m-%dT00:00:00.000Z',
                          date: '$$value',
                        },
                      },
                    ],
                  },
                  { $add: ['$$value', 24 * 60 * 60 * 1000] },
                  '$$value',
                ],
              },
            },
          },
        },
      },
      hasCheckInOutDate
        ? {
            $set: {
              checkInAndCheckOut: {
                checkIn: checkInDate,
                checkOut: checkOutDate,
              },
              numberOfNights: numberOfNights,
            },
          }
        : {
            $set: {
              checkInAndCheckOut: {
                $let: {
                  vars: {
                    computedCheckIn: {
                      $ifNull: ['$nextAvailableDate', today],
                    },
                  },
                  in: {
                    checkIn: '$$computedCheckIn',
                    checkOut: {
                      $dateAdd: {
                        startDate: '$$computedCheckIn',
                        unit: 'day',
                        amount: 1,
                      },
                    },
                  },
                },
              },
              numberOfNights: 1,
            },
          },
      {
        $set: {
          checkIn: '$checkInAndCheckOut.checkIn',
          checkOut: '$checkInAndCheckOut.checkOut',
          propertyId: { toString: '$_id' },
        },
      },
      {
        $lookup: {
          from: 'propertysettingsdocuments',
          localField: '_id',
          foreignField: 'propertyId',
          as: 'propertySettings',
          let: { propertyId: '$_id' },
          pipeline: [
            {
              $match: {
                status: true,
              },
            },
            {
              $lookup: {
                from: 'propertymastersettingsdocuments',
                let: { masterSettingsId: '$propertyMasterSettingsId' },
                pipeline: [
                  {
                    $match: {
                      $expr: { $eq: ['$_id', '$$masterSettingsId'] },
                    },
                  },
                ],
                as: 'propertyMasterSettings',
              },
            },
            {
              $unwind: '$propertyMasterSettings',
            },
            {
              $facet: {
                bedRoom: [
                  { $match: { 'propertyMasterSettings.code': 'bedRoom' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                bed: [
                  { $match: { 'propertyMasterSettings.code': 'bed' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                bathRoom: [
                  { $match: { 'propertyMasterSettings.code': 'bathRoom' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                guestAllowed: [
                  { $match: { 'propertyMasterSettings.code': 'guestAllowed' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                houseRules: [
                  { $match: { 'propertyMasterSettings.code': 'houseRules' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                threeOrMoreDiscount: [
                  { $match: { 'propertyMasterSettings.code': 'moreThanMonthDiscount' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                weeklyDiscount: [
                  { $match: { 'propertyMasterSettings.code': 'weeklyDiscount' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                monthlyDiscount: [
                  { $match: { 'propertyMasterSettings.code': 'monthlyDiscount' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                instantDiscount: [
                  { $match: { 'propertyMasterSettings.code': 'instantDiscount' } },
                  {
                    $project: {
                      value: {
                        $cond: {
                          if: { $eq: ['$value', null] },
                          then: null,
                          else: '$value',
                        },
                      },
                    },
                  },
                  { $limit: 1 },
                ],
                isFirstBookingDiscount: [
                  { $match: { 'propertyMasterSettings.code': 'isFirstBookingDiscount' } },
                  { $limit: 1 },
                ],
                extraGuestFee: [
                  { $match: { 'propertyMasterSettings.code': 'extraGuestFee' } },
                  { $limit: 1 },
                ],
                managedServiceType: [
                  { $match: { 'propertyMasterSettings.code': 'managedservicetype' } },
                  {
                    $project: {
                      value: {
                        $switch: {
                          branches: [
                            { case: { $eq: ['$value', 'half-service'] }, then: 1 },
                            { case: { $eq: ['$value', 'diy'] }, then: 2 },
                          ],
                          default: 3,
                        },
                      },
                    },
                  },
                  { $limit: 1 },
                ],
                shortTermCancellationPolicy: [
                  { $match: { 'propertyMasterSettings.code': 'standardCancellationPolicy' } },
                  { $limit: 1 },
                ],
                longTermCancellationPolicy: [
                  { $match: { 'propertyMasterSettings.code': 'longTermCancellationPolicy' } },
                  { $limit: 1 },
                ],
              },
            },
            {
              $project: {
                bed: {
                  $first: '$bed.value',
                },
                bedRoom: {
                  $first: '$bedRoom.value',
                },
                bathRoom: {
                  $first: '$bathRoom.value',
                },
                guestAllowed: {
                  $first: '$guestAllowed.value',
                },
                extraGuestFee: {
                  $first: '$extraGuestFee.value',
                },
                managedServiceType: {
                  $first: '$managedServiceType.value',
                },
                houseRules: {
                  $first: '$houseRules.value',
                },
                threeOrMoreDiscount: {
                  $first: '$threeOrMoreDiscount.value',
                },
                weeklyDiscount: {
                  $first: '$weeklyDiscount.value',
                },
                monthlyDiscount: {
                  $first: '$monthlyDiscount.value',
                },
                instantDiscount: {
                  $first: '$instantDiscount.value',
                },
              },
            },
          ],
        },
      },
      {
        $addFields: {
          weeklyDiscount: {
            $first: '$propertySettings.weeklyDiscount',
          },
          monthlyDiscount: {
            $first: '$propertySettings.monthlyDiscount',
          },
          threeOrMoreDiscount: {
            $first: '$propertySettings.threeOrMoreDiscount',
          },
        },
      },
      {
        $match: {
          ...(guest ? { 'propertySettings.guestAllowed': { $gte: guest } } : {}),
          ...(propertySearchDto?.beds
            ? { 'propertySettings.bed': { $gte: propertySearchDto?.beds } }
            : {}),
          ...(propertySearchDto?.bathRooms
            ? { 'propertySettings.bathRoom': { $gte: propertySearchDto?.bathRooms } }
            : {}),
          ...(propertySearchDto?.bedRooms
            ? { 'propertySettings.bedRoom': { $gte: propertySearchDto?.bedRooms } }
            : {}),
          ...(propertySearchDto?.discounts && propertySearchDto?.discounts !== 'lastMinuteDeal'
            ? {
                [`propertySettings.${discountMapping[propertySearchDto.discounts]}`]: { $gt: 0 },
              }
            : {}),
          ...(propertySearchDto?.houseRules
            ? { 'propertySettings.houseRules': { $in: propertySearchDto.houseRules.split(',') } }
            : {}),
          ...(propertySearchDto?.directBookingHost ? { planType: 'SUBSCRIPTION' } : {}),
        },
      },
      ...(propertySearchDto?.specialGateway
        ? [
            ...(propertySearchDto.specialGateway.includes('destinationWedding')
              ? [
                  {
                    $lookup: {
                      from: 'propertytypedocuments',
                      localField: 'propertyTypeId',
                      foreignField: '_id',
                      as: 'propertyTypeData',
                    },
                  },
                ]
              : []),
            ...(propertySearchDto.specialGateway.includes('romanticGetaway')
              ? [
                  {
                    $lookup: {
                      from: 'propertyuniquedocuments',
                      localField: 'propertyUniqueId',
                      foreignField: '_id',
                      as: 'propertyUniqueness',
                    },
                  },
                ]
              : []),
            {
              $match: {
                $or: [
                  ...(propertySearchDto.specialGateway.includes('destinationWedding')
                    ? [{ 'propertyTypeData.code': 'destinationWedding' }]
                    : []),
                  ...(propertySearchDto.specialGateway.includes('romanticGetaway')
                    ? [{ 'propertyUniqueness.code': 'romanticGetaway' }]
                    : []),
                  ...(propertySearchDto.specialGateway.includes('celebrations')
                    ? [{ 'propertySettings.houseRules': 'partiesEventsAllowed' }]
                    : []),
                ],
              },
            },
          ]
        : []),
      {
        $lookup: {
          from: 'propertymanagingpricedocuments',
          localField: '_id',
          foreignField: 'propertyId',
          as: 'managingPrices',
          let: { checkIn: '$checkIn', checkOut: '$checkOut' },
          pipeline: [
            {
              $match: {
                status: true,
                deleted: { $ne: true },
                $expr: {
                  $and: [
                    // Range overlap check: startDate <= checkOut AND endDate >= checkIn
                    {
                      $lte: [
                        { $dateToString: { format: '%Y-%m-%d', date: '$startDate' } },
                        { $dateToString: { format: '%Y-%m-%d', date: '$$checkOut' } },
                      ],
                    },
                    {
                      $gte: [
                        { $dateToString: { format: '%Y-%m-%d', date: '$endDate' } },
                        { $dateToString: { format: '%Y-%m-%d', date: '$$checkIn' } },
                      ],
                    },
                  ],
                },
              },
            },
            {
              $project: {
                _id: 0,
                startDate: 1,
                endDate: 1,
                price: 1,
              },
            },
          ],
        },
      },
      {
        $set: {
          instantDiscount: { $first: '$propertySettings.instantDiscount' },
          defaultPrice: { $toDouble: { $ifNull: ['$defaultPrice', 0] } },
        },
      },
      {
        $addFields: {
          dateRange: {
            $map: {
              input: {
                $range: [
                  0,
                  {
                    $ceil: {
                      $divide: [
                        { $subtract: [{ $toDate: '$checkOut' }, { $toDate: '$checkIn' }] },
                        1000 * 60 * 60 * 24,
                      ],
                    },
                  },
                ],
              },
              as: 'dayOffset',
              in: {
                date: {
                  $dateAdd: {
                    startDate: { $toDate: '$checkIn' },
                    unit: 'day',
                    amount: '$$dayOffset',
                  },
                },
                price: '$defaultPrice',
                discount: 0,
              },
            },
          },
        },
      },
      {
        $addFields: {
          dateRange: {
            $map: {
              input: '$dateRange',
              as: 'day',
              in: {
                $let: {
                  vars: {
                    managedPrice: {
                      $filter: {
                        input: { $ifNull: ['$managingPrices', []] },
                        as: 'mp',
                        cond: {
                          $and: [
                            // Check if day.date falls within price range: startDate <= day.date <= endDate
                            { $lte: ['$$mp.startDate', '$$day.date'] },
                            { $gte: ['$$mp.endDate', '$$day.date'] },
                          ],
                        },
                      },
                    },
                    extraGuestFee: {
                      $ifNull: [
                        {
                          $multiply: [
                            {
                              $max: [
                                {
                                  $subtract: [
                                    guest,
                                    {
                                      $toInt: { $first: '$propertySettings.extraGuestFee.count' },
                                    },
                                  ],
                                },
                                0,
                              ],
                            },
                            {
                              $toInt: { $first: '$propertySettings.extraGuestFee.amount' },
                            },
                          ],
                        },
                        0,
                      ],
                    },
                  },
                  in: {
                    date: '$$day.date',
                    discount: 0,
                    price: {
                      $cond: {
                        if: { $gt: [{ $size: '$$managedPrice' }, 0] },
                        then: {
                          // Use price from managingPrices if found
                          $add: [
                            { $toDouble: { $arrayElemAt: ['$$managedPrice.price', 0] } },
                            '$$extraGuestFee',
                          ],
                        },
                        else: {
                          // Fallback to defaultPrice if no matching price in managingPrices
                          $add: ['$$day.price', '$$extraGuestFee'],
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      {
        $addFields: {
          dateRange: {
            $map: {
              input: '$dateRange',
              as: 'day',
              in: {
                $let: {
                  vars: {
                    discountValue: {
                      $add: [
                        {
                          $cond: {
                            if: {
                              $and: [
                                { $ifNull: ['$instantDiscount', false] },
                                {
                                  $gte: [
                                    '$$day.date',
                                    {
                                      $dateFromString: {
                                        dateString: '$instantDiscount.startDate',
                                        onError: null,
                                      },
                                    },
                                  ],
                                },
                                {
                                  $lte: [
                                    '$$day.date',
                                    {
                                      $dateFromString: {
                                        dateString: '$instantDiscount.endDate',
                                        onError: null,
                                      },
                                    },
                                  ],
                                },
                              ],
                            },
                            then: {
                              $convert: {
                                input: '$instantDiscount.value',
                                to: 'double',
                                onError: 0,
                                onNull: 0,
                              },
                            },
                            else: 0,
                          },
                        },
                        {
                          $cond: {
                            if: {
                              $gte: ['$numberOfNights', 88],
                            },
                            then: {
                              $ifNull: [
                                '$threeOrMoreDiscount',
                                '$monthlyDiscount',
                                '$weeklyDiscount',
                                0,
                              ],
                            },
                            else: {
                              $cond: {
                                if: { $gte: ['$numberOfNights', 28] },
                                then: {
                                  $ifNull: ['$monthlyDiscount', '$weeklyDiscount', 0],
                                },
                                else: {
                                  $cond: {
                                    if: { $gte: ['$numberOfNights', 5] },
                                    then: {
                                      $ifNull: ['$weeklyDiscount', 0],
                                    },
                                    else: 0,
                                  },
                                },
                              },
                            },
                          },
                        },
                      ],
                    },
                  },
                  in: {
                    date: '$$day.date',
                    discount: {
                      $cond: {
                        if: { $ne: ['$$discountValue', 0] },
                        then: {
                          $multiply: [
                            '$$day.price',
                            {
                              $divide: ['$$discountValue', 100],
                            },
                          ],
                        },
                        else: 0,
                      },
                    },
                    price: {
                      $cond: {
                        if: { $ne: ['$$discountValue', 0] },
                        then: {
                          $subtract: [
                            '$$day.price',
                            {
                              $multiply: [
                                '$$day.price',
                                {
                                  $divide: ['$$discountValue', 100],
                                },
                              ],
                            },
                          ],
                        },
                        else: '$$day.price',
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      {
        $addFields: {
          price: {
            $toInt: {
              $round: [{ $sum: '$dateRange.price' }, 2],
            },
          },
          discount: {
            $toInt: {
              $round: [{ $sum: '$dateRange.discount' }, 2],
            },
          },
          averagePrice: {
            $toInt: {
              $round: [{ $avg: '$dateRange.price' }, 2],
            },
          },
        },
      },
      {
        $addFields: {
          discountPercent: {
            $multiply: [
              {
                $cond: {
                  if: { $eq: ['$discount', 0] },
                  then: 0,
                  else: { $divide: ['$discount', '$price'] },
                },
              },
              100,
            ],
          },
        },
      },
      {
        $addFields: {
          taxPercentage: {
            $cond: {
              if: { $lte: ['$price', feesAndTax.amount] },
              then: feesAndTax.lesserGst,
              else: feesAndTax.greaterGst,
            },
          },
        },
      },
      {
        $addFields: {
          taxValue: { $multiply: ['$price', { $divide: ['$taxPercentage', 100] }] },
        },
      },
      {
        $addFields: {
          totalPrice: { $add: ['$price', '$taxValue'] },
        },
      },
      {
        $addFields: {
          lastMinuteDeal: {
            $cond: {
              if: {
                $and: [
                  { $ifNull: ['$instantDiscount', false] },
                  {
                    $and: [
                      {
                        $gte: [
                          '$checkIn',
                          {
                            $dateFromString: {
                              dateString: '$instantDiscount.startDate',
                              onError: null,
                            },
                          },
                        ],
                      },
                      {
                        $gt: [
                          '$checkOut',
                          {
                            $dateFromString: {
                              dateString: '$instantDiscount.startDate',
                              onError: null,
                            },
                          },
                        ],
                      },
                      {
                        $lt: [
                          '$checkIn',
                          {
                            $dateFromString: {
                              dateString: '$instantDiscount.endDate',
                              onError: null,
                            },
                          },
                        ],
                      },
                      {
                        $lte: [
                          '$checkOut',
                          {
                            $dateFromString: {
                              dateString: '$instantDiscount.endDate',
                              onError: null,
                            },
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
              then: true,
              else: false,
            },
          },
          hotPrice: {
            $cond: {
              if: { $gte: ['$discountPercent', 10] },
              then: true,
              else: false,
            },
          },
        },
      },
      {
        $match: {
          ...(propertySearchDto?.priceMin
            ? { totalPrice: { $gte: propertySearchDto?.priceMin } }
            : {}),
          ...(propertySearchDto?.discounts === 'lastMinuteDeal' ? { lastMinuteDeal: true } : {}),
          ...(propertySearchDto?.hotPrice === 'instantDiscount' ? { hotPrice: true } : {}),
        },
      },
      {
        $match: {
          ...(propertySearchDto?.priceMax
            ? { totalPrice: { $lte: propertySearchDto?.priceMax } }
            : {}),
        },
      },
      {
        $lookup: {
          from: 'propertyviewcountdocuments',
          localField: '_id',
          foreignField: 'propertyId',
          as: 'propertyViewCountDoc',
          pipeline: [
            {
              $project: {
                _id: 0,
                infoViewCount: 1,
              },
            },
          ],
        },
      },
      {
        $addFields: {
          propertyIndex: {
            $indexOfArray: [{ $literal: propertyIds }, '$propertyId.toString'],
          },
        },
      },
      {
        $addFields: {
          serviceSortOrder: { $first: '$propertySettings.managedServiceType' },
          uniqueFeatureCount: {
            $size: {
              $ifNull: ['$propertyUniqueId', []],
            },
          },
          propertyViewCount: {
            $ifNull: [{ $arrayElemAt: ['$propertyViewCountDoc.infoViewCount', 0] }, 0],
          },
          distance: {
            $arrayElemAt: [{ $literal: distances }, '$propertyIndex'],
          },
        },
      },
      {
        $sort: {
          ...(['lowToHigh', 'highToLow'].includes(propertySearchDto.sortBy)
            ? {
                totalPrice: propertySearchDto.sortBy === 'lowToHigh' ? 1 : -1,
              }
            : {}),
          serviceSortOrder: 1,
          distance: 1,
          createdAt: -1,
          hotPrice: -1,
          discount: -1,
          uniqueFeatureCount: -1,
          propertyViewCount: -1,
        },
      },
      {
        $lookup: {
          from: 'propertyfilesdocuments',
          localField: '_id',
          foreignField: 'propertyId',
          pipeline: [
            {
              $match: {
                status: true,
                type: { $in: ['property_cover', 'property_image', 'property_video'] },
              },
            },
            {
              $project: {
                _id: 0,
                fileUrl: 1,
                name: 1,
                fileOrder: 1,
                type: 1,
              },
            },
          ],
          as: 'propertyFiles',
        },
      },
      {
        $project: {
          _id: 1,
          title: 1,
          propertySerialId: 1,
          serviceSortOrder: 1,
          distance: 1,
          planType: 1,
          bed: { $first: '$propertySettings.bed' },
          bedRoom: { $first: '$propertySettings.bedRoom' },
          bathRoom: { $first: '$propertySettings.bathRoom' },
          guestAllowed: { $first: '$propertySettings.guestAllowed' },
          extraGuestFee: { $first: '$propertySettings.extraGuestFee' },
          hotPrice: 1,
          createdAt: 1,
          price: 1,
          discount: 1,
          taxPercentage: 1,
          averagePrice: 1,
          taxValue: 1,
          dateRange: 1,
          totalPrice: 1,
          numberOfNights: 1,
          likeCount: 1,
          ratingSummary: 1,
          userLiked: {
            $ifNull: [
              {
                $arrayElemAt: [
                  {
                    $filter: {
                      input: { $ifNull: ['$userLikes', []] },
                      as: 'like',
                      cond: { $eq: ['$$like.userId', userId] },
                    },
                  },
                  0,
                ],
              },
              false,
            ],
          },
          propertyFiles: 1,
          priceDetails: {
            fromDate: '$checkIn',
            toDate: '$checkOut',
            pricePerNight: '$averagePrice',
          },
        },
      },
      {
        $facet: {
          metadata: [{ $count: 'totalCount' }],
          data: [
            { $skip: (propertySearchDto?.page - 1) * propertySearchDto?.pageSize },
            { $limit: propertySearchDto?.pageSize },
          ],
        },
      },
      {
        $project: {
          totalCount: { $first: '$metadata.totalCount' },
          data: 1,
        },
      },
    ];
    const startTime = Date.now();
    const [propertyList] = await this.propertyRepository.aggregate(pipeline, {
      allowDiskUse: true,
      maxTimeMS: 30000,
    });
    const executionTime = Date.now() - startTime;
    const { data: properties, ...rest } = propertyList;
    console.log(
      `Aggregation executed in ${executionTime}ms, returned ${properties.length} properties`,
    );
    const distanceData = properties.map((property) => {
      const { ...propertyAddress } = propertyAddressData[property._id];
      const promoAmount = 0;
      const strikeThroughPrice = property.discount > 0 ? property.averagePrice : 0;
      const hasAnyDiscountOrPromo = property.discount > 0 || (promoAmount ?? 0) > 0;
      const totalStrikeThroughPrice = hasAnyDiscountOrPromo
        ? property.price + property.taxValue + property.discount + (promoAmount ?? 0)
        : 0;
      // const hotPrice = (property.discountPercentage ?? 0) >= 10;
      const discountSubText = {
        value: property.discount > 0 ? `Discount -₹${property.discount.toFixed(2)}` : null,
        color: 'success',
      };
      const nightLabel = property.numberOfNights > 1 ? 'nights' : 'night';
      const priceBreakdown = [
        {
          label: `₹${property.averagePrice} x ${property.numberOfNights} ${nightLabel}`,
          value: property.price === 0 ? null : `₹${property.price}`,
          subText: discountSubText,
          color: 'success',
        },
        {
          label: 'Taxes',
          value: property.taxValue > 0 ? `₹${property.taxValue}` : null,
          color: 'success',
        },
      ];

      if (promoAmount) {
        priceBreakdown.splice(1, 0, {
          label: 'Promo code applied',
          value: (promoAmount ?? 0) > 0 ? `-₹${promoAmount}` : null,
          color: 'success',
        });
      }

      return {
        _id: property._id,
        propertySerialId: property.propertySerialId,
        title: property.title,
        bed: property.bed,
        planType: property.planType,
        guestAllowed: property.guestAllowed,
        bedRoom: property.bedRoom,
        bathRoom: property.bathRoom,
        serviceSortOrder: property.serviceSortOrder,
        createdAt: property.createdAt,
        distance: property.distance,
        propertyAddress,
        priceDetails: {
          ...property.priceDetails,
          strikeThroughtPrice: totalStrikeThroughPrice,
          ...(totalStrikeThroughPrice == property.totalPrice
            ? {
                totalStrikeThroughPrice: 0,
                strikeThroughPrice: 0,
                perNightStrikeThroughPriceIncAll: 0,
              }
            : {}),
          perNightPriceIncAll:
            property.totalPrice > 0 ? property.totalPrice / property.numberOfNights : 0,
          // perNightStrikeThroughPriceIncAll:
          //   totalStrikeThroughPrice > 0 ? totalStrikeThroughPrice / property.numberOfNights : 0,
          totalPrice: Number(property.totalPrice?.toFixed(2)),
          breakdown: priceBreakdown,
          dateRange: property.dateRange,
        },
        hotPrice: property.hotPrice,
        likeCount: property.likeCount,
        userLiked: property.userLiked,
        ratingSummary: property.ratingSummary,
        propertyFiles: property.propertyFiles,
      };
    });

    const maxPropDisFromCenter =
      distanceData.length > 0 ? Math.max(...distanceData.map(({ distance }) => distance)) : 0;

    const boundsV2 = getBoundFromDis(
      locationResult.centrePoint.lat,
      locationResult.centrePoint.lng,
      maxPropDisFromCenter,
      propertySearchDto,
      propertySearchDto?.placeType,
    );

    const mapCenter = calculateCenterLocation(boundsV2.bounds);

    const totalPage = propertyList?.totalCount / propertySearchDto?.pageSize;

    return {
      ...rest,
      data: distanceData,
      page: propertySearchDto.page,
      pageSize: propertySearchDto.pageSize,
      totalPages: Math.ceil(totalPage) || 1,
      mapMetaData: {
        mapCenter,
        mapBounds: searchType === 'autocomplete' || isExtendSearch ? boundsV2 : null,
        searchType,
      },
    };
  }
}

@Injectable()
export class PropertyListService {
  constructor(
    private readonly propertyAddressRepository: PropertyAddressRepository,
    private readonly propertyRepository: PropertyRepository,
    private readonly adminFeesAndTaxService: AdminFeesAndTaxService,
  ) {}
  async propertyList(propertySearchDto: PropertyHomePageListDto, userId) {
    const { propertyUnique } = propertySearchDto;

    const today = new Date();

    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: +feesAndTaxData.amount };

    const propertyUniqueObjectId =
      propertyUnique !== 'featured' ? new Types.ObjectId(propertyUnique) : null;

    const pipeline = [
      {
        $match: {
          propertyStatus: 'activated',
          defaultPrice: { $ne: null },
          ...(propertyUnique === 'featured'
            ? {}
            : {
                or: [
                  {
                    propertyUniqueId: { $in: [propertyUniqueObjectId] },
                  },
                  {
                    propertyTypeId: new ObjectId(propertyUniqueObjectId),
                  },
                  {
                    propertyExperienceId: { $in: [propertyUniqueObjectId] },
                  },
                  {
                    propertyCategoryTypeId: new ObjectId(propertyUniqueObjectId),
                  },
                ],
              }),
        },
      },
      {
        $lookup: {
          from: 'propertyblockdatedocuments',
          localField: '_id',
          foreignField: 'propertyId',
          as: 'propertyDates',
          pipeline: [
            {
              $match: {
                status: true,
                $expr: {
                  $or: [
                    { $and: [{ $lte: ['$startDate', today] }, { $gte: ['$endDate', today] }] },
                    { $gte: ['$endDate', today] },
                  ],
                },
              },
            },
            {
              $sort: { endDate: 1 },
            },
            {
              $limit: 1,
            },
            {
              $project: {
                _id: 0,
                nextAvailableDate: {
                  $cond: [
                    {
                      $and: [{ $lte: ['$startDate', today] }, { $gte: ['$endDate', today] }],
                    },
                    '$endDate',
                    today,
                  ],
                },
              },
            },
          ],
        },
      },
      {
        $match: {
          'propertyDates.blockDates': { $exists: false },
        },
      },
      {
        $set: {
          checkInAndCheckOut: {
            $let: {
              vars: {
                computedCheckIn: {
                  $ifNull: [{ $arrayElemAt: ['$propertyDates.nextAvailableDate', 0] }, today],
                },
              },
              in: {
                checkIn: '$$computedCheckIn',
                checkOut: {
                  $dateAdd: {
                    startDate: '$$computedCheckIn',
                    unit: 'day',
                    amount: 1,
                  },
                },
              },
            },
          },
          numberOfNights: 1,
        },
      },
      {
        $set: {
          checkIn: '$checkInAndCheckOut.checkIn',
          checkOut: '$checkInAndCheckOut.checkOut',
        },
      },
      {
        $lookup: {
          from: 'propertysettingsdocuments',
          localField: '_id',
          foreignField: 'propertyId',
          as: 'propertySettings',
          let: { propertyId: '$_id' },
          pipeline: [
            {
              $match: {
                status: true,
              },
            },
            {
              $lookup: {
                from: 'propertymastersettingsdocuments',
                let: { masterSettingsId: '$propertyMasterSettingsId' },
                pipeline: [
                  {
                    $match: {
                      $expr: { $eq: ['$_id', '$$masterSettingsId'] },
                    },
                  },
                ],
                as: 'propertyMasterSettings',
              },
            },
            {
              $unwind: '$propertyMasterSettings',
            },
            {
              $facet: {
                bedRoom: [
                  { $match: { 'propertyMasterSettings.code': 'bedRoom' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                bed: [
                  { $match: { 'propertyMasterSettings.code': 'bed' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                bathRoom: [
                  { $match: { 'propertyMasterSettings.code': 'bathRoom' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                guestAllowed: [
                  { $match: { 'propertyMasterSettings.code': 'guestAllowed' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                houseRules: [
                  { $match: { 'propertyMasterSettings.code': 'houseRules' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                threeOrMoreDiscount: [
                  { $match: { 'propertyMasterSettings.code': 'moreThanMonthDiscount' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                weeklyDiscount: [
                  { $match: { 'propertyMasterSettings.code': 'weeklyDiscount' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                monthlyDiscount: [
                  { $match: { 'propertyMasterSettings.code': 'monthlyDiscount' } },
                  { $project: { _id: 0, value: '$value' } },
                  { $limit: 1 },
                ],
                instantDiscount: [
                  { $match: { 'propertyMasterSettings.code': 'instantDiscount' } },
                  {
                    $project: {
                      value: {
                        $cond: {
                          if: { $eq: ['$value', null] },
                          then: null,
                          else: '$value',
                        },
                      },
                    },
                  },
                  { $limit: 1 },
                ],
                isFirstBookingDiscount: [
                  { $match: { 'propertyMasterSettings.code': 'isFirstBookingDiscount' } },
                  { $limit: 1 },
                ],
                extraGuestFee: [
                  { $match: { 'propertyMasterSettings.code': 'extraGuestFee' } },
                  { $limit: 1 },
                ],
                managedServiceType: [
                  { $match: { 'propertyMasterSettings.code': 'managedservicetype' } },
                  {
                    $project: {
                      value: {
                        $switch: {
                          branches: [
                            { case: { $eq: ['$value', 'semi-managed'] }, then: 1 },
                            { case: { $eq: ['$value', 'fully-managed'] }, then: 2 },
                          ],
                          default: 3,
                        },
                      },
                    },
                  },
                  { $limit: 1 },
                ],
                shortTermCancellationPolicy: [
                  { $match: { 'propertyMasterSettings.code': 'standardCancellationPolicy' } },
                  { $limit: 1 },
                ],
                longTermCancellationPolicy: [
                  { $match: { 'propertyMasterSettings.code': 'longTermCancellationPolicy' } },
                  { $limit: 1 },
                ],
                featured: [
                  { $match: { 'propertyMasterSettings.code': 'featured' } },
                  { $limit: 1 },
                ],
              },
            },
            {
              $project: {
                bed: {
                  $first: '$bed.value',
                },
                bedRoom: {
                  $first: '$bedRoom.value',
                },
                bathRoom: {
                  $first: '$bathRoom.value',
                },
                guestAllowed: {
                  $first: '$guestAllowed.value',
                },
                extraGuestFee: {
                  $first: '$extraGuestFee.value',
                },
                managedServiceType: {
                  $first: '$managedServiceType.value',
                },
                houseRules: {
                  $first: '$houseRules.value',
                },
                threeOrMoreDiscount: {
                  $first: '$threeOrMoreDiscount.value',
                },
                weeklyDiscount: {
                  $first: '$weeklyDiscount.value',
                },
                monthlyDiscount: {
                  $first: '$monthlyDiscount.value',
                },
                instantDiscount: {
                  $first: '$instantDiscount.value',
                },
                featured: {
                  $first: '$featured.value',
                },
              },
            },
          ],
        },
      },
      {
        $match: {
          ...(propertyUnique === 'featured' ? { 'propertySettings.featured.show': true } : {}),
        },
      },
      {
        $lookup: {
          from: 'propertymanagingpricedocuments',
          localField: '_id',
          foreignField: 'propertyId',
          as: 'managingPrices',
          let: { checkIn: '$checkIn', checkOut: '$checkOut' },
          pipeline: [
            {
              $match: {
                status: true,
                deleted: { $ne: true },
                $expr: {
                  $and: [
                    // Range overlap check: startDate <= checkOut AND endDate >= checkIn
                    {
                      $lte: [
                        { $dateToString: { format: '%Y-%m-%d', date: '$startDate' } },
                        { $dateToString: { format: '%Y-%m-%d', date: '$$checkOut' } },
                      ],
                    },
                    {
                      $gte: [
                        { $dateToString: { format: '%Y-%m-%d', date: '$endDate' } },
                        { $dateToString: { format: '%Y-%m-%d', date: '$$checkIn' } },
                      ],
                    },
                  ],
                },
              },
            },
            {
              $project: {
                _id: 0,
                startDate: 1,
                endDate: 1,
                price: 1,
              },
            },
          ],
        },
      },
      {
        $set: {
          instantDiscount: { $first: '$propertySettings.instantDiscount' },
          defaultPrice: { $toDouble: { $ifNull: ['$defaultPrice', 0] } },
        },
      },
      {
        $addFields: {
          dateRange: {
            $map: {
              input: {
                $range: [
                  0,
                  {
                    $ceil: {
                      $divide: [
                        { $subtract: [{ $toDate: '$checkOut' }, { $toDate: '$checkIn' }] },
                        1000 * 60 * 60 * 24,
                      ],
                    },
                  },
                ],
              },
              as: 'dayOffset',
              in: {
                date: {
                  $dateAdd: {
                    startDate: { $toDate: '$checkIn' },
                    unit: 'day',
                    amount: '$$dayOffset',
                  },
                },
                price: '$defaultPrice',
                discount: 0,
              },
            },
          },
        },
      },
      {
        $addFields: {
          dateRange: {
            $map: {
              input: '$dateRange',
              as: 'day',
              in: {
                $let: {
                  vars: {
                    managedPrice: {
                      $filter: {
                        input: { $ifNull: ['$managingPrices', []] },
                        as: 'mp',
                        cond: {
                          $and: [
                            // Check if day.date falls within price range: startDate <= day.date <= endDate
                            { $lte: ['$$mp.startDate', '$$day.date'] },
                            { $gte: ['$$mp.endDate', '$$day.date'] },
                          ],
                        },
                      },
                    },
                  },
                  in: {
                    date: '$$day.date',
                    discount: 0,
                    price: {
                      $cond: {
                        if: { $gt: [{ $size: '$$managedPrice' }, 0] },
                        // Use price from managingPrices if found
                        then: { $toDouble: { $arrayElemAt: ['$$managedPrice.price', 0] } },
                        // Fallback to defaultPrice if no matching price in managingPrices
                        else: '$$day.price',
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      {
        $addFields: {
          dateRange: {
            $map: {
              input: '$dateRange',
              as: 'day',
              in: {
                $let: {
                  vars: {
                    instantDiscountValue: {
                      $cond: {
                        if: {
                          $and: [
                            { $ifNull: ['$instantDiscount', false] },
                            { $gte: ['$$day.date', { $toDate: '$instantDiscount.startDate' }] },
                            { $lte: ['$$day.date', { $toDate: '$instantDiscount.endDate' }] },
                          ],
                        },
                        then: { $toDouble: '$instantDiscount.value' },
                        else: 0,
                      },
                    },
                  },
                  in: {
                    date: '$$day.date',
                    discount: {
                      $cond: {
                        if: { $ne: ['$$instantDiscountValue', 0] },
                        then: {
                          $multiply: [
                            '$$day.price',
                            {
                              $divide: ['$$instantDiscountValue', 100],
                            },
                          ],
                        },
                        else: 0,
                      },
                    },
                    price: {
                      $cond: {
                        if: { $ne: ['$$instantDiscountValue', 0] },
                        then: {
                          $subtract: [
                            '$$day.price',
                            {
                              $multiply: [
                                '$$day.price',
                                {
                                  $divide: ['$$instantDiscountValue', 100],
                                },
                              ],
                            },
                          ],
                        },
                        else: '$$day.price',
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      {
        $addFields: {
          price: {
            $toInt: {
              $round: [{ $sum: '$dateRange.price' }, 2],
            },
          },
          discount: {
            $toInt: {
              $round: [{ $sum: '$dateRange.discount' }, 2],
            },
          },
          averagePrice: {
            $toInt: {
              $round: [{ $avg: '$dateRange.price' }, 2],
            },
          },
        },
      },
      {
        $addFields: {
          taxPercentage: {
            $cond: {
              if: { $lte: ['$price', feesAndTax.amount] },
              then: feesAndTax.lesserGst,
              else: feesAndTax.greaterGst,
            },
          },
        },
      },
      {
        $addFields: {
          taxValue: { $multiply: ['$price', { $divide: ['$taxPercentage', 100] }] },
        },
      },
      {
        $addFields: {
          totalPrice: { $add: ['$price', '$taxValue'] },
        },
      },
      {
        $addFields: {
          discountPercent: {
            $multiply: [
              {
                $cond: {
                  if: { $eq: ['$discount', 0] },
                  then: 0,
                  else: { $divide: ['$discount', '$totalPrice'] },
                },
              },
              100,
            ],
          },
        },
      },
      {
        $addFields: {
          lastMinuteDeal: {
            $cond: {
              if: {
                $and: [
                  { $ifNull: ['$instantDiscount', false] },
                  {
                    $and: [
                      {
                        $gte: [
                          '$checkIn',
                          {
                            $dateFromString: {
                              dateString: '$instantDiscount.startDate',
                              onError: null,
                            },
                          },
                        ],
                      },
                      {
                        $gt: [
                          '$checkOut',
                          {
                            $dateFromString: {
                              dateString: '$instantDiscount.startDate',
                              onError: null,
                            },
                          },
                        ],
                      },
                      {
                        $lt: [
                          '$checkIn',
                          {
                            $dateFromString: {
                              dateString: '$instantDiscount.endDate',
                              onError: null,
                            },
                          },
                        ],
                      },
                      {
                        $lte: [
                          '$checkOut',
                          {
                            $dateFromString: {
                              dateString: '$instantDiscount.endDate',
                              onError: null,
                            },
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
              then: true,
              else: false,
            },
          },
          hotPrice: {
            $cond: {
              if: { $gte: ['$discountPercent', 10] },
              then: true,
              else: false,
            },
          },
        },
      },
      {
        $match: {
          ...(propertySearchDto?.hotPrice === 'instantDiscount' ? { hotPrice: true } : {}),
        },
      },
      {
        $lookup: {
          from: 'propertyviewcountdocuments',
          localField: '_id',
          foreignField: 'propertyId',
          as: 'propertyViewCountDoc',
          pipeline: [
            {
              $project: {
                _id: 0,
                infoViewCount: 1,
              },
            },
          ],
        },
      },
      {
        $addFields: {
          propertyViewCount: {
            $ifNull: [{ $arrayElemAt: ['$propertyViewCountDoc.infoViewCount', 0] }, 0],
          },
        },
      },
      propertySearchDto?.propertyUnique === 'featured'
        ? {
            $sort: {
              'propertySettings.featured.sortOrder': 1,
            },
          }
        : {
            $sort: {
              createdAt: -1,
              serviceSortOrder: 1,
            },
          },
      {
        $lookup: {
          from: 'propertyfilesdocuments',
          localField: '_id',
          foreignField: 'propertyId',
          pipeline: [
            {
              $match: {
                status: true,
                type: { $in: ['property_cover', 'property_image', 'property_video'] },
              },
            },
            {
              $project: {
                _id: 0,
                fileUrl: 1,
                name: 1,
                fileOrder: 1,
                type: 1,
              },
            },
          ],
          as: 'propertyFiles',
        },
      },
      {
        $project: {
          _id: 1,
          title: 1,
          propertySerialId: 1,
          serviceSortOrder: { $first: '$propertySettings.managedServiceType' },
          distance: 1,
          bed: { $first: '$propertySettings.bed' },
          bedRoom: { $first: '$propertySettings.bedRoom' },
          bathRoom: { $first: '$propertySettings.bathRoom' },
          guestAllowed: { $first: '$propertySettings.guestAllowed' },
          extraGuestFee: { $first: '$propertySettings.extraGuestFee' },
          hotPrice: 1,
          createdAt: 1,
          price: 1,
          discount: 1,
          taxPercentage: 1,
          averagePrice: 1,
          taxValue: 1,
          totalPrice: 1,
          numberOfNights: 1,
          likeCount: 1,
          ratingSummary: 1,
          userLiked: {
            $ifNull: [
              {
                $arrayElemAt: [
                  {
                    $filter: {
                      input: { $ifNull: ['$userLikes', []] },
                      as: 'like',
                      cond: { $eq: ['$$like.userId', userId] },
                    },
                  },
                  0,
                ],
              },
              false,
            ],
          },
          propertyFiles: 1,
          priceDetails: {
            fromDate: '$checkIn',
            toDate: '$checkOut',
            pricePerNight: '$averagePrice',
          },
        },
      },
      {
        $facet: {
          metadata: [{ $count: 'totalCount' }],
          data: [],
        },
      },
      {
        $project: {
          totalCount: { $first: '$metadata.totalCount' },
          data: 1,
        },
      },
    ];

    const [propertyList] = await this.propertyRepository.aggregate(pipeline);
    const { data: properties, ...rest } = propertyList;
    const distanceData = properties.map((property) => {
      const promoAmount = 0;
      const hasAnyDiscountOrPromo = property.discount > 0 || (promoAmount ?? 0) > 0;
      const totalStrikeThroughPrice = hasAnyDiscountOrPromo
        ? property.price + property.taxValue + property.discount + (promoAmount ?? 0)
        : 0;
      const discountSubText = {
        value: property.discount > 0 ? `Discount -₹${property.discount.toFixed(2)}` : null,
        color: 'success',
      };
      const nightLabel = property.numberOfNights > 1 ? 'nights' : 'night';
      const priceBreakdown = [
        {
          label: `₹${property.averagePrice} x ${property.numberOfNights} ${nightLabel}`,
          value: property.price === 0 ? null : `₹${property.price}`,
          subText: discountSubText,
          color: 'success',
        },
        {
          label: 'Taxes',
          value: property.taxValue > 0 ? `₹${property.taxValue}` : null,
          color: 'success',
        },
      ];

      if (promoAmount) {
        priceBreakdown.splice(1, 0, {
          label: 'Promo code applied',
          value: (promoAmount ?? 0) > 0 ? `-₹${promoAmount}` : null,
          color: 'success',
        });
      }

      return {
        _id: property._id,
        propertySerialId: property.propertySerialId,
        title: property.title,
        bed: property.bed,
        guestAllowed: property.guestAllowed,
        bedRoom: property.bedRoom,
        bathRoom: property.bathRoom,
        serviceSortOrder: property.serviceSortOrder,
        createdAt: property.createdAt,
        distance: property.distance,
        priceDetails: {
          ...property.priceDetails,
          strikeThroughtPrice: totalStrikeThroughPrice,
          totalPrice: Number(property.totalPrice?.toFixed(2)),
          breakdown: priceBreakdown,
        },
        hotPrice: property.hotPrice,
        likeCount: property.likeCount,
        userLiked: property.userLiked,
        ratingSummary: property.ratingSummary,
        propertyFiles: property.propertyFiles,
      };
    });

    return {
      ...rest,
      data: distanceData,
      page: propertySearchDto.page,
      pageSize: propertySearchDto.pageSize,
    };
  }
}
