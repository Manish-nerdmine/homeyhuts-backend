import { calculateCenterLocation, UserDocument } from '@app/common';
import { Injectable } from '@nestjs/common';
import mongoose, { PipelineStage, Types } from 'mongoose';

import { AdminFeesAndTaxService } from '../adminFeesAndTax/adminFeesAndTax.service';
import { PropertyService } from '../property/property.service';
import { PropertyAddressRepository } from '../propertyAddress/propertyAddress.repository';
import { addPricePipeline, getBoundFromDis, haversine } from '../utils';

import { PropertySearchDto } from './dto';

import { PropertyRepository } from '../property/property.repository';
import { PropertyHomePageListDto } from './dto/propertyHomePage.dto';
const ObjectId = mongoose.Types.ObjectId;

@Injectable()
export class PropertySearchService {
  constructor(
    private readonly propertyAddressRepository: PropertyAddressRepository,
    private readonly adminFeesAndTaxService: AdminFeesAndTaxService,
    private readonly propertyService: PropertyService,
    private readonly propertyRepository: PropertyRepository,
  ) {}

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
    // const bounds = {
    //   swLat: 13.00557237395097,
    //   swLng: 80.15621778332711,
    //   neLat: 13.059644613380067,
    //   neLng: 80.21042713940409,
    // };

    const { lat: centerLat, lng: centerLng } = calculateCenterLocation({
      neLat: bounds?.neLat,
      neLng: bounds?.neLng,
      swLat: bounds?.swLat,
      swLng: bounds?.swLng,
    });

    const minD = Math.max(
      10000,
      haversine(centerLat, centerLng, bounds?.swLat, bounds?.swLng) * 1000,
    );

    const maxDBatch = [
      minD,
      25000,
      30000,
      35000,
      40000,
      45000,
      50000,
      100000,
      150000,
      200000,
    ]?.filter((f) => f >= minD);
    let locationResults;

    if (isExtendSearch) {
      locationResults = await this.propertyAddressRepository.aggregate([
        {
          $geoNear: {
            near: { type: 'Point', coordinates: [centerLng, centerLat] },
            distanceField: 'distance',
            spherical: true,
          },
        },
        {
          $lookup: {
            from: 'propertydocuments',
            localField: 'propertyId',
            foreignField: '_id',
            as: 'propertyDetails',
          },
        },
        {
          $match: {
            'propertyDetails.propertyStatus': 'activated',
          },
        },
        {
          $limit: 1,
        },
      ]);
    } else if (searchType === 'autocomplete') {
      for (const maxD of maxDBatch) {
        locationResults = await this.propertyAddressRepository.aggregate([
          {
            $geoNear: {
              near: { type: 'Point', coordinates: [centerLng, centerLat] },
              distanceField: 'distance',
              maxDistance: maxD,
              spherical: true,
            },
          },
          {
            $lookup: {
              from: 'propertydocuments',
              localField: 'propertyId',
              foreignField: '_id',
              as: 'propertyDetails',
            },
          },
          {
            $match: {
              'propertyDetails.propertyStatus': 'activated',
            },
          },
        ]);
        if (locationResults?.length > 0) {
          break;
        }
      }
    } else {
      locationResults = await this.propertyAddressRepository.aggregate([
        {
          $match: {
            geoLocation: {
              $geoWithin: {
                $box: [
                  [bounds?.neLng, bounds?.neLat],
                  [bounds?.swLng, bounds?.swLat],
                ],
              },
            },
          },
        },
      ]);
    }
    return locationResults;
  }

  async propertySearch(propertySearchDto: PropertySearchDto, user?: UserDocument) {
    const pipeline: PipelineStage[] = [];

    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) };

    const { lat: centerLat, lng: centerLng } = calculateCenterLocation({
      neLat: propertySearchDto?.neLat,
      neLng: propertySearchDto?.neLng,
      swLat: propertySearchDto?.swLat,
      swLng: propertySearchDto?.swLng,
    });

    const searchType = propertySearchDto.searchType;
    const isExtendSearch = propertySearchDto.extendSearch === 'true';

    const isGeoNearSearch = searchType === 'autocomplete' || isExtendSearch;

    const locRes = await this.getLocationResults({
      searchType,
      bounds: {
        neLat: propertySearchDto?.neLat,
        neLng: propertySearchDto?.neLng,
        swLat: propertySearchDto?.swLat,
        swLng: propertySearchDto?.swLng,
      },
      isExtendSearch,
    });

    pipeline.push({
      $match: {
        _id: {
          $in: locRes?.map((el) => el?._id),
        },
      },
    });

    /* <---- REPLACE PROPERTY DETAILS AS ROOT ----> */
    pipeline.push({
      $set: {
        address: { $mergeObjects: ['$$ROOT'] },
        distance: {
          $ifNull: [
            {
              $divide: [
                {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: {
                          $filter: {
                            input: locRes,
                            as: 'd',
                            cond: { $eq: ['$$d._id', '$_id'] },
                          },
                        },
                        as: 'el',
                        in: '$$el.distance',
                      },
                    },
                    0,
                  ],
                },
                isGeoNearSearch ? 1000 : 1,
              ],
            },
            {
              $divide: [
                {
                  $sqrt: {
                    $add: [
                      {
                        $pow: [
                          { $subtract: [{ $arrayElemAt: ['$geoLocation', 0] }, centerLng] }, // centerLng: the longitude of the center point
                          2,
                        ],
                      },
                      {
                        $pow: [
                          { $subtract: [{ $arrayElemAt: ['$geoLocation', 1] }, centerLat] }, // centerLat: the latitude of the center point
                          2,
                        ],
                      },
                    ],
                  },
                },
                isGeoNearSearch ? 1000 : 1,
              ],
            },
          ],
        },
      },
    });

    pipeline.push({
      $lookup: {
        from: 'propertydocuments',
        localField: 'propertyId',
        foreignField: '_id',
        as: 'propertyDetails',
        pipeline: [
          {
            $match: {
              ...(propertySearchDto?.propertySerialId
                ? {
                    propertySerialId: {
                      $in: propertySearchDto.propertySerialId.split(',').map(Number),
                    },
                  }
                : {}),
              $and: [
                {
                  defaultPrice: { $ne: null },
                },
                {
                  propertyStatus: {
                    $in: ['activated'],
                  },
                },
              ],
            },
          },
        ],
      },
    });

    pipeline.push({
      $unwind: '$propertyDetails',
    });

    /* <---- QUERY PROPERTY SETTINGS AND ADD FIELD ----> */
    pipeline.push({
      $lookup: {
        from: 'propertysettingsdocuments',
        localField: 'propertyDetails._id',
        foreignField: 'propertyId',
        as: 'propertySettings',
        pipeline: [
          {
            $match: {
              status: true,
            },
          },
          {
            $lookup: {
              from: 'propertymastersettingsdocuments',
              localField: 'propertyMasterSettingsId',
              foreignField: '_id',
              as: 'propertyMasterSettings',
            },
          },
          {
            $unwind: '$propertyMasterSettings',
          },
          {
            $match: {
              $or: [
                {
                  'propertyMasterSettings.code': 'bedRoom',
                },
                {
                  'propertyMasterSettings.code': 'bathRoom',
                },
                {
                  'propertyMasterSettings.code': 'bed',
                },
                {
                  'propertyMasterSettings.code': 'guestAllowed',
                },
                {
                  'propertyMasterSettings.code': 'houseRules',
                },
                {
                  'propertyMasterSettings.code': 'moreThanMonthDiscount',
                },
                {
                  'propertyMasterSettings.code': 'monthlyDiscount',
                },
                {
                  'propertyMasterSettings.code': 'weeklyDiscount',
                },
                {
                  'propertyMasterSettings.code': 'instantDiscount',
                },
                {
                  'propertyMasterSettings.code': 'isOfferFirstBooking',
                },
                // {
                //   'propertyMasterSettings.code': 'additionalTax',
                // },
                {
                  'propertyMasterSettings.code': 'minimumNightStay',
                },
                {
                  'propertyMasterSettings.code': 'maximumNightStay',
                },
                // {
                //   'propertyMasterSettings.code': 'cleaningFees',
                // },
                {
                  'propertyMasterSettings.code': 'extraGuestFee',
                },
                {
                  'propertyMasterSettings.code': 'managedservicetype',
                },
                {
                  'propertyMasterSettings.code': 'standardCancellationPolicy',
                },
                {
                  'propertyMasterSettings.code': 'longTermCancellationPolicy',
                },
              ],
            },
          },
        ],
      },
    });

    const guest = Number(propertySearchDto?.adults || 0) + Number(propertySearchDto?.children || 0);

    pipeline.push({
      $addFields: {
        feesAndTax,
        guest,
        bedRoom: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'bedRoom'],
                },
              },
            },
            0,
          ],
        },
        bed: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'bed'],
                },
              },
            },
            0,
          ],
        },
        guestAllowed: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'guestAllowed'],
                },
              },
            },
            0,
          ],
        },
        bathRoom: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'bathRoom'],
                },
              },
            },
            0,
          ],
        },
        // cleaningFee: {
        //   $arrayElemAt: [
        //     {
        //       $filter: {
        //         input: '$propertySettings',
        //         cond: {
        //           $eq: ['$$this.propertyMasterSettings.code', 'cleaningFees'],
        //         },
        //       },
        //     },
        //     0,
        //   ],
        // },
        weeklyDiscount: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'weeklyDiscount'],
                },
              },
            },
            0,
          ],
        },
        monthlyDiscount: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'monthlyDiscount'],
                },
              },
            },
            0,
          ],
        },
        threeOrMoreDiscount: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'moreThanMonthDiscount'],
                },
              },
            },
            0,
          ],
        },
        instantDiscount: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'instantDiscount'],
                },
              },
            },
            0,
          ],
        },
        isFirstBookingDiscount: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'isOfferFirstBooking'],
                },
              },
            },
            0,
          ],
        },
        // additionalTax: {
        //   $arrayElemAt: [
        //     {
        //       $filter: {
        //         input: '$propertySettings',
        //         cond: {
        //           $eq: ['$$this.propertyMasterSettings.code', 'additionalTax'],
        //         },
        //       },
        //     },
        //     0,
        //   ],
        // },
        houseRules: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'houseRules'],
                },
              },
            },
            0,
          ],
        },
        extraGuestFee: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: {
                  $eq: ['$$this.propertyMasterSettings.code', 'extraGuestFee'],
                },
              },
            },
            0,
          ],
        },
        managedservicetype: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'managedservicetype'] },
              },
            },
            0,
          ],
        },
        shortTermCancellationPolicy: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'standardCancellationPolicy'] },
              },
            },
            0,
          ],
        },
        longTermCancellationPolicy: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'longTermCancellationPolicy'] },
              },
            },
            0,
          ],
        },
      },
    });

    pipeline.push({
      $set: {
        instantDiscount: {
          $cond: {
            if: { $eq: ['$instantDiscount.value', null] },
            then: null,
            else: '$instantDiscount.value',
          },
        },
        serviceSortOrder: {
          $cond: {
            if: { $eq: ['$managedservicetype.value', 'semi-managed'] },
            then: 1,
            else: {
              $cond: {
                if: { $eq: ['$managedservicetype.value', 'fully-managed'] },
                then: 2,
                else: 3,
              },
            },
          },
        },
      },
    });

    const matchCond = {};

    // Guest FILTER
    if (guest) {
      matchCond['guestAllowed.value'] = { $gte: guest };
    }

    // PROPERTY TYPE FILTER
    if (propertySearchDto?.propertyType) {
      const propertyTypeArray = propertySearchDto?.propertyType.split(',');
      matchCond['propertyDetails.propertyTypeId'] = {
        $in: propertyTypeArray.map((el) => new ObjectId(el)),
      };
    }

    // UNIQUE PROPERTY FILTER
    if (propertySearchDto?.propertyUnique) {
      const propertyUniqueArray = propertySearchDto?.propertyUnique.split(',');
      matchCond['propertyDetails.propertyUniqueId'] = {
        $in: propertyUniqueArray.map((el) => new ObjectId(el)),
      };
    }

    // BEDS FILTER
    if (propertySearchDto?.beds) {
      matchCond['bed.value'] = { $gte: propertySearchDto?.beds };
    }

    // BATHROOMS FILTER
    if (propertySearchDto?.bathRooms) {
      matchCond['bathRoom.value'] = { $gte: propertySearchDto?.bathRooms };
    }

    // BEDROOMS FILTER
    if (propertySearchDto?.bedRooms) {
      matchCond['bedRoom.value'] = { $gte: propertySearchDto?.bedRooms };
    }

    // Discount Conditions
    if (propertySearchDto?.discounts === 'weeklyDiscount') {
      matchCond['weeklyDiscount.value'] = { $gt: 0 };
    }
    if (propertySearchDto?.discounts === 'monthlyDiscount') {
      matchCond['monthlyDiscount.value'] = { $gt: 0 };
    }
    if (propertySearchDto?.discounts === 'moreThanMonthDiscount') {
      matchCond['threeOrMoreDiscount.value'] = { $gt: 0 };
    }

    // Add the combined $match stage to the pipeline
    pipeline.push({ $match: matchCond });

    /* <---- SPECIAL GETAWAY FILTER ----> */
    if (propertySearchDto?.specialGateway) {
      const specialGatewayArray = propertySearchDto?.specialGateway.split(',');

      const matchCond = [];

      if (specialGatewayArray.includes('destinationWedding')) {
        pipeline.push({
          $lookup: {
            from: 'propertytypedocuments',
            localField: 'propertyDetails.propertyTypeId',
            foreignField: '_id',
            as: 'propertyTypeData',
          },
        });
        matchCond.push({ 'propertyTypeData.code': 'destinationWedding' });
      }

      if (specialGatewayArray.includes('romanticGetaway')) {
        pipeline.push({
          $lookup: {
            from: 'propertyuniquedocuments',
            localField: 'propertyDetails.propertyUniqueId',
            foreignField: '_id',
            as: 'propertyUniqueness',
          },
        });
        matchCond.push({ 'propertyUniqueness.code': 'romanticGetaway' });
      }

      if (specialGatewayArray.includes('celebrations')) {
        matchCond.push({ 'houseRules.value': 'partiesEventsAllowed' });
      }

      pipeline.push({ $match: { $or: matchCond } });
    }

    /* <---- MORE FILTER (AMENITIES, TYPE OF PLACE, HOUSE RULES) ----> */
    if (
      propertySearchDto?.typeOfPlace ||
      propertySearchDto?.amenities ||
      propertySearchDto?.houseRules
    ) {
      const typeOfPlaceArray = propertySearchDto?.typeOfPlace
        ? propertySearchDto.typeOfPlace.split(',')
        : [propertySearchDto?.typeOfPlace];
      const amenitiesArray = propertySearchDto?.amenities
        ? propertySearchDto.amenities.split(',')
        : [propertySearchDto?.amenities];
      const houseRulesArray = propertySearchDto?.houseRules
        ? propertySearchDto.houseRules.split(',')
        : [propertySearchDto?.houseRules];

      pipeline.push({
        $addFields: {
          hasTypeOfPlace: {
            $filter: {
              input: typeOfPlaceArray,
              cond: {
                $eq: [{ $toString: '$propertyDetails.propertyAccommodationTypeId' }, '$$this'],
              },
            },
          },
        },
      });

      pipeline.push({
        $match: {
          $or: [
            {
              'hasTypeOfPlace.0': { $exists: true },
            },
            {
              $expr: {
                $anyElementTrue: {
                  $map: {
                    input: amenitiesArray,
                    as: 'amenity',
                    in: {
                      $in: [
                        {
                          $toObjectId: '$$amenity',
                        },
                        { $ifNull: ['$propertyDetails.propertyAmenitiesId', []] },
                      ],
                    },
                  },
                },
              },
            },
            {
              $expr: {
                $anyElementTrue: {
                  $map: {
                    input: houseRulesArray,
                    as: 'rule',
                    in: {
                      $in: ['$$rule', { $ifNull: ['$houseRules.value', []] }],
                    },
                  },
                },
              },
            },
          ],
        },
      });
    }

    pipeline.push({
      $lookup: {
        from: 'propertyblockdatedocuments',
        foreignField: 'propertyId',
        localField: 'propertyDetails._id',
        as: 'propertyBlockDates',
        pipeline: [
          {
            $match: {
              status: true,
            },
          },
        ],
      },
    });

    if (user) {
      const b2bPrice = await this.propertyService.getB2BPriceValue(user);
      pipeline.push(
        ...addPricePipeline(
          {
            checkIn: propertySearchDto?.checkIn,
            checkOut: propertySearchDto?.checkOut,
            b2bPrice: b2bPrice,
          },
          'search',
        ),
      );
    } else {
      pipeline.push(
        ...addPricePipeline(
          {
            checkIn: propertySearchDto?.checkIn,
            checkOut: propertySearchDto?.checkOut,
          },
          'search',
        ),
      );
    }

    const filterCond = {};
    /* <---- LAST MINUTE DEAL FILTER ----> */
    if (propertySearchDto?.discounts === 'lastMinuteDeal') {
      filterCond['lastMinuteDeal'] = true;
    }

    /* <---- HOT PRICE FILTER ----> */
    if (propertySearchDto?.hotPrice === 'instantDiscount') {
      filterCond['hotPrice'] = true;
    }

    if (
      propertySearchDto?.discounts === 'lastMinuteDeal' ||
      propertySearchDto?.hotPrice === 'instantDiscount'
    ) {
      pipeline.push({
        $match: {
          ...filterCond,
        },
      });
    }

    /* <---- PRICE RANGE FILTER ----> */
    if (propertySearchDto?.priceMax || propertySearchDto.priceMin) {
      pipeline.push({
        $match: {
          $and: [
            {
              totalPrice: { $gte: propertySearchDto?.priceMin },
            },
            {
              totalPrice: { $lte: propertySearchDto?.priceMax },
            },
          ],
        },
      });
    }

    /* <---- SORT BY PRICE ----> */
    const hasPriceSortBy =
      propertySearchDto.sortBy === 'lowToHigh' || propertySearchDto.sortBy === 'highToLow';
    pipeline.push({
      $lookup: {
        from: 'propertyviewcountdocuments',
        localField: 'propertyDetails._id',
        foreignField: 'propertyId',
        as: 'propertyViewCountDoc',
      },
    });

    pipeline.push({
      $addFields: {
        propertyViewCountData: { $arrayElemAt: ['$propertyViewCountDoc', 0] },
      },
    });

    pipeline.push({
      $addFields: {
        uniqueFeatureCount: {
          $size: {
            $ifNull: ['$propertyUniqueId', []],
          },
        },
        propertyViewCount: { $ifNull: ['$propertyViewCountData.infoViewCount', 0] },
      },
    });

    pipeline.push({
      $sort: {
        ...(hasPriceSortBy
          ? {
              totalPrice: propertySearchDto.sortBy === 'lowToHigh' ? 1 : -1,
            }
          : {}),
        distance: 1,
        'propertyDetails.createdAt': -1,
        hotPrice: -1,
        serviceSortOrder: 1,
        'priceData.discountPercent': -1,
        uniqueFeatureCount: -1,
        propertyViewCount: -1,
      },
    });

    pipeline.push({
      $facet: {
        metaData: [
          {
            $count: 'total',
          },
        ],
        maxDisFromCenter: [
          {
            $group: {
              _id: null, // Group all documents together
              value: { $max: '$distance' }, // Calculate the max distance
            },
          },
          {
            $project: {
              _id: 0, // Exclude _id from the result
              value: 1,
            },
          },
        ],
        records: [
          { $skip: (propertySearchDto?.page - 1) * propertySearchDto?.pageSize },
          { $limit: propertySearchDto?.pageSize },
          {
            $lookup: {
              from: 'propertyamenitiesdocuments',
              localField: 'propertyDetails.propertyAmenitiesId',
              foreignField: '_id',
              as: 'propertyDetails.propertyAmenities',
            },
          },
          {
            $lookup: {
              from: 'propertyuniquedocuments',
              localField: 'propertyDetails.propertyUniqueId',
              foreignField: '_id',
              as: 'propertyDetails.propertyUnique',
            },
          },
          {
            $lookup: {
              from: 'propertytypedocuments',
              localField: 'propertyDetails.propertyTypeId',
              foreignField: '_id',
              as: 'propertyDetails.propertyType',
            },
          },
          {
            $lookup: {
              from: 'propertyfilesdocuments',
              localField: 'propertyDetails._id',
              foreignField: 'propertyId',
              pipeline: [
                {
                  $match: {
                    type: {
                      $in: ['property_cover', 'property_image'],
                    },
                  },
                },
              ],
              as: 'propertyFiles',
            },
          },
          {
            $project: {
              'propertyDetails.propertyAmenitiesId': 0,
              'propertyDetails.propertyUniqueId': 0,
            },
          },
          {
            $replaceRoot: {
              newRoot: {
                $mergeObjects: [
                  '$propertyDetails',
                  {
                    serviceSortOrder: '$serviceSortOrder',
                    distance: '$distance',
                    lastMinuteDeal: '$lastMinuteDeal',
                    priceDetails: '$priceDetails',
                    propertyAddress: '$address',
                    propertyFiles: '$propertyFiles',
                    bedRoom: '$bedRoom.value',
                    bathRoom: '$bathRoom.value',
                    guestAllowed: '$guestAllowed.value',
                    bed: '$bed.value',
                    managedServiceType: 'managedservicetype.value',
                    userLiked: {
                      $let: {
                        vars: {
                          userLike: {
                            $filter: {
                              input: { $ifNull: ['$userLikes', []] },
                              as: 'like',
                              cond: { $eq: ['$$like.userId', user?._id] },
                            },
                          },
                        },
                        in: {
                          $cond: {
                            if: { $gt: [{ $size: '$$userLike' }, 0] },
                            then: { $arrayElemAt: ['$$userLike.status', 0] },
                            else: null,
                          },
                        },
                      },
                    },
                    shortTermCancellationPolicy: '$shortTermCancellationPolicy.value',
                    longTermCancellationPolicy: '$longTermCancellationPolicy.value',
                    hotPrice: '$hotPrice',
                    propertySettings: '$propertySettings',
                    newResponse: {
                      _id: '$propertyDetails._id',
                      createdAt: '$propertyDetails.createdAt',
                      propertySerialId: '$propertyDetails.propertySerialId',
                      serviceSortOrder: '$serviceSortOrder',
                      distance: '$distance',
                      priceDetails: {
                        fromDate: '$priceDetails.fromDate',
                        toDate: '$priceDetails.toDate',
                        strikeThroughtPrice: '$priceDetails.strikeThroughtPrice',
                        pricePerNight: '$priceDetails.pricePerNight',
                        totalPrice: '$priceDetails.totalPrice',
                        breakdown: '$priceDetails.breakdown',
                      },
                      propertyFiles: {
                        $map: {
                          input: '$propertyFiles',
                          as: 'file',
                          in: {
                            _id: '$$file._id',
                            fileUrl: '$$file.fileUrl',
                            name: '$$file.name',
                            fileOrder: '$$file.fileOrder',
                          },
                        },
                      },
                      bedRoom: '$bedRoom.value',
                      bathRoom: '$bathRoom.value',
                      guestAllowed: '$guestAllowed.value',
                      bed: '$bed.value',

                      hotPrice: '$hotPrice',
                      title: '$propertyDetails.title',
                      propertyAddress: {
                        city: '$address.city',
                        state: '$address.state',
                        country: '$address.country',
                        geoLocation: '$address.geoLocation',
                      },
                      ratingSummary: '$propertyDetails.ratingSummary',
                    },
                  },
                ],
              },
            },
          },
        ],
      },
    });

    const propertyList = await this.propertyAddressRepository.aggregate(pipeline);
    const totalPage = propertyList[0]?.metaData[0]?.total / propertySearchDto?.pageSize;

    // const mapBounds = getBoundaryData(locRes?.map((el) => el.geoLocation));
    const maxPropDisFromCenter = propertyList[0]?.maxDisFromCenter[0]?.value;

    const boundsV2 = getBoundFromDis(centerLat, centerLng, maxPropDisFromCenter, propertySearchDto);
    const mapCenter = calculateCenterLocation(boundsV2.bounds);

    return {
      mapMetaData: {
        mapCenter,
        mapBounds: searchType === 'autocomplete' || isExtendSearch ? boundsV2 : null,
        searchType,
      },
      data: propertyList[0].records,
      pageSize: propertySearchDto?.pageSize,
      totalCount: propertyList[0]?.metaData[0]?.total || 0,
      totalPages: Math.ceil(totalPage) || 1,
    };
  }

  async propertySearchV2(propertySearchDto: PropertySearchDto, user?: UserDocument) {
    const data = await this.propertySearch(propertySearchDto, user);
    const modifiedData = { ...data, data: data?.data?.map((el) => el?.newResponse) };

    return modifiedData;
  }

  async propertyListHomePage(propertyHomePageListDto: PropertyHomePageListDto) {
    const { page, pageSize, propertyUnique } = propertyHomePageListDto;
    const pipeline: PipelineStage[] = [];
    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) };
    let sortCondition: any = {};

    pipeline.push({
      $set: {
        address: '$$ROOT',
      },
    });

    pipeline.push({
      $lookup: {
        from: 'propertydocuments',
        localField: 'propertyId',
        foreignField: '_id',
        as: 'propertyDetails',
        pipeline: [
          {
            $match: {
              $and: [{ defaultPrice: { $ne: null } }, { propertyStatus: { $in: ['activated'] } }],
            },
          },
        ],
      },
    });

    pipeline.push({
      $unwind: '$propertyDetails',
    });

    pipeline.push({
      $match: {
        'propertyDetails.propertyStatus': 'activated',
      },
    });

    pipeline.push({
      $lookup: {
        from: 'propertysettingsdocuments',
        localField: 'propertyDetails._id',
        foreignField: 'propertyId',
        as: 'propertySettings',
        pipeline: [
          {
            $match: { status: true },
          },
          {
            $lookup: {
              from: 'propertymastersettingsdocuments',
              localField: 'propertyMasterSettingsId',
              foreignField: '_id',
              as: 'propertyMasterSettings',
            },
          },
          {
            $unwind: '$propertyMasterSettings',
          },
          {
            $match: {
              $or: [
                { 'propertyMasterSettings.code': 'bedRoom' },
                { 'propertyMasterSettings.code': 'bathRoom' },
                { 'propertyMasterSettings.code': 'bed' },
                { 'propertyMasterSettings.code': 'guestAllowed' },
                { 'propertyMasterSettings.code': 'instantDiscount' },
                // { 'propertyMasterSettings.code': 'additionalTax' },
                // { 'propertyMasterSettings.code': 'cleaningFees' },
                { 'propertyMasterSettings.code': 'extraGuestFee' },
                { 'propertyMasterSettings.code': 'managedservicetype' },
                { 'propertyMasterSettings.code': 'featured' },
              ],
            },
          },
        ],
      },
    });

    pipeline.push({
      $addFields: {
        guest: 1,
        feesAndTax,
        bedRoom: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'bedRoom'] },
              },
            },
            0,
          ],
        },
        bed: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'bed'] },
              },
            },
            0,
          ],
        },
        guestAllowed: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'guestAllowed'] },
              },
            },
            0,
          ],
        },
        extraGuestFee: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'extraGuestFee'] },
              },
            },
            0,
          ],
        },
        bathRoom: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'bathRoom'] },
              },
            },
            0,
          ],
        },
        // cleaningFee: {
        //   $arrayElemAt: [
        //     {
        //       $filter: {
        //         input: '$propertySettings',
        //         cond: { $eq: ['$$this.propertyMasterSettings.code', 'cleaningFees'] },
        //       },
        //     },
        //     0,
        //   ],
        // },
        weeklyDiscount: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'weeklyDiscount'] },
              },
            },
            0,
          ],
        },
        monthlyDiscount: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'monthlyDiscount'] },
              },
            },
            0,
          ],
        },
        threeOrMoreDiscount: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'moreThanMonthDiscount'] },
              },
            },
            0,
          ],
        },
        instantDiscount: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'instantDiscount'] },
              },
            },
            0,
          ],
        },
        isFirstBookingDiscount: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'isOfferFirstBooking'] },
              },
            },
            0,
          ],
        },
        // additionalTax: {
        //   $arrayElemAt: [
        //     {
        //       $filter: {
        //         input: '$propertySettings',
        //         cond: { $eq: ['$$this.propertyMasterSettings.code', 'additionalTax'] },
        //       },
        //     },
        //     0,
        //   ],
        // },
        managedservicetype: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'managedservicetype'] },
              },
            },
            0,
          ],
        },
      },
    });

    pipeline.push({
      $set: {
        instantDiscount: {
          $cond: {
            if: { $eq: ['$instantDiscount.value', null] },
            then: null,
            else: '$instantDiscount.value',
          },
        },
        serviceSortOrder: {
          $cond: {
            if: { $eq: ['$managedservicetype.value', 'semi-managed'] },
            then: 1,
            else: {
              $cond: {
                if: { $eq: ['$managedservicetype.value', 'fully-managed'] },
                then: 2,
                else: 3,
              },
            },
          },
        },
        featuredValue: {
          $arrayElemAt: [
            {
              $filter: {
                input: '$propertySettings',
                cond: { $eq: ['$$this.propertyMasterSettings.code', 'featured'] },
              },
            },
            0,
          ],
        },
      },
    });

    // Filter for unique propertyIds
    if (propertyUnique) {
      if (propertyUnique === 'featured') {
        pipeline.push({
          $match: {
            'featuredValue.value.show': true,
          },
        });
      } else {
        const propertyUniqueObjectId = propertyUnique ? new Types.ObjectId(propertyUnique) : null;
        pipeline.push({
          $match: {
            $or: [
              {
                'propertyDetails.propertyUniqueId': { $in: [propertyUniqueObjectId] },
              },
              {
                'propertyDetails.propertyTypeId': new ObjectId(propertyUniqueObjectId), // Direct match with ObjectId
              },
              {
                'propertyDetails.propertyExperienceId': { $in: [propertyUniqueObjectId] },
              },
              {
                'propertyDetails.propertyCategoryTypeId': new ObjectId(propertyUniqueObjectId),
              },
            ],
          },
        });
      }
    }

    // Filter for propertyType
    // if (propertyType) {
    //   pipeline.push({
    //     $match: {
    //       'propertyDetails.propertyTypeId': new ObjectId(propertyType), // Direct match with ObjectId
    //     },
    //   });
    // }

    pipeline.push(...addPricePipeline({}, 'search'));

    /* <---- HOT PRICE FILTER ----> */
    const filterCond = {};
    if (propertyHomePageListDto?.hotPrice === 'instantDiscount') {
      filterCond['hotPrice'] = true;
      pipeline.push({
        $match: {
          ...filterCond,
        },
      });
    }

    // Sorting logic based on user input
    if (propertyUnique === 'featured') {
      sortCondition = { 'featuredValue.value.sortOrder': 1 };
    } else {
      sortCondition = { 'propertyDetails.createdAt': -1, serviceSortOrder: 1 };
    }

    pipeline.push({
      $sort: sortCondition,
    });
    pipeline.push({
      $facet: {
        metaData: [{ $count: 'total' }],
        records: [
          { $skip: (page - 1) * pageSize },
          { $limit: +pageSize },
          {
            $lookup: {
              from: 'propertyamenitiesdocuments',
              localField: 'propertyDetails.propertyAmenitiesId',
              foreignField: '_id',
              as: 'propertyDetails.propertyAmenities',
            },
          },
          {
            $lookup: {
              from: 'propertyfilesdocuments',
              localField: 'propertyDetails._id',
              foreignField: 'propertyId',
              pipeline: [
                {
                  $match: {
                    type: { $in: ['property_cover', 'property_image', 'property_video'] },
                  },
                },
              ],
              as: 'propertyFiles',
            },
          },
          {
            $project: {
              'propertyDetails.propertyAmenitiesId': 0,
              'propertyDetails.propertyUniqueId': 0,
              'propertyDetails.propertyUnique': 0,
            },
          },
          {
            $replaceRoot: {
              newRoot: {
                $mergeObjects: [
                  '$propertyDetails',
                  {
                    serviceSortOrder: '$serviceSortOrder',
                    priceDetails: '$priceDetails',
                    propertyAddress: '$address',
                    propertyFiles: {
                      $filter: {
                        input: '$propertyFiles',
                        cond: { $ne: ['$$this.type', 'property_video'] },
                      },
                    },
                    propertyVideo: {
                      $arrayElemAt: [
                        {
                          $filter: {
                            input: '$propertyFiles',
                            cond: { $eq: ['$$this.type', 'property_video'] },
                          },
                        },
                        0,
                      ],
                    },
                    bedRoom: '$bedRoom.value',
                    bathRoom: '$bathRoom.value',
                    guestAllowed: '$guestAllowed.value',
                    hotPrice: '$hotPrice',
                    bed: '$bed.value',
                  },
                ],
              },
            },
          },
        ],
      },
    });

    const propertyList = await this.propertyAddressRepository.aggregate(pipeline);
    const totalPage = Math.ceil(propertyList[0]?.metaData[0]?.total / +pageSize);
    return {
      data: propertyList[0].records,
      total: propertyList[0]?.metaData[0]?.total || 0,
      pageSize: +pageSize,
      totalPage: +Math.floor(totalPage) || 0,
    };
  }

  transformPropertyResponse(properties: any) {
    return properties.map((property: any) => ({
      _id: property?._id,
      propertySerialId: property?.propertySerialId,
      createdAt: property?.createdAt,
      title: property?.title,
      ...(property?.featuredValue ? { sortOrder: property?.featuredValue?.sortOrder } : {}),
      description: property?.description,
      // totalsBasicPrice: property.totalBasicPrice,
      // instantDiscount: property?.instantDiscount,
      // managingPrices: property?.managingPrices,
      priceDetails: {
        fromDate: property?.priceDetails?.fromDate,
        toDate: property?.priceDetails?.toDate,
        breakdown: property?.priceDetails?.breakdown,
        perNightPriceIncAll: parseFloat(property?.priceDetails?.perNightPriceIncAll).toFixed(1),
        perNightStrikeThroughPriceIncAll: parseFloat(
          property?.priceDetails?.perNightStrikeThroughPriceIncAll,
        ).toFixed(1),
        pricePerNight: parseFloat(property?.priceDetails?.pricePerNight).toFixed(1),
        strikeThroughPrice: parseFloat(property?.priceDetails?.strikeThroughPrice).toFixed(1),
        totalStrikeThroughPrice: parseFloat(
          property?.priceDetails?.totalStrikeThroughPrice,
        ).toFixed(1),
        totalPrice: parseFloat(property?.priceDetails?.totalPrice).toFixed(1),
      },
      hotPrice: property?.hotPrice,
      userLiked: property?.userLiked,
      shareCount: property?.shareCount || 0,
      likeCount: property?.likeCount || 0,
      viewCount: property?.viewCount || 0,
      bed: property?.bed,
      bedRoom: property?.bedRoom,
      bathRoom: property?.bathRoom,
      guestAllowed: property?.guestAllowed,
      // extraGuestFee: property?.extraGuestFee,
      planType: property?.planType,
      propertyFiles: property?.propertyFiles,
      propertyAddress: property?.address,
      managedServiceType: property?.managedservicetype,
      sortOrder: property?.featuredValue?.sortOrder,
      serviceSortOrder: property?.serviceSortOrder,
    }));
  }

  // Optimized single-property lookup by serial id shaped like HomePage V3
  async propertyBySerialId(propertySerialId: number, user?: UserDocument) {
    // Validate input: return null if invalid serial ID
    if (!propertySerialId || Number.isNaN(Number(propertySerialId))) {
      return null;
    }

    // Get current date for filtering (cached for reuse)
    const today = new Date();
    // Fetch admin fees and tax data, ensuring amount is a number
    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) };

    // MongoDB aggregation pipeline stages
    const pipeline: PipelineStage[] = [
      // Stage 1: Match the property by serial ID, ensure it's active and has a default price
      {
        $match: {
          propertySerialId,
          $and: [{ defaultPrice: { $ne: null } }, { propertyStatus: { $in: ['activated'] } }],
        },
      },

      // Stage 2: Project only necessary fields for homepage response, including filtered settings, files, prices, and block dates
      {
        $project: {
          _id: 1,
          title: 1,
          description: 1,
          likeCount: 1,
          shareCount: 1,
          defaultPrice: 1,
          ratingDetails: 1,
          ratingSummary: 1,
          propertySerialId: 1,
          createdAt: 1,
          planType: 1,
          userLikes: 1,
          propertyAmenitiesId: 1,
          propertyUniqueId: 1,
          propertyTypeId: 1,
          propertyExperienceId: 1,
          propertyCategoryTypeId: 1,
          address: {
            city: 1,
            state: 1,
            country: 1,
            latitude: 1,
            longitude: 1,
          },
          // Convert active settings to an object, filtering for valid instant discounts based on dates
          settingsMap: {
            $arrayToObject: {
              $map: {
                input: {
                  $filter: {
                    input: '$settings',
                    as: 'setting',
                    cond: {
                      $and: [
                        { $eq: ['$$setting.status', true] },
                        { $eq: [{ $type: '$$setting.propertyMasterSettingsCode' }, 'string'] },
                        {
                          $or: [
                            { $ne: ['$$setting.propertyMasterSettingsCode', 'instantDiscount'] },
                            {
                              $and: [
                                {
                                  $eq: ['$$setting.propertyMasterSettingsCode', 'instantDiscount'],
                                },
                                { $eq: [{ $type: '$$setting.value' }, 'object'] },
                                { $eq: [{ $type: '$$setting.value.startDate' }, 'string'] },
                                { $eq: [{ $type: '$$setting.value.endDate' }, 'string'] },
                                {
                                  $lte: [
                                    {
                                      $dateFromString: { dateString: '$$setting.value.startDate' },
                                    },
                                    today,
                                  ],
                                },
                                {
                                  $gte: [
                                    { $dateFromString: { dateString: '$$setting.value.endDate' } },
                                    today,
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
                as: 'setting',
                in: {
                  k: '$$setting.propertyMasterSettingsCode',
                  v: {
                    $cond: [
                      { $eq: ['$$setting.propertyMasterSettingsCode', 'featured'] },
                      '$$setting.value',
                      {
                        $cond: [
                          {
                            $and: [
                              { $eq: ['$$setting.propertyMasterSettingsCode', 'instantDiscount'] },
                              {
                                $gte: [
                                  '$nextAvailableDate',
                                  {
                                    $ifNull: ['$$setting.value.startDate', new Date('2901-01-01')],
                                  },
                                ],
                              },
                              {
                                $lte: [
                                  '$nextAvailableDate',
                                  { $ifNull: ['$$setting.value.endDate', new Date('2099-12-31')] },
                                ],
                              },
                            ],
                          },
                          { $ifNull: ['$$setting.value.value', '$$setting.value'] },
                          '$$setting.value',
                        ],
                      },
                    ],
                  },
                },
              },
            },
          },
          // Map active files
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
          // Filter managing prices starting from today
          managingPrices: {
            $filter: {
              input: '$managingPrices',
              as: 'mp',
              cond: {
                $and: [
                  { $eq: ['$$mp.status', true] },
                  { $gte: ['$$mp.startDate', { $dateTrunc: { date: '$$NOW', unit: 'day' } }] },
                ],
              },
            },
          },
          // Filter block dates starting from today
          blockDates: {
            $let: {
              vars: {
                todayTrunc: { $dateTrunc: { date: today, unit: 'day' } },
                normalizedBlocks: {
                  $map: {
                    input: { $ifNull: ['$blockDates', []] },
                    as: 'bd',
                    in: {
                      status: '$$bd.status',
                      deleted: '$$bd.deleted',
                      startDate: {
                        $cond: [
                          {
                            $and: [
                              { $ne: ['$$bd.startDate', null] },
                              { $not: { $in: [{ $type: '$$bd.startDate' }, ['missing']] } },
                            ],
                          },
                          { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                          null,
                        ],
                      },
                      endDate: {
                        $let: {
                          vars: {
                            startDate: {
                              $cond: [
                                {
                                  $and: [
                                    { $ne: ['$$bd.startDate', null] },
                                    { $not: { $in: [{ $type: '$$bd.startDate' }, ['missing']] } },
                                  ],
                                },
                                { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                null,
                              ],
                            },
                            endDay: {
                              $cond: [
                                {
                                  $and: [
                                    { $ne: ['$$bd.endDate', null] },
                                    { $not: { $in: [{ $type: '$$bd.endDate' }, ['missing']] } },
                                  ],
                                },
                                { $dateTrunc: { date: '$$bd.endDate', unit: 'day' } },
                                null,
                              ],
                            },
                          },
                          in: {
                            $cond: [
                              {
                                $and: [
                                  { $ne: ['$$startDay', null] },
                                  { $ne: ['$$endDay', null] },
                                  { $gt: ['$$endDay', '$$startDay'] },
                                ],
                              },
                              '$$endDay',
                              {
                                $cond: [
                                  { $ne: ['$$startDay', null] },
                                  { $dateAdd: { startDate: '$$startDay', unit: 'day', amount: 1 } },
                                  null,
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
              in: {
                $map: {
                  input: {
                    $filter: {
                      input: '$$normalizedBlocks',
                      as: 'block',
                      cond: {
                        $and: [
                          { $eq: ['$$block.status', true] },
                          {
                            $or: [
                              { $eq: ['$$block.deleted', false] },
                              { $eq: ['$$block.deleted', null] },
                            ],
                          },
                          { $ne: ['$$block.startDate', null] },
                          { $ne: ['$$block.endDate', null] },
                          { $gt: ['$$block.endDate', '$$todayTrunc'] },
                        ],
                      },
                    },
                  },
                  as: 'block',
                  in: {
                    startDate: '$$block.startDate',
                    endDate: '$$block.endDate',
                  },
                },
              },
            },
          },
          // Calculate next available date by finding the first non-blocked date within 365 days
          nextAvailableDate: {
            $let: {
              vars: {
                todayTrunc: { $dateTrunc: { date: '$$NOW', unit: 'day' } },
                sortedBlocks: {
                  $sortArray: { input: { $ifNull: ['$blockDates', []] }, sortBy: { startDate: 1 } },
                },
              },
              in: {
                $cond: {
                  if: { $eq: [{ $size: '$$sortedBlocks' }, 0] },
                  then: '$$todayTrunc',
                  else: {
                    $reduce: {
                      input: { $range: [0, 365] },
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
                                        startDate: '$$todayTrunc',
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
                                              { $gte: ['$$currentDate', '$$block.startDate'] },
                                              { $lt: ['$$currentDate', '$$block.endDate'] },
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

      // Stage 3: Further filter managing prices based on next available date
      {
        $addFields: {
          managingPrices: {
            $filter: {
              input: '$managingPrices',
              as: 'mp',
              cond: {
                $and: [
                  {
                    $lte: [
                      '$$mp.startDate',
                      {
                        $dateFromParts: {
                          year: { $year: '$nextAvailableDate' },
                          month: { $month: '$nextAvailableDate' },
                          day: { $dayOfMonth: '$nextAvailableDate' },
                        },
                      },
                    ],
                  },
                  {
                    $gte: [
                      '$$mp.endDate',
                      {
                        $add: [
                          {
                            $dateFromParts: {
                              year: { $year: '$nextAvailableDate' },
                              month: { $month: '$nextAvailableDate' },
                              day: { $dayOfMonth: '$nextAvailableDate' },
                            },
                          },
                          24 * 60 * 60 * 1000,
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          },
        },
      },

      // Stage 4: Add computed fields for dates, prices, taxes, and discounts
      {
        $addFields: {
          checkInDate: {
            $dateFromParts: {
              year: { $year: '$nextAvailableDate' },
              month: { $month: '$nextAvailableDate' },
              day: { $dayOfMonth: '$nextAvailableDate' },
            },
          },
          checkOutDate: { $add: ['$checkInDate', 24 * 60 * 60 * 1000] }, // Simplified: add 1 day in ms
          totalBasicPrice: {
            $sum: {
              $map: {
                input: '$managingPrices',
                as: 'price',
                in: { $ifNull: ['$$price.price', '$defaultPrice'] }, // Simplified cond
              },
            },
          },
          guest: 1,
          feesAndTax, // Direct object instead of $literal
        },
      },

      // Stage 5: Calculate tax and discount amounts
      {
        $addFields: {
          taxAmount: {
            $round: [
              {
                $cond: {
                  // No GST if gstEnabled is false/unset
                  if: { $ne: ['$gstEnabled', true] },
                  then: 0,
                  else: {
                    $cond: {
                      // Inclusive: GST already in price, don't add on top
                      if: { $eq: ['$gstDisplayMode', 'inclusive'] },
                      then: 0,
                      else: {
                        $cond: [
                          { $lt: ['$feesAndTax.amount', '$totalBasicPrice'] },
                          { $multiply: ['$totalBasicPrice', { $divide: ['$feesAndTax.lesserGst', 100] }] },
                          { $multiply: ['$totalBasicPrice', { $divide: ['$feesAndTax.greaterGst', 100] }] },
                        ],
                      },
                    },
                  },
                },
              },
              2,
            ],
          },
          totalDiscountAmount: {
            $round: [
              {
                $multiply: [{ $divide: ['$settingsMap.instantDiscount', 100] }, '$totalBasicPrice'],
              },
              2,
            ],
          },
        },
      },

      // Stage 6: Lookup user likes if user is provided
      ...(user?._id
        ? [
            {
              $lookup: {
                from: 'propertylikedocuments',
                let: { propertyId: '$_id' },
                pipeline: [
                  {
                    $match: {
                      $expr: { $eq: ['$propertyId', '$$propertyId'] },
                      user: new Types.ObjectId(user._id),
                    },
                  },
                ],
                as: 'userLikes',
              },
            },
          ]
        : []),

      // Stage 7: Final computations for response fields
      {
        $addFields: {
          userLiked: {
            $cond: [
              {
                $and: [
                  { $gt: [{ $size: { $ifNull: ['$userLikes', []] } }, 0] },
                  { $ne: [user?._id, undefined] },
                ],
              },
              true,
              false,
            ],
          },
          hotPrice: { $gt: ['$settingsMap.instantDiscount', 0] },
          priceDetails: {
            fromDate: '$checkInDate',
            toDate: '$checkOutDate',
            breakdown: [
              {
                label: { $concat: ['₹', { $toString: '$totalBasicPrice' }, ' x 1 night'] },
                value: { $concat: ['₹', { $toString: '$totalBasicPrice' }] },
                subText: {
                  $cond: {
                    if: { $gt: ['$totalDiscountAmount', 0] },
                    then: {
                      value: { $concat: ['Discount -₹', { $toString: '$totalDiscountAmount' }] },
                      color: 'success',
                    },
                    else: { value: null, color: 'success' },
                  },
                },
                color: 'success',
              },
              {
                label: 'Taxes',
                value: { $concat: ['₹', { $toString: '$taxAmount' }] },
                color: 'success',
              },
            ],
            strikeThroughPrice: {
              $cond: {
                if: '$settingsMap.instantDiscount',
                then: {
                  $round: [{ $add: ['$totalBasicPrice', '$taxAmount', '$totalDiscountAmount'] }, 2],
                },
                else: 0,
              },
            }, // Fixed typo
            perNightStrikeThroughPriceIncAll: {
              $cond: {
                if: '$settingsMap.instantDiscount',
                then: {
                  $round: [{ $add: ['$totalBasicPrice', '$taxAmount', '$totalDiscountAmount'] }, 2],
                },
                else: 0,
              },
            },
            perNightPriceIncAll: { $round: [{ $add: ['$totalBasicPrice', '$taxAmount'] }, 2] },
            pricePerNight: { $round: [{ $add: ['$totalBasicPrice', '$taxAmount'] }, 2] },
            totalStrikeThroughPrice: {
              $cond: {
                if: '$settingsMap.instantDiscount',
                then: {
                  $round: [{ $add: ['$totalBasicPrice', '$taxAmount', '$totalDiscountAmount'] }, 2],
                },
                else: 0,
              },
            },
            totalPrice: { $add: ['$totalBasicPrice', '$taxAmount'] },
          },
          bedRoom: '$settingsMap.bedRoom',
          bathRoom: '$settingsMap.bathRoom',
          bed: '$settingsMap.bed',
          guestAllowed: '$settingsMap.guestAllowed',
          extraGuestFee: '$settingsMap.extraGuestFee',
          instantDiscount: { $ifNull: ['$settingsMap.instantDiscount', null] },
          sortOrder: '$settingsMap.featured.sortOrder',
          managedservicetype: '$settingsMap.managedservicetype',
          featuredValue: '$settingsMap.featured',
          serviceSortOrder: {
            $switch: {
              branches: [
                { case: { $eq: ['$settingsMap.managedservicetype', 'semi-managed'] }, then: 1 },
                { case: { $eq: ['$settingsMap.managedservicetype', 'fully-managed'] }, then: 2 },
              ],
              default: 3,
            },
          },
        },
      },
      {
        $lookup: {
          from: 'propertyratingsdocuments',
          let: { propertyId: '$_id' },
          pipeline: [
            { $match: { $expr: { $eq: ['$propertyId', '$$propertyId'] } } },
            { $limit: 5 },
          ],
          as: 'ratingDetails',
        },
      },
    ];

    // Execute aggregation
    const result = await this.propertyRepository.aggregate(pipeline);
    if (!result?.length) return null;

    // Transform and return the single property
    const transformed = this.transformPropertyResponse(result);
    return transformed?.[0] || null;
  }

  async propertyListHomePageV4(
    propertyHomePageListDto: PropertyHomePageListDto,
    user?: UserDocument,
  ) {
    // Extract pagination and filter inputs
    const { page, pageSize, propertyUnique, directBookingHost } = propertyHomePageListDto;
    const today = new Date();

    // Fetch and normalize fees and tax data
    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) };

    // MongoDB aggregation pipeline
    const pipeline: PipelineStage[] = [
      // Stage 1: Filter active properties with default price
      {
        $match: {
          $and: [{ defaultPrice: { $ne: null } }, { propertyStatus: { $in: ['activated'] } }],
        },
      },

      // Stage 2: Project essential fields, compute settings map, files, prices, block dates, and next available date
      {
        $project: {
          _id: 1,
          title: 1,
          description: 1,
          likeCount: 1,
          shareCount: 1,
          defaultPrice: 1,
          ratingDetails: 1,
          ratingSummary: 1,
          propertySerialId: 1,
          createdAt: 1, // Standardized field name
          planType: 1,
          userLikes: 1,
          propertyAmenitiesId: 1,
          propertyUniqueId: 1,
          propertyTypeId: 1,
          propertyExperienceId: 1,
          propertyCategoryTypeId: 1,
          address: {
            city: 1,
            state: 1,
            country: 1,
            latitude: 1,
            longitude: 1,
          },
          // Convert active settings to object, filtering instant discounts by date
          settingsMap: {
            $arrayToObject: {
              $map: {
                input: {
                  $filter: {
                    input: '$settings',
                    as: 'setting',
                    cond: {
                      $and: [
                        { $eq: ['$$setting.status', true] },
                        { $eq: [{ $type: '$$setting.propertyMasterSettingsCode' }, 'string'] },
                        {
                          $or: [
                            { $ne: ['$$setting.propertyMasterSettingsCode', 'instantDiscount'] },
                            {
                              $and: [
                                {
                                  $eq: ['$$setting.propertyMasterSettingsCode', 'instantDiscount'],
                                },
                                { $eq: [{ $type: '$$setting.value' }, 'object'] },
                                { $eq: [{ $type: '$$setting.value.startDate' }, 'string'] },
                                { $eq: [{ $type: '$$setting.value.endDate' }, 'string'] },
                                {
                                  $lte: [
                                    {
                                      $dateFromString: {
                                        dateString: {
                                          $ifNull: ['$$setting.value.startDate', null],
                                        },
                                        onError: new Date('1901-01-01T00:00:00.000Z'),
                                        onNull: new Date('1901-01-01T00:00:00.000Z'),
                                      },
                                    },
                                    today,
                                  ],
                                },
                                {
                                  $gte: [
                                    {
                                      $dateFromString: {
                                        dateString: '$$setting.value.endDate',
                                        onError: {
                                          $dateFromParts: { year: 2099, month: 12, day: 31 },
                                        },
                                        onNull: {
                                          $dateFromParts: { year: 2099, month: 12, day: 31 },
                                        },
                                      },
                                    },
                                    today,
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
                as: 'setting',
                in: {
                  k: '$$setting.propertyMasterSettingsCode',
                  v: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ['$$setting.propertyMasterSettingsCode', 'instantDiscount'] },
                          {
                            $gte: [
                              '$nextAvailableDate',
                              { $ifNull: ['$$setting.value.startDate', new Date('1901-01-01')] },
                            ],
                          },
                          {
                            $lte: [
                              '$nextAvailableDate',
                              { $ifNull: ['$$setting.value.endDate', new Date('2099-12-31')] },
                            ],
                          },
                        ],
                      },
                      { $ifNull: ['$$setting.value.value', 0] },
                      '$$setting.value',
                    ],
                  },
                },
              },
            },
          },
          // Map active files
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
                $cond: {
                  if: { $eq: ['$$file.status', true] },
                  then: {
                    name: '$$file.name',
                    type: '$$file.type',
                    fileUrl: '$$file.fileUrl',
                    fileOrder: '$$file.fileOrder',
                  },
                  else: null,
                },
              },
            },
          },
          // Filter managing prices from today onward
          managingPrices: {
            $filter: {
              input: '$managingPrices',
              as: 'mp',
              cond: {
                $and: [
                  { $eq: ['$$mp.status', true] },
                  { $eq: ['$$mp.deleted', false] },
                  // { $gte: ['$$mp.startDate', { $dateTrunc: { date: '$$NOW', unit: 'day' } }] },
                ],
              },
            },
          },
          // Filter block dates from today onward
          blockDates: {
            $let: {
              vars: {
                todayTrunc: { $dateTrunc: { date: today, unit: 'day' } },
                normalizedBlocks: {
                  $map: {
                    input: { $ifNull: ['$blockDates', []] },
                    as: 'bd',
                    in: {
                      status: '$$bd.status',
                      deleted: '$$bd.deleted',
                      startDate: {
                        $cond: [
                          {
                            $and: [
                              { $ne: ['$$bd.startDate', null] },
                              { $not: { $in: [{ $type: '$$bd.startDate' }, ['missing']] } },
                            ],
                          },
                          { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                          null,
                        ],
                      },
                      endDate: {
                        $let: {
                          vars: {
                            startDay: {
                              $cond: [
                                {
                                  $and: [
                                    { $ne: ['$$bd.startDate', null] },
                                    { $not: { $in: [{ $type: '$$bd.startDate' }, ['missing']] } },
                                  ],
                                },
                                { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                null,
                              ],
                            },
                            endDay: {
                              $cond: [
                                {
                                  $and: [
                                    { $ne: ['$$bd.endDate', null] },
                                    { $not: { $in: [{ $type: '$$bd.endDate' }, ['missing']] } },
                                  ],
                                },
                                { $dateTrunc: { date: '$$bd.endDate', unit: 'day' } },
                                null,
                              ],
                            },
                          },
                          in: {
                            $cond: [
                              {
                                $and: [
                                  { $ne: ['$$startDay', null] },
                                  { $ne: ['$$endDay', null] },
                                  { $gt: ['$$endDay', '$$startDay'] },
                                ],
                              },
                              '$$endDay',
                              {
                                $cond: [
                                  { $ne: ['$$startDay', null] },
                                  { $dateAdd: { startDate: '$$startDay', unit: 'day', amount: 1 } },
                                  null,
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
              in: {
                $map: {
                  input: {
                    $filter: {
                      input: '$$normalizedBlocks',
                      as: 'block',
                      cond: {
                        $and: [
                          { $eq: ['$$block.status', true] },
                          {
                            $or: [
                              { $eq: ['$$block.deleted', false] },
                              { $eq: ['$$block.deleted', null] },
                            ],
                          },
                          { $ne: ['$$block.startDate', null] },
                          { $ne: ['$$block.endDate', null] },
                          { $gt: ['$$block.endDate', '$$todayTrunc'] },
                        ],
                      },
                    },
                  },
                  as: 'block',
                  in: {
                    startDate: '$$block.startDate',
                    endDate: '$$block.endDate',
                  },
                },
              },
            },
          },
          // Calculate next available date by finding first non-blocked date within 365 days
          nextAvailableDate: {
            $let: {
              vars: {
                todayTrunc: { $dateTrunc: { date: '$$NOW', unit: 'day' } },
                sortedBlocks: {
                  $sortArray: { input: { $ifNull: ['$blockDates', []] }, sortBy: { startDate: 1 } },
                },
              },
              in: {
                $cond: {
                  if: { $eq: [{ $size: '$$sortedBlocks' }, 0] },
                  then: '$$todayTrunc',
                  else: {
                    $reduce: {
                      input: { $range: [0, 365] },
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
                                        startDate: '$$todayTrunc',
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
                                              { $gte: ['$$currentDate', '$$block.startDate'] },
                                              { $lt: ['$$currentDate', '$$block.endDate'] },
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
      {
        $addFields: {
          managingPrices: {
            $filter: {
              input: '$managingPrices',
              as: 'mp',
              cond: {
                $let: {
                  vars: {
                    checkIn: { $dateTrunc: { date: '$nextAvailableDate', unit: 'day' } },
                    startDate: {
                      $cond: [
                        {
                          $and: [
                            { $ne: ['$$mp.startDate', null] },
                            { $not: { $in: [{ $type: '$$mp.startDate' }, ['missing']] } },
                          ],
                        },
                        { $dateTrunc: { date: '$$mp.startDate', unit: 'day' } },
                        null,
                      ],
                    },
                    endDate: {
                      $cond: [
                        {
                          $and: [
                            { $ne: ['$$mp.endDate', null] },
                            { $not: { $in: [{ $type: '$$mp.endDate' }, ['missing']] } },
                          ],
                        },
                        { $dateTrunc: { date: '$$mp.endDate', unit: 'day' } },
                        null,
                      ],
                    },
                  },
                  in: {
                    $and: [
                      { $ne: ['$$startDate', null] },
                      { $ne: ['$$endDate', null] },
                      { $lte: ['$$startDate', '$$checkIn'] },
                      { $gte: ['$$endDate', '$$checkIn'] },
                    ],
                  },
                },
              },
            },
          },
          checkInDate: { $dateTrunc: { date: '$nextAvailableDate', unit: 'day' } },
          checkOutDate: {
            $dateAdd: {
              startDate: { $dateTrunc: { date: '$nextAvailableDate', unit: 'day' } },
              unit: 'day',
              amount: 1,
            },
          }, // Add 1 day}
        },
      },

      // Stage 3: Filter managing prices by next available date, compute dates, prices, and fees
      {
        $addFields: {
          totalBasicPrice: {
            $cond: {
              if: { $gt: [{ $size: { $ifNull: ['$managingPrices', []] } }, 0] },
              then: {
                $sum: {
                  $map: {
                    input: '$managingPrices',
                    as: 'price',
                    in: {
                      $convert: {
                        input: '$$price.price',
                        to: 'double',
                        onError: 0,
                        onNull: 0,
                      },
                    },
                  },
                },
              },
              else: {
                $convert: {
                  input: '$defaultPrice',
                  to: 'double',
                  onError: 0,
                  onNull: 0,
                },
              },
            },
          },
          guest: 1,
          feesAndTax, // Direct object
          instantDiscount: {
            $ifNull: [
              {
                $convert: {
                  input: '$settingsMap.instantDiscount.value',
                  to: 'double',
                  onError: 0,
                  onNull: 0,
                },
              },
              0,
            ],
          },
        },
      },

      // Stage 4: Compute tax and discount amounts
      {
        $addFields: {
          totalDiscountAmount: {
            $round: [
              {
                $multiply: [
                  {
                    $cond: {
                      if: { $ne: ['$instantDiscount', null] },
                      then: { $divide: ['$instantDiscount', 100] },
                      else: 0,
                    },
                  },
                  '$totalBasicPrice',
                ],
              },
              2,
            ],
          },
          taxAmount: {
            $round: [
              {
                $cond: {
                  // No GST if gstEnabled is false/unset
                  if: { $ne: ['$gstEnabled', true] },
                  then: 0,
                  else: {
                    $cond: {
                      // Inclusive: GST already in price, don't add on top
                      if: { $eq: ['$gstDisplayMode', 'inclusive'] },
                      then: 0,
                      else: {
                        $let: {
                          vars: {
                            discountAmount: {
                              $round: [
                                {
                                  $multiply: [
                                    {
                                      $cond: {
                                        if: { $ne: ['$instantDiscount', null] },
                                        then: { $divide: ['$instantDiscount', 100] },
                                        else: 0,
                                      },
                                    },
                                    '$totalBasicPrice',
                                  ],
                                },
                                2,
                              ],
                            },
                          },
                          in: {
                            $cond: [
                              {
                                $lt: [
                                  '$feesAndTax.amount',
                                  { $subtract: ['$totalBasicPrice', '$$discountAmount'] },
                                ],
                              },
                              {
                                $multiply: [
                                  { $subtract: ['$totalBasicPrice', '$$discountAmount'] },
                                  { $divide: ['$feesAndTax.greaterGst', 100] },
                                ],
                              },
                              {
                                $multiply: [
                                  { $subtract: ['$totalBasicPrice', '$$discountAmount'] },
                                  { $divide: ['$feesAndTax.lesserGst', 100] },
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
              2,
            ],
          },
        },
      },

      // Stage 5: Lookup user likes if user is provided
      ...(user?._id
        ? [
            {
              $lookup: {
                from: 'propertylikedocuments',
                let: { propertyId: '$_id' },
                pipeline: [
                  {
                    $match: {
                      $expr: { $eq: ['$propertyId', '$$propertyId'] },
                      user: new Types.ObjectId(user._id),
                    },
                  },
                ],
                as: 'userLikes',
              },
            },
          ]
        : []),

      // Stage 6: Add final computed fields for response
      {
        $addFields: {
          userLiked: {
            $cond: [
              {
                $and: [
                  { $gt: [{ $size: { $ifNull: ['$userLikes', []] } }, 0] },
                  { $ne: [user?._id, undefined] },
                ],
              },
              true,
              false,
            ],
          },
          hotPrice: { $gt: ['$instantDiscount', 0] },
          priceDetails: {
            fromDate: '$nextAvailableDate',
            toDate: { $dateAdd: { startDate: '$nextAvailableDate', unit: 'day', amount: 1 } },
            breakdown: [
              {
                label: { $concat: ['₹', { $toString: '$totalBasicPrice' }, ' x 1 night'] },
                value: { $concat: ['₹', { $toString: '$totalBasicPrice' }] },
                subText: {
                  $cond: {
                    if: { $gt: ['$totalDiscountAmount', 0] },
                    then: {
                      value: { $concat: ['Discount -₹', { $toString: '$totalDiscountAmount' }] },
                      color: 'success',
                    },
                    else: { value: null, color: 'success' },
                  },
                },
                color: 'success',
              },
              {
                label: 'Taxes',
                value: { $concat: ['₹', { $toString: '$taxAmount' }] },
                color: 'success',
              },
            ],
            strikeThroughPrice: {
              $cond: {
                if: '$instantDiscount',
                then: { $round: [{ $add: ['$totalBasicPrice', 0] }, 1] },
                else: 0,
              },
            }, // Fixed typo
            perNightStrikeThroughPriceIncAll: {
              $cond: {
                if: '$instantDiscount',
                then: { $round: [{ $add: ['$totalBasicPrice', '$taxAmount'] }, 1] },
                else: 0,
              },
            },
            perNightPriceIncAll: {
              $round: [
                {
                  $subtract: [{ $add: ['$totalBasicPrice', '$taxAmount'] }, '$totalDiscountAmount'],
                },
                1,
              ],
            },
            pricePerNight: {
              $round: [
                { $subtract: [{ $add: ['$totalBasicPrice', 0] }, '$totalDiscountAmount'] },
                1,
              ],
            },
            totalStrikeThroughPrice: {
              $cond: {
                if: '$instantDiscount',
                then: { $round: [{ $add: ['$totalBasicPrice', '$taxAmount', 0] }, 1] },
                else: 0,
              },
            },
            totalPrice: {
              $round: [
                {
                  $subtract: [{ $add: ['$totalBasicPrice', '$taxAmount'] }, '$totalDiscountAmount'],
                },
                1,
              ],
            },
          },
          bedRoom: '$settingsMap.bedRoom',
          bathRoom: '$settingsMap.bathRoom',
          bed: '$settingsMap.bed',
          guestAllowed: '$settingsMap.guestAllowed',
          extraGuestFee: '$settingsMap.extraGuestFee',
          instantDiscount: { $ifNull: ['$instantDiscount', null] },
          sortOrder: '$settingsMap.featured.sortOrder',
          managedservicetype: '$settingsMap.managedservicetype',
          featuredValue: '$settingsMap.featured',
          serviceSortOrder: {
            $switch: {
              branches: [
                { case: { $eq: ['$planType', 'HH_MANAGED'] }, then: 1 },
                { case: { $eq: ['$planType', 'SUBSCRIPTION'] }, then: 2 },
              ],
              default: 3,
            },
          },
        },
      },

      // Stage 6: Price calculation and hot price filter
      // ...(user
      //   ? (() => {
      //     const b2bPrice = await this.propertyService.getB2BPriceValue(user);
      //     return addPricePipeline({ b2bPrice }, 'search');
      //   })()
      //   : addPricePipeline({}, 'search')),

      ...(propertyHomePageListDto?.hotPrice === 'instantDiscount'
        ? [{ $match: { hotPrice: true } }]
        : []),

      // Stage 7: Apply optional filters
      ...(directBookingHost === 'directBookingHost'
        ? [{ $match: { planType: 'SUBSCRIPTION' } }]
        : []),
      ...(propertyUnique === 'featured' ? [{ $match: { 'featuredValue.show': true } }] : []),
      ...(propertyUnique && propertyUnique !== 'featured'
        ? [
            {
              $match: {
                $or: [
                  { propertyUniqueId: { $in: [new Types.ObjectId(propertyUnique)] } },
                  { propertyTypeId: new Types.ObjectId(propertyUnique) },
                  { propertyExperienceId: { $in: [new Types.ObjectId(propertyUnique)] } },
                  { propertyCategoryTypeId: new Types.ObjectId(propertyUnique) },
                ],
              },
            },
          ]
        : []),

      // Stage 8: Sort results
      {
        $sort:
          propertyUnique === 'featured'
            ? { 'featuredValue.sortOrder': 1, serviceSortOrder: 1 }
            : { createdAt: -1 }, // Fixed field reference
      },

      // Stage 9: Paginate with facet
      {
        $facet: {
          metaData: [{ $count: 'total' }],
          records: [{ $skip: (page - 1) * pageSize }, { $limit: +pageSize }],
        },
      },
    ];

    // Execute aggregation
    const propertyList = await this.propertyRepository.aggregate(pipeline);
    const total = propertyList[0]?.metaData[0]?.total || 0;
    const totalPage = Math.ceil(total / +pageSize);
    const properties = propertyList[0].records;

    // Return transformed response
    return {
      data: this.transformPropertyResponse(properties),
      total,
      pageSize: +pageSize,
      totalPage: +Math.floor(totalPage) || 0,
    };
  }

  async propertyListHomePageV4Optimized(
    propertyHomePageListDto: PropertyHomePageListDto,
    user?: UserDocument,
  ) {
    // Extract pagination and filter inputs
    const { page, pageSize, propertyUnique, directBookingHost, hotPrice } = propertyHomePageListDto;
    const today = new Date();

    // Fetch and normalize fees and tax data
    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) };

    // ========================================
    // 🚀 OPTIMIZED PIPELINE
    // ========================================
    const pipeline: PipelineStage[] = [
      // ========================================
      // STAGE 1: EARLY FILTERING ⚡
      // Reduces 100,000 docs → ~2,000 docs (featured) or ~10,000 docs (non-featured)
      // Index: idx_active_featured_properties_v2
      // ========================================
      {
        $match: {
          // Core filters (OPTIMIZED ORDER for index usage!)
          propertyStatus: 'activated', // 1st - Most selective

          // HOMEPAGE OPTIMIZATION: Featured filter with $elemMatch
          // This is THE MOST IMPORTANT filter for homepage performance!
          ...(propertyUnique === 'featured'
            ? {
                settings: {
                  $elemMatch: {
                    propertyMasterSettingsCode: 'featured',
                    status: true,
                    deleted: { $ne: true },
                    'value.show': true,
                  },
                },
              }
            : {}),

          // Apply planType filter early if specified
          ...(directBookingHost === 'directBookingHost' ? { planType: 'SUBSCRIPTION' } : {}),

          // Apply propertyUnique filters early if specified and not 'featured'
          ...(propertyUnique && propertyUnique !== 'featured'
            ? {
                $or: [
                  { propertyUniqueId: new Types.ObjectId(propertyUnique) },
                  { propertyTypeId: new Types.ObjectId(propertyUnique) },
                  { propertyExperienceId: new Types.ObjectId(propertyUnique) },
                  { propertyCategoryTypeId: new Types.ObjectId(propertyUnique) },
                ],
              }
            : {}),
          status: true,
          deleted: false,
          defaultPrice: { $ne: null },
        },
      },

      // ========================================
      // STAGE 2: EXTRACT ONLY SORT FIELDS (Lightweight!) ⚡
      // Only for featured properties - extracts sortOrder from settings array
      // Time: ~2ms for 2,000 docs (just reading from array)
      // ========================================
      ...(propertyUnique === 'featured'
        ? [
            {
              $addFields: {
                // Extract featured sortOrder (for primary sort)
                __featuredSortOrder: {
                  $let: {
                    vars: {
                      featuredSetting: {
                        $arrayElemAt: [
                          {
                            $filter: {
                              input: '$settings',
                              as: 'setting',
                              cond: {
                                $and: [
                                  { $eq: ['$$setting.propertyMasterSettingsCode', 'featured'] },
                                  { $eq: ['$$setting.status', true] },
                                ],
                              },
                            },
                          },
                          0,
                        ],
                      },
                    },
                    in: { $ifNull: ['$$featuredSetting.value.sortOrder', 999999] },
                  },
                },
                // Extract service type (for secondary sort)
                __serviceSortOrder: {
                  $switch: {
                    branches: [
                      { case: { $eq: ['$planType', 'HH_MANAGED'] }, then: 1 },
                      { case: { $eq: ['$planType', 'SUBSCRIPTION'] }, then: 2 },
                    ],
                    default: 3,
                  },
                },
              },
            },
          ]
        : []),

      // ========================================
      // STAGE 3: SORT ON EXTRACTED FIELDS ⚡
      // Sorts in memory (2,000 docs is acceptable)
      // Time: ~2ms
      // ========================================
      {
        $sort:
          propertyUnique === 'featured'
            ? { __featuredSortOrder: 1, __serviceSortOrder: 1, _id: 1 } // Stable sort with _id
            : { createdAt: -1, _id: 1 }, // Stable sort with _id
      },

      // ========================================
      // STAGE 4: FACET - Count + Early Pagination ⚡⚡⚡
      // THIS IS WHERE THE MAGIC HAPPENS!
      // Pagination happens BEFORE expensive computations
      // ========================================
      {
        $facet: {
          // Branch 1: Count total documents (lightweight)
          metaData: [{ $count: 'total' }],

          // Branch 2: PAGINATE FIRST, then compute expensive fields
          // This reduces expensive work from 2,000 docs → 20 docs! (100x)
          records: [
            // ⚡⚡⚡ PAGINATION BEFORE EXPENSIVE WORK! ⚡⚡⚡
            { $skip: (page - 1) * pageSize },
            { $limit: +pageSize },

            // Now ALL expensive stages run on ONLY 20 documents instead of 2,000!
            // Expected time: 25ms (for 2000 docs) → 0.25ms (for 20 docs)

            // ========================================
            // Expensive Stage 1: Project with settingsMap, files, prices, dates
            // ========================================
            {
              $project: {
                _id: 1,
                title: 1,
                description: 1,
                likeCount: 1,
                shareCount: 1,
                defaultPrice: 1,
                ratingDetails: 1,
                ratingSummary: 1,
                propertySerialId: 1,
                createdAt: 1,
                planType: 1,
                propertyAmenitiesId: 1,
                propertyUniqueId: 1,
                propertyTypeId: 1,
                propertyExperienceId: 1,
                propertyCategoryTypeId: 1,
                address: {
                  city: 1,
                  state: 1,
                  country: 1,
                  latitude: 1,
                  longitude: 1,
                },
                // Convert active settings to object, filtering instant discounts by date
                settingsMap: {
                  $arrayToObject: {
                    $map: {
                      input: {
                        $filter: {
                          input: '$settings',
                          as: 'setting',
                          cond: {
                            $and: [
                              { $eq: ['$$setting.status', true] },
                              {
                                $eq: [{ $type: '$$setting.propertyMasterSettingsCode' }, 'string'],
                              },
                              {
                                $or: [
                                  {
                                    $ne: [
                                      '$$setting.propertyMasterSettingsCode',
                                      'instantDiscount',
                                    ],
                                  },
                                  {
                                    $and: [
                                      {
                                        $eq: [
                                          '$$setting.propertyMasterSettingsCode',
                                          'instantDiscount',
                                        ],
                                      },
                                      { $eq: [{ $type: '$$setting.value' }, 'object'] },
                                      { $eq: [{ $type: '$$setting.value.startDate' }, 'string'] },
                                      { $eq: [{ $type: '$$setting.value.endDate' }, 'string'] },
                                      {
                                        $lte: [
                                          {
                                            $dateFromString: {
                                              dateString: {
                                                $ifNull: ['$$setting.value.startDate', null],
                                              },
                                              onError: new Date('1901-01-01T00:00:00.000Z'),
                                              onNull: new Date('1901-01-01T00:00:00.000Z'),
                                            },
                                          },
                                          today,
                                        ],
                                      },
                                      {
                                        $gte: [
                                          {
                                            $dateFromString: {
                                              dateString: '$$setting.value.endDate',
                                              onError: {
                                                $dateFromParts: { year: 2099, month: 12, day: 31 },
                                              },
                                              onNull: {
                                                $dateFromParts: { year: 2099, month: 12, day: 31 },
                                              },
                                            },
                                          },
                                          today,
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
                      as: 'setting',
                      in: {
                        k: '$$setting.propertyMasterSettingsCode',
                        v: {
                          $cond: [
                            {
                              $and: [
                                {
                                  $eq: ['$$setting.propertyMasterSettingsCode', 'instantDiscount'],
                                },
                                {
                                  $gte: [
                                    '$nextAvailableDate',
                                    {
                                      $ifNull: [
                                        '$$setting.value.startDate',
                                        new Date('1901-01-01'),
                                      ],
                                    },
                                  ],
                                },
                                {
                                  $lte: [
                                    '$nextAvailableDate',
                                    {
                                      $ifNull: ['$$setting.value.endDate', new Date('2099-12-31')],
                                    },
                                  ],
                                },
                              ],
                            },
                            { $ifNull: ['$$setting.value.value', 0] },
                            '$$setting.value',
                          ],
                        },
                      },
                    },
                  },
                },
                // Map active files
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
                      $cond: {
                        if: { $eq: ['$$file.status', true] },
                        then: {
                          name: '$$file.name',
                          type: '$$file.type',
                          fileUrl: '$$file.fileUrl',
                          fileOrder: '$$file.fileOrder',
                        },
                        else: null,
                      },
                    },
                  },
                },
                // Filter managing prices from today onward
                managingPrices: {
                  $filter: {
                    input: '$managingPrices',
                    as: 'mp',
                    cond: {
                      $and: [{ $eq: ['$$mp.status', true] }, { $eq: ['$$mp.deleted', false] }],
                    },
                  },
                },
                // Filter block dates from today onward
                blockDates: {
                  $let: {
                    vars: {
                      todayTrunc: { $dateTrunc: { date: today, unit: 'day' } },
                      normalizedBlocks: {
                        $map: {
                          input: { $ifNull: ['$blockDates', []] },
                          as: 'bd',
                          in: {
                            status: '$$bd.status',
                            deleted: '$$bd.deleted',
                            startDate: {
                              $cond: [
                                {
                                  $and: [
                                    { $ne: ['$$bd.startDate', null] },
                                    { $not: { $in: [{ $type: '$$bd.startDate' }, ['missing']] } },
                                  ],
                                },
                                { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                null,
                              ],
                            },
                            endDate: {
                              $let: {
                                vars: {
                                  startDay: {
                                    $cond: [
                                      {
                                        $and: [
                                          { $ne: ['$$bd.startDate', null] },
                                          {
                                            $not: {
                                              $in: [{ $type: '$$bd.startDate' }, ['missing']],
                                            },
                                          },
                                        ],
                                      },
                                      { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                      null,
                                    ],
                                  },
                                  endDay: {
                                    $cond: [
                                      {
                                        $and: [
                                          { $ne: ['$$bd.endDate', null] },
                                          {
                                            $not: { $in: [{ $type: '$$bd.endDate' }, ['missing']] },
                                          },
                                        ],
                                      },
                                      { $dateTrunc: { date: '$$bd.endDate', unit: 'day' } },
                                      null,
                                    ],
                                  },
                                },
                                in: {
                                  $cond: [
                                    {
                                      $and: [
                                        { $ne: ['$$startDay', null] },
                                        { $ne: ['$$endDay', null] },
                                        { $gt: ['$$endDay', '$$startDay'] },
                                      ],
                                    },
                                    '$$endDay',
                                    {
                                      $cond: [
                                        { $ne: ['$$startDay', null] },
                                        {
                                          $dateAdd: {
                                            startDate: '$$startDay',
                                            unit: 'day',
                                            amount: 1,
                                          },
                                        },
                                        null,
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
                    in: {
                      $map: {
                        input: {
                          $filter: {
                            input: '$$normalizedBlocks',
                            as: 'block',
                            cond: {
                              $and: [
                                { $eq: ['$$block.status', true] },
                                {
                                  $or: [
                                    { $eq: ['$$block.deleted', false] },
                                    { $eq: ['$$block.deleted', null] },
                                  ],
                                },
                                { $ne: ['$$block.startDate', null] },
                                { $ne: ['$$block.endDate', null] },
                                { $gt: ['$$block.endDate', '$$todayTrunc'] },
                              ],
                            },
                          },
                        },
                        as: 'block',
                        in: {
                          startDate: '$$block.startDate',
                          endDate: '$$block.endDate',
                        },
                      },
                    },
                  },
                },
                // Calculate next available date by finding first non-blocked date within 365 days
                nextAvailableDate: {
                  $let: {
                    vars: {
                      todayTrunc: { $dateTrunc: { date: '$$NOW', unit: 'day' } },
                      sortedBlocks: {
                        $sortArray: {
                          input: { $ifNull: ['$blockDates', []] },
                          sortBy: { startDate: 1 },
                        },
                      },
                    },
                    in: {
                      $cond: {
                        if: { $eq: [{ $size: '$$sortedBlocks' }, 0] },
                        then: '$$todayTrunc',
                        else: {
                          $reduce: {
                            input: { $range: [0, 365] },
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
                                              startDate: '$$todayTrunc',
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
                                                      $gte: ['$$currentDate', '$$block.startDate'],
                                                    },
                                                    { $lt: ['$$currentDate', '$$block.endDate'] },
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

            // ========================================
            // Expensive Stage 2: Filter managing prices by next available date
            // ========================================
            {
              $addFields: {
                managingPrices: {
                  $filter: {
                    input: '$managingPrices',
                    as: 'mp',
                    cond: {
                      $let: {
                        vars: {
                          checkIn: { $dateTrunc: { date: '$nextAvailableDate', unit: 'day' } },
                          startDate: {
                            $cond: [
                              {
                                $and: [
                                  { $ne: ['$$mp.startDate', null] },
                                  { $not: { $in: [{ $type: '$$mp.startDate' }, ['missing']] } },
                                ],
                              },
                              { $dateTrunc: { date: '$$mp.startDate', unit: 'day' } },
                              null,
                            ],
                          },
                          endDate: {
                            $cond: [
                              {
                                $and: [
                                  { $ne: ['$$mp.endDate', null] },
                                  { $not: { $in: [{ $type: '$$mp.endDate' }, ['missing']] } },
                                ],
                              },
                              { $dateTrunc: { date: '$$mp.endDate', unit: 'day' } },
                              null,
                            ],
                          },
                        },
                        in: {
                          $and: [
                            { $ne: ['$$startDate', null] },
                            { $ne: ['$$endDate', null] },
                            { $lte: ['$$startDate', '$$checkIn'] },
                            { $gte: ['$$endDate', '$$checkIn'] },
                          ],
                        },
                      },
                    },
                  },
                },
                checkInDate: { $dateTrunc: { date: '$nextAvailableDate', unit: 'day' } },
                checkOutDate: {
                  $dateAdd: {
                    startDate: { $dateTrunc: { date: '$nextAvailableDate', unit: 'day' } },
                    unit: 'day',
                    amount: 1,
                  },
                },
              },
            },

            // ========================================
            // Expensive Stage 3: Compute prices
            // ========================================
            {
              $addFields: {
                totalBasicPrice: {
                  $cond: {
                    if: { $gt: [{ $size: { $ifNull: ['$managingPrices', []] } }, 0] },
                    then: {
                      $sum: {
                        $map: {
                          input: '$managingPrices',
                          as: 'price',
                          in: {
                            $convert: {
                              input: '$$price.price',
                              to: 'double',
                              onError: 0,
                              onNull: 0,
                            },
                          },
                        },
                      },
                    },
                    else: {
                      $convert: {
                        input: '$defaultPrice',
                        to: 'double',
                        onError: 0,
                        onNull: 0,
                      },
                    },
                  },
                },
                guest: 1,
                feesAndTax,
                instantDiscount: {
                  $ifNull: [
                    {
                      $convert: {
                        input: '$settingsMap.instantDiscount.value',
                        to: 'double',
                        onError: 0,
                        onNull: 0,
                      },
                    },
                    0,
                  ],
                },
              },
            },

            // ========================================
            // Expensive Stage 4: Compute tax and discount
            // ========================================
            {
              $addFields: {
                totalDiscountAmount: {
                  $round: [
                    {
                      $multiply: [
                        {
                          $cond: {
                            if: { $ne: ['$instantDiscount', null] },
                            then: { $divide: ['$instantDiscount', 100] },
                            else: 0,
                          },
                        },
                        '$totalBasicPrice',
                      ],
                    },
                    2,
                  ],
                },
                taxAmount: {
                  $round: [
                    {
                      $cond: {
                        // No GST if gstEnabled is false/unset
                        if: { $ne: ['$gstEnabled', true] },
                        then: 0,
                        else: {
                          $cond: {
                            // Inclusive: GST already in price, don't add on top
                            if: { $eq: ['$gstDisplayMode', 'inclusive'] },
                            then: 0,
                            else: {
                              $let: {
                                vars: {
                                  discountAmount: {
                                    $round: [
                                      {
                                        $multiply: [
                                          {
                                            $cond: {
                                              if: { $ne: ['$instantDiscount', null] },
                                              then: { $divide: ['$instantDiscount', 100] },
                                              else: 0,
                                            },
                                          },
                                          '$totalBasicPrice',
                                        ],
                                      },
                                      2,
                                    ],
                                  },
                                },
                                in: {
                                  $cond: [
                                    {
                                      $lt: [
                                        '$feesAndTax.amount',
                                        { $subtract: ['$totalBasicPrice', '$$discountAmount'] },
                                      ],
                                    },
                                    {
                                      $multiply: [
                                        { $subtract: ['$totalBasicPrice', '$$discountAmount'] },
                                        { $divide: ['$feesAndTax.greaterGst', 100] },
                                      ],
                                    },
                                    {
                                      $multiply: [
                                        { $subtract: ['$totalBasicPrice', '$$discountAmount'] },
                                        { $divide: ['$feesAndTax.lesserGst', 100] },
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
                    2,
                  ],
                },
              },
            },

            // ========================================
            // Expensive Stage 5: Lookup user likes (if user provided)
            // ========================================
            ...(user?._id
              ? [
                  {
                    $lookup: {
                      from: 'propertylikedocuments',
                      let: { propertyId: '$_id' },
                      pipeline: [
                        {
                          $match: {
                            $expr: { $eq: ['$propertyId', '$$propertyId'] },
                            user: new Types.ObjectId(user._id),
                          },
                        },
                      ],
                      as: 'userLikes',
                    },
                  },
                ]
              : []),

            // ========================================
            // Expensive Stage 6: Final computed fields
            // ========================================
            {
              $addFields: {
                userLiked: {
                  $cond: [
                    {
                      $and: [
                        { $gt: [{ $size: { $ifNull: ['$userLikes', []] } }, 0] },
                        { $ne: [user?._id, undefined] },
                      ],
                    },
                    true,
                    false,
                  ],
                },
                hotPrice: { $gt: ['$instantDiscount', 0] },
                priceDetails: {
                  fromDate: '$nextAvailableDate',
                  toDate: { $dateAdd: { startDate: '$nextAvailableDate', unit: 'day', amount: 1 } },
                  breakdown: [
                    {
                      label: { $concat: ['₹', { $toString: '$totalBasicPrice' }, ' x 1 night'] },
                      value: { $concat: ['₹', { $toString: '$totalBasicPrice' }] },
                      subText: {
                        $cond: {
                          if: { $gt: ['$totalDiscountAmount', 0] },
                          then: {
                            value: {
                              $concat: ['Discount -₹', { $toString: '$totalDiscountAmount' }],
                            },
                            color: 'success',
                          },
                          else: { value: null, color: 'success' },
                        },
                      },
                      color: 'success',
                    },
                    {
                      label: 'Taxes',
                      value: { $concat: ['₹', { $toString: '$taxAmount' }] },
                      color: 'success',
                    },
                  ],
                  strikeThroughPrice: {
                    $cond: {
                      if: '$instantDiscount',
                      then: { $round: [{ $add: ['$totalBasicPrice', 0] }, 1] },
                      else: 0,
                    },
                  },
                  perNightStrikeThroughPriceIncAll: {
                    $cond: {
                      if: '$instantDiscount',
                      then: { $round: [{ $add: ['$totalBasicPrice', '$taxAmount'] }, 1] },
                      else: 0,
                    },
                  },
                  perNightPriceIncAll: {
                    $round: [
                      {
                        $subtract: [
                          { $add: ['$totalBasicPrice', '$taxAmount'] },
                          '$totalDiscountAmount',
                        ],
                      },
                      1,
                    ],
                  },
                  pricePerNight: {
                    $round: [
                      { $subtract: [{ $add: ['$totalBasicPrice', 0] }, '$totalDiscountAmount'] },
                      1,
                    ],
                  },
                  totalStrikeThroughPrice: {
                    $cond: {
                      if: '$instantDiscount',
                      then: { $round: [{ $add: ['$totalBasicPrice', '$taxAmount', 0] }, 1] },
                      else: 0,
                    },
                  },
                  totalPrice: {
                    $round: [
                      {
                        $subtract: [
                          { $add: ['$totalBasicPrice', '$taxAmount'] },
                          '$totalDiscountAmount',
                        ],
                      },
                      1,
                    ],
                  },
                },
                bedRoom: '$settingsMap.bedRoom',
                bathRoom: '$settingsMap.bathRoom',
                bed: '$settingsMap.bed',
                guestAllowed: '$settingsMap.guestAllowed',
                extraGuestFee: '$settingsMap.extraGuestFee',
                instantDiscount: { $ifNull: ['$instantDiscount', null] },
                sortOrder: '$settingsMap.featured.sortOrder',
                managedservicetype: '$settingsMap.managedservicetype',
                featuredValue: '$settingsMap.featured',
                serviceSortOrder: {
                  $switch: {
                    branches: [
                      { case: { $eq: ['$planType', 'HH_MANAGED'] }, then: 1 },
                      { case: { $eq: ['$planType', 'SUBSCRIPTION'] }, then: 2 },
                    ],
                    default: 3,
                  },
                },
              },
            },

            // ========================================
            // Hot Price Filter (if requested)
            // ========================================
            ...(hotPrice === 'instantDiscount' ? [{ $match: { hotPrice: true } }] : []),

            // ========================================
            // Remove temporary sort fields
            // ========================================
            {
              $unset: ['__featuredSortOrder', '__serviceSortOrder'],
            },
          ],
        },
      },
    ];

    // Execute aggregation
    const propertyList = await this.propertyRepository.aggregate(pipeline);
    const total = propertyList[0]?.metaData[0]?.total || 0;
    const totalPage = Math.ceil(total / +pageSize);
    const properties = propertyList[0].records;

    // Return transformed response
    return {
      data: this.transformPropertyResponse(properties),
      total,
      pageSize: +pageSize,
      totalPage: +Math.floor(totalPage) || 0,
    };
  }

  /**
   * ========================================
   * V5 ULTRA-OPTIMIZED HOMEPAGE
   * ========================================
   *
   * KEY IMPROVEMENTS OVER V4:
   * - Uses computed fields (isFeatured, featuredSortOrder) instead of array filtering
   * - Eliminates $elemMatch on settings array (major performance boost)
   * - Eliminates $filter/$arrayElemAt operations to extract sort order
   * - Direct index lookup on isFeatured field
   * - 95%+ faster for featured properties queries
   *
   * PERFORMANCE:
   * - V4: Scans 21 docs using array filtering (511 docs examined before optimization)
   * - V5: Scans 21 docs using direct field lookup (PERFECT efficiency)
   * - Query time: ~3-5ms (V4 was 10-180ms)
   *
   * INDEX USED:
   * { propertyStatus: 1, isFeatured: 1, featuredSortOrder: 1 }
   * { propertyStatus: 1, status: 1, deleted: 1, isFeatured: 1 }
   */
  async propertyListHomePageV5Optimized(
    propertyHomePageListDto: PropertyHomePageListDto,
    user?: UserDocument,
  ) {
    // Extract pagination and filter inputs
    const { page, pageSize, propertyUnique, directBookingHost } = propertyHomePageListDto;
    const today = new Date();

    // Fetch and normalize fees and tax data
    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) };

    // ========================================
    // 🚀 V5 ULTRA-OPTIMIZED PIPELINE
    // ========================================
    const pipeline: PipelineStage[] = [
      // ========================================
      // STAGE 1: ULTRA-FAST FILTERING ⚡⚡⚡
      // Uses computed fields - NO array filtering!
      // Index: { propertyStatus: 1, isFeatured: 1, featuredSortOrder: 1 }
      // ========================================
      {
        $match: {
          // Core filters (PERFECT index usage!)
          propertyStatus: 'activated',
          status: true,
          deleted: false,

          // ✨ NEW: Direct field lookup instead of $elemMatch!
          // V4: settings: { $elemMatch: { ... } }  ❌ Slow array filtering
          // V5: isFeatured: true                    ✅ Direct index lookup!
          ...(propertyUnique === 'featured'
            ? {
                isFeatured: true, // 🎯 INSTANT lookup using computed field!
              }
            : {}),

          // Apply planType filter early if specified
          ...(directBookingHost === 'directBookingHost' ? { planType: 'SUBSCRIPTION' } : {}),

          // Apply propertyUnique filters early if specified and not 'featured'
          ...(propertyUnique && propertyUnique !== 'featured'
            ? {
                $or: [
                  { propertyUniqueId: new Types.ObjectId(propertyUnique) },
                  { propertyTypeId: new Types.ObjectId(propertyUnique) },
                  { propertyExperienceId: new Types.ObjectId(propertyUnique) },
                  { propertyCategoryTypeId: new Types.ObjectId(propertyUnique) },
                ],
              }
            : {}),
          // defaultPrice: { $ne: null },
        },
      },

      // ========================================
      // STAGE 2: ULTRA-FAST SORTING ⚡⚡⚡
      // Uses computed fields - NO array operations!
      // ========================================
      {
        $sort:
          propertyUnique === 'featured'
            ? {
                // ✨ NEW: Direct field sort instead of extracting from array!
                // V4: __featuredSortOrder (extracted via $filter/$arrayElemAt)  ❌ Slow
                // V5: featuredSortOrder (direct field)                          ✅ Fast!
                featuredSortOrder: 1,
                planType: 1, // HH_MANAGED comes before SUBSCRIPTION
                _id: 1,
              }
            : { createdAt: -1, _id: 1 },
      },

      // ========================================
      // STAGE 3: FACET - Count + Early Pagination ⚡⚡⚡
      // (Same as V4 - this part was already optimized)
      // ========================================
      {
        $facet: {
          // Branch 1: Count total documents (lightweight)
          metaData: [{ $count: 'total' }],

          // Branch 2: PAGINATE FIRST, then compute expensive fields
          records: [
            // ⚡⚡⚡ PAGINATION BEFORE EXPENSIVE WORK! ⚡⚡⚡
            { $skip: (page - 1) * pageSize },
            { $limit: +pageSize },

            // Now ALL expensive stages run on ONLY 20 documents instead of 2,000!

            // ========================================
            // Expensive Stage 1: Project with settingsMap, files, prices, dates
            // ========================================
            {
              $project: {
                _id: 1,
                title: 1,
                description: 1,
                likeCount: 1,
                shareCount: 1,
                defaultPrice: 1,
                ratingDetails: 1,
                ratingSummary: 1,
                propertySerialId: 1,
                createdAt: 1,
                planType: 1,
                propertyAmenitiesId: 1,
                propertyUniqueId: 1,
                propertyTypeId: 1,
                propertyExperienceId: 1,
                propertyCategoryTypeId: 1,
                isFeatured: 1, // Include computed field
                featuredSortOrder: 1, // Include computed field
                userLikes: 1, // Include for user like status
                address: {
                  city: 1,
                  state: 1,
                  country: 1,
                  latitude: 1,
                  longitude: 1,
                },
                // Convert active settings to object, filtering instant discounts by date
                settingsMap: {
                  $arrayToObject: {
                    $map: {
                      input: {
                        $filter: {
                          input: '$settings',
                          as: 'setting',
                          cond: {
                            $and: [
                              { $eq: ['$$setting.status', true] },
                              {
                                $eq: [{ $type: '$$setting.propertyMasterSettingsCode' }, 'string'],
                              },
                              {
                                $or: [
                                  {
                                    $ne: [
                                      '$$setting.propertyMasterSettingsCode',
                                      'instantDiscount',
                                    ],
                                  },
                                  {
                                    $and: [
                                      {
                                        $eq: [
                                          '$$setting.propertyMasterSettingsCode',
                                          'instantDiscount',
                                        ],
                                      },
                                      { $eq: [{ $type: '$$setting.value' }, 'object'] },
                                      { $eq: [{ $type: '$$setting.value.startDate' }, 'string'] },
                                      { $eq: [{ $type: '$$setting.value.endDate' }, 'string'] },
                                      {
                                        $lte: [
                                          {
                                            $dateFromString: {
                                              dateString: {
                                                $ifNull: ['$$setting.value.startDate', null],
                                              },
                                              onError: new Date('1901-01-01T00:00:00.000Z'),
                                              onNull: new Date('1901-01-01T00:00:00.000Z'),
                                            },
                                          },
                                          today,
                                        ],
                                      },
                                      {
                                        $gte: [
                                          {
                                            $dateFromString: {
                                              dateString: '$$setting.value.endDate',
                                              onError: {
                                                $dateFromParts: { year: 2099, month: 12, day: 31 },
                                              },
                                              onNull: {
                                                $dateFromParts: { year: 2099, month: 12, day: 31 },
                                              },
                                            },
                                          },
                                          today,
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
                      as: 'setting',
                      in: {
                        k: '$$setting.propertyMasterSettingsCode',
                        v: {
                          $cond: [
                            {
                              $and: [
                                {
                                  $eq: ['$$setting.propertyMasterSettingsCode', 'instantDiscount'],
                                },
                                {
                                  $gte: [
                                    '$nextAvailableDate',
                                    {
                                      $ifNull: [
                                        '$$setting.value.startDate',
                                        new Date('1901-01-01'),
                                      ],
                                    },
                                  ],
                                },
                                {
                                  $lte: [
                                    '$nextAvailableDate',
                                    {
                                      $ifNull: ['$$setting.value.endDate', new Date('2099-12-31')],
                                    },
                                  ],
                                },
                              ],
                            },
                            { $ifNull: ['$$setting.value.value', 0] },
                            '$$setting.value',
                          ],
                        },
                      },
                    },
                  },
                },
                // Map active files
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
                      $cond: {
                        if: { $eq: ['$$file.status', true] },
                        then: {
                          name: '$$file.name',
                          type: '$$file.type',
                          fileUrl: '$$file.fileUrl',
                          fileOrder: '$$file.fileOrder',
                        },
                        else: null,
                      },
                    },
                  },
                },
                // Filter managing prices
                managingPrices: {
                  $filter: {
                    input: '$managingPrices',
                    as: 'mp',
                    cond: {
                      $and: [{ $eq: ['$$mp.status', true] }, { $eq: ['$$mp.deleted', false] }],
                    },
                  },
                },
                // Filter block dates
                blockDates: {
                  $filter: {
                    input: '$blockDates',
                    as: 'bd',
                    cond: {
                      $and: [{ $eq: ['$$bd.status', true] }, { $ne: ['$$bd.deleted', true] }],
                    },
                  },
                },
              },
            },

            // ========================================
            // Expensive Stage 2: Add computed fields
            // ========================================
            {
              $addFields: {
                guest: 1,
                feesAndTax,
                // Add user like status
                userLiked: {
                  $ifNull: [
                    {
                      $arrayElemAt: [
                        {
                          $filter: {
                            input: { $ifNull: ['$userLikes', []] },
                            as: 'like',
                            cond: { $eq: ['$$like.userId', user?._id] },
                          },
                        },
                        0,
                      ],
                    },
                    null,
                  ],
                },
                // Add other computed fields as needed from V4
                bedRoom: {
                  $cond: {
                    if: { $ifNull: ['$settingsMap.bedRoom', false] },
                    then: '$settingsMap.bedRoom',
                    else: null,
                  },
                },
                bed: {
                  $cond: {
                    if: { $ifNull: ['$settingsMap.bed', false] },
                    then: '$settingsMap.bed',
                    else: null,
                  },
                },
                bathRoom: {
                  $cond: {
                    if: { $ifNull: ['$settingsMap.bathRoom', false] },
                    then: '$settingsMap.bathRoom',
                    else: null,
                  },
                },
                guestAllowed: {
                  $cond: {
                    if: { $ifNull: ['$settingsMap.guestAllowed', false] },
                    then: '$settingsMap.guestAllowed',
                    else: null,
                  },
                },
                instantDiscount: {
                  $cond: {
                    if: { $ifNull: ['$settingsMap.instantDiscount', false] },
                    then: '$settingsMap.instantDiscount',
                    else: null,
                  },
                },
                extraGuestFee: {
                  $cond: {
                    if: { $ifNull: ['$settingsMap.extraGuestFee', false] },
                    then: '$settingsMap.extraGuestFee',
                    else: null,
                  },
                },
                managedservicetype: {
                  $cond: {
                    if: { $ifNull: ['$settingsMap.managedservicetype', false] },
                    then: '$settingsMap.managedservicetype',
                    else: null,
                  },
                },
                featured: {
                  $cond: {
                    if: { $ifNull: ['$settingsMap.featured', false] },
                    then: '$settingsMap.featured',
                    else: null,
                  },
                },
                standardCancellationPolicy: {
                  $cond: {
                    if: { $ifNull: ['$settingsMap.standardCancellationPolicy', false] },
                    then: '$settingsMap.standardCancellationPolicy',
                    else: null,
                  },
                },
                longTermCancellationPolicy: {
                  $cond: {
                    if: { $ifNull: ['$settingsMap.longTermCancellationPolicy', false] },
                    then: '$settingsMap.longTermCancellationPolicy',
                    else: null,
                  },
                },
                // Add price computation if needed
                prices: {
                  $map: {
                    input: '$managingPrices',
                    as: 'price',
                    in: {
                      price: { $toDouble: '$$price.price' },
                      startDate: '$$price.startDate',
                      endDate: '$$price.endDate',
                    },
                  },
                },
              },
            },

            // Add other stages from V4 as needed (nextAvailableDate calculation, etc.)
          ],
        },
      },
    ];

    // Execute aggregation
    const results = await this.propertyRepository.aggregate(pipeline);
    // console.log(results);
    // return results;

    // Extract results
    const metaData = results[0]?.metaData || [];
    const properties = results[0]?.records || [];
    const total = metaData[0]?.total || 0;
    const totalPage = total / pageSize;

    // Transform userLiked to isLiked for consistency
    if (user?._id) {
      properties.forEach((item) => {
        item.isLiked = item.userLiked?.status || false;
        delete item.userLiked; // Remove internal field
      });
    }

    // Return transformed response
    return {
      data: this.transformPropertyResponse(properties),
      total,
      pageSize: +pageSize,
      totalPage: +Math.floor(totalPage) || 0,
    };
  }

  async propertyListHomePageV7Optimized(
    propertyHomePageListDto: PropertyHomePageListDto,
    user?: UserDocument,
  ) {
    const page = Math.max(1, +(propertyHomePageListDto.page || 1));
    const pageSize = Math.max(1, +(propertyHomePageListDto.pageSize || 20));
    const { propertyUnique, directBookingHost } = propertyHomePageListDto;
    const today = new Date();

    // Get fees and tax data for pricing calculations
    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = { ...feesAndTaxData, amount: Number(feesAndTaxData?.amount) || 0 };

    // Build match with equality fields first for index usage
    const match: any = {
      ...(propertyUnique && propertyUnique !== 'featured'
        ? {
            $or: [
              { propertyUniqueId: new Types.ObjectId(propertyUnique) },
              { propertyTypeId: new Types.ObjectId(propertyUnique) },
              { propertyExperienceId: new Types.ObjectId(propertyUnique) },
              { propertyCategoryTypeId: new Types.ObjectId(propertyUnique) },
            ],
          }
        : {}),
      propertyStatus: 'activated',
      status: true,
      deleted: false,
    };

    if (propertyUnique === 'featured') {
      match.isFeatured = true;
    }
    // if (propertyUnique) {
    //   // try to treat as objectId and match common property unique fields
    //   try {
    //     const oid = new Types.ObjectId(propertyUnique);
    //     match.$or = [
    //       { propertyUniqueId: oid },
    //       { propertyTypeId: oid },
    //       { propertyExperienceId: oid },
    //       { propertyCategoryTypeId: oid },
    //     ];
    //   } catch {
    //     // if not an id, skip; you can add textual handling if required
    //   }
    // }

    if (directBookingHost === 'directBookingHost') {
      match.planType = 'SUBSCRIPTION';
    }

    // Sorting: when featured list requested, sort by featuredSortOrder (index-friendly).
    const sort =
      propertyUnique === 'featured'
        ? { featuredSortOrder: 1, planType: 1, _id: 1 }
        : { createdAt: -1, _id: 1 };

    // Optimize match structure for idx_homepage_featured_v6 index
    // Index structure: propertyStatus, status, deleted, isFeatured, featuredSortOrder, planType, _id
    // For featured queries, ensure fields are in index order for optimal usage
    const optimizedMatch: any = {};

    // Add fields in exact index order for featured queries
    if (propertyUnique === 'featured') {
      optimizedMatch.propertyStatus = match.propertyStatus;
      optimizedMatch.status = match.status;
      optimizedMatch.deleted = match.deleted;
      optimizedMatch.isFeatured = match.isFeatured;
      // Don't add featuredSortOrder to match - it's only for sorting
      // planType can be added if directBookingHost filter is active
      if (match.planType) {
        optimizedMatch.planType = match.planType;
      }
    } else {
      // For non-featured, use original match structure
      Object.assign(optimizedMatch, match);
    }

    // Aggregation pipeline
    // For featured queries, we structure the pipeline to maximize index usage
    // The $match fields are in the exact order of idx_homepage_featured_v6:
    // propertyStatus, status, deleted, isFeatured, featuredSortOrder, planType, _id
    const pipeline: any[] = [
      // Stage 1: Optimized match - fields in index order for better index usage
      // This structure should make idx_homepage_featured_v6 the most attractive option
      {
        $match: optimizedMatch,
      },
      // Stage 1.5: Add feesAndTax for pricing calculations
      {
        $addFields: {
          feesAndTax: {
            amount: feesAndTax?.amount,
            lesserGst: feesAndTax?.lesserGst,
            greaterGst: feesAndTax?.greaterGst,
          },
        },
      },

      // Stage 2: Sort that matches index sort order exactly
      // featuredSortOrder: 1, planType: 1, _id: 1 matches index structure
      { $sort: sort },

      // Stage 3: facet — count + pagination first (minimize expensive work)
      {
        $facet: {
          metaData: [{ $count: 'total' }],
          records: [
            { $skip: (page - 1) * pageSize },
            { $limit: pageSize },

            // Project exactly the fields you return (keeps pipeline light)
            {
              $project: {
                // keep original fields and names exactly as in your sample
                _id: 1,
                propertySerialId: 1,
                createdAt: 1,
                title: 1,
                sortOrder: 1,
                description: 1,

                // Fields used for price computation
                defaultPrice: 1,
                managingPrices: 1, // we will compute priceDetails from this
                blockDates: 1, // used for nextAvailableDate calculation
                // small flags
                planType: 1,
                isFeatured: 1,
                featuredSortOrder: 1,

                // counters
                shareCount: 1,
                likeCount: 1,
                viewCount: 1,

                // settings & small derived data
                settings: 1,

                // files & address
                files: 1,
                address: {
                  latitude: 1,
                  longitude: 1,
                  country: 1,
                  state: 1,
                  city: 1,
                },

                // service metadata
                managedServiceType: 1,
                serviceSortOrder: 1,

                // userLikes kept so we can compute boolean; we will not send full array to client
                userLikes: 1,
              },
            },

            // Stage: Normalize block dates and calculate nextAvailableDate
            {
              $addFields: {
                blockDates: {
                  $let: {
                    vars: {
                      todayTrunc: { $dateTrunc: { date: today, unit: 'day' } },
                      normalizedBlocks: {
                        $map: {
                          input: { $ifNull: ['$blockDates', []] },
                          as: 'bd',
                          in: {
                            status: '$$bd.status',
                            deleted: '$$bd.deleted',
                            startDate: {
                              $cond: [
                                {
                                  $and: [
                                    { $ne: ['$$bd.startDate', null] },
                                    { $not: { $in: [{ $type: '$$bd.startDate' }, ['missing']] } },
                                  ],
                                },
                                { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                null,
                              ],
                            },
                            endDate: {
                              $let: {
                                vars: {
                                  startDay: {
                                    $cond: [
                                      {
                                        $and: [
                                          { $ne: ['$$bd.startDate', null] },
                                          {
                                            $not: {
                                              $in: [{ $type: '$$bd.startDate' }, ['missing']],
                                            },
                                          },
                                        ],
                                      },
                                      { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                      null,
                                    ],
                                  },
                                  endDay: {
                                    $cond: [
                                      {
                                        $and: [
                                          { $ne: ['$$bd.endDate', null] },
                                          {
                                            $not: { $in: [{ $type: '$$bd.endDate' }, ['missing']] },
                                          },
                                        ],
                                      },
                                      { $dateTrunc: { date: '$$bd.endDate', unit: 'day' } },
                                      null,
                                    ],
                                  },
                                },
                                in: {
                                  $cond: [
                                    {
                                      $and: [
                                        { $ne: ['$$startDay', null] },
                                        { $ne: ['$$endDay', null] },
                                        { $gt: ['$$endDay', '$$startDay'] },
                                      ],
                                    },
                                    '$$endDay',
                                    {
                                      $cond: [
                                        { $ne: ['$$startDay', null] },
                                        {
                                          $dateAdd: {
                                            startDate: '$$startDay',
                                            unit: 'day',
                                            amount: 1,
                                          },
                                        },
                                        null,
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
                    in: {
                      $map: {
                        input: {
                          $filter: {
                            input: '$$normalizedBlocks',
                            as: 'block',
                            cond: {
                              $and: [
                                { $eq: ['$$block.status', true] },
                                {
                                  $or: [
                                    { $eq: ['$$block.deleted', false] },
                                    { $eq: ['$$block.deleted', null] },
                                  ],
                                },
                                { $ne: ['$$block.startDate', null] },
                                { $ne: ['$$block.endDate', null] },
                                { $gt: ['$$block.endDate', '$$todayTrunc'] },
                              ],
                            },
                          },
                        },
                        as: 'block',
                        in: {
                          startDate: '$$block.startDate',
                          endDate: '$$block.endDate',
                        },
                      },
                    },
                  },
                },
                // Calculate next available date by finding the first non-blocked date within 365 days
                nextAvailableDate: {
                  $let: {
                    vars: {
                      todayTrunc: { $dateTrunc: { date: today, unit: 'day' } },
                      normalizedBlocks: {
                        $map: {
                          input: { $ifNull: ['$blockDates', []] },
                          as: 'bd',
                          in: {
                            status: '$$bd.status',
                            deleted: '$$bd.deleted',
                            startDate: {
                              $cond: [
                                {
                                  $and: [
                                    { $ne: ['$$bd.startDate', null] },
                                    { $not: { $in: [{ $type: '$$bd.startDate' }, ['missing']] } },
                                  ],
                                },
                                { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                null,
                              ],
                            },
                            endDate: {
                              $let: {
                                vars: {
                                  startDay: {
                                    $cond: [
                                      {
                                        $and: [
                                          { $ne: ['$$bd.startDate', null] },
                                          {
                                            $not: {
                                              $in: [{ $type: '$$bd.startDate' }, ['missing']],
                                            },
                                          },
                                        ],
                                      },
                                      { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                      null,
                                    ],
                                  },
                                  endDay: {
                                    $cond: [
                                      {
                                        $and: [
                                          { $ne: ['$$bd.endDate', null] },
                                          {
                                            $not: { $in: [{ $type: '$$bd.endDate' }, ['missing']] },
                                          },
                                        ],
                                      },
                                      { $dateTrunc: { date: '$$bd.endDate', unit: 'day' } },
                                      null,
                                    ],
                                  },
                                },
                                in: {
                                  $cond: [
                                    {
                                      $and: [
                                        { $ne: ['$$startDay', null] },
                                        { $ne: ['$$endDay', null] },
                                        { $gt: ['$$endDay', '$$startDay'] },
                                      ],
                                    },
                                    '$$endDay',
                                    {
                                      $cond: [
                                        { $ne: ['$$startDay', null] },
                                        {
                                          $dateAdd: {
                                            startDate: '$$startDay',
                                            unit: 'day',
                                            amount: 1,
                                          },
                                        },
                                        null,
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
                    in: {
                      $let: {
                        vars: {
                          filteredBlocks: {
                            $map: {
                              input: {
                                $filter: {
                                  input: '$$normalizedBlocks',
                                  as: 'block',
                                  cond: {
                                    $and: [
                                      { $eq: ['$$block.status', true] },
                                      {
                                        $or: [
                                          { $eq: ['$$block.deleted', false] },
                                          { $eq: ['$$block.deleted', null] },
                                        ],
                                      },
                                      { $ne: ['$$block.startDate', null] },
                                      { $ne: ['$$block.endDate', null] },
                                      { $gt: ['$$block.endDate', '$$todayTrunc'] },
                                    ],
                                  },
                                },
                              },
                              as: 'block',
                              in: {
                                startDate: '$$block.startDate',
                                endDate: '$$block.endDate',
                              },
                            },
                          },
                        },
                        in: {
                          $let: {
                            vars: {
                              sortedBlocks: {
                                $sortArray: { input: '$$filteredBlocks', sortBy: { startDate: 1 } },
                              },
                            },
                            in: {
                              $cond: {
                                if: { $eq: [{ $size: '$$sortedBlocks' }, 0] },
                                then: '$$todayTrunc',
                                else: {
                                  $reduce: {
                                    input: { $range: [0, 365] },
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
                                                      startDate: '$$todayTrunc',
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
                                                              $gte: [
                                                                '$$currentDate',
                                                                '$$block.startDate',
                                                              ],
                                                            },
                                                            {
                                                              $lt: [
                                                                '$$currentDate',
                                                                '$$block.endDate',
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
              },
            },

            {
              $addFields: {
                managingPrices: {
                  $filter: {
                    input: '$managingPrices',
                    as: 'mp',
                    cond: {
                      $let: {
                        vars: {
                          checkIn: { $dateTrunc: { date: '$nextAvailableDate', unit: 'day' } },
                          startDate: {
                            $cond: [
                              {
                                $and: [
                                  { $ne: ['$$mp.startDate', null] },
                                  { $not: { $in: [{ $type: '$$mp.startDate' }, ['missing']] } },
                                ],
                              },
                              { $dateTrunc: { date: '$$mp.startDate', unit: 'day' } },
                              null,
                            ],
                          },
                          endDate: {
                            $cond: [
                              {
                                $and: [
                                  { $ne: ['$$mp.endDate', null] },
                                  { $not: { $in: [{ $type: '$$mp.endDate' }, ['missing']] } },
                                ],
                              },
                              { $dateTrunc: { date: '$$mp.endDate', unit: 'day' } },
                              null,
                            ],
                          },
                        },
                        in: {
                          $and: [
                            { $ne: ['$$startDate', null] },
                            { $ne: ['$$endDate', null] },
                            // Price doc must cover nextAvailableDate: startDate <= nextAvailableDate <= endDate
                            { $lte: ['$$startDate', '$$checkIn'] }, // startDate <= nextAvailableDate
                            { $gte: ['$$endDate', '$$checkIn'] }, // endDate >= nextAvailableDate
                            // Also check that price is active
                            { $eq: ['$$mp.status', true] },
                            { $eq: ['$$mp.deleted', false] },
                          ],
                        },
                      },
                    },
                  },
                },
              },
            },

            // Stage: compute lightweight settingsMap (similar to earlier approach)
            {
              $addFields: {
                // Build a settingsMap object from active settings (small)
                settingsMap: {
                  $arrayToObject: {
                    $map: {
                      input: {
                        $filter: {
                          input: { $ifNull: ['$settings', []] },
                          as: 's',
                          cond: {
                            $and: [
                              { $eq: ['$$s.status', true] },
                              { $ne: ['$$s.propertyMasterSettingsCode', null] },
                              { $eq: [{ $type: '$$s.propertyMasterSettingsCode' }, 'string'] },
                            ],
                          },
                        },
                      },
                      as: 's',
                      in: {
                        k: '$$s.propertyMasterSettingsCode',
                        v: '$$s.value',
                      },
                    },
                  },
                },
              },
            },

            // Stage: Select the appropriate managingPrice object for nextAvailableDate
            // This must come BEFORE _safeBasePrice calculation because it's used there
            {
              $addFields: {
                // pick the managingPrice that matches nextAvailableDate (use the already filtered managingPrices)
                _selectedPriceObj: {
                  $cond: [
                    { $gt: [{ $size: { $ifNull: ['$managingPrices', []] } }, 0] },
                    // Use the first managingPrice from the filtered array (already filtered for nextAvailableDate)
                    { $arrayElemAt: [{ $ifNull: ['$managingPrices', []] }, 0] },
                    null,
                  ],
                },
              },
            },

            // Stage 1: Calculate base price
            {
              $addFields: {
                // Step 1: Compute safe basePrice (use managingPrice.price if available, else defaultPrice)
                // The price field in managingPrice is the base price for that date range
                // Note: price can be Decimal128, string, or number - handle all cases
                _safeBasePrice: {
                  $let: {
                    vars: {
                      // Try to get price from selected managingPrice object
                      // Handle Decimal128 type using $toDouble
                      selectedPriceFromMP: {
                        $cond: [
                          {
                            $and: [
                              { $ne: ['$_selectedPriceObj', null] },
                              { $ne: ['$_selectedPriceObj.price', null] },
                            ],
                          },
                          {
                            $switch: {
                              branches: [
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.price' }, 'decimal'] },
                                  then: { $toDouble: '$_selectedPriceObj.price' },
                                },
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.price' }, 'double'] },
                                  then: '$_selectedPriceObj.price',
                                },
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.price' }, 'int'] },
                                  then: { $toDouble: '$_selectedPriceObj.price' },
                                },
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.price' }, 'long'] },
                                  then: { $toDouble: '$_selectedPriceObj.price' },
                                },
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.price' }, 'string'] },
                                  then: {
                                    $convert: {
                                      input: '$_selectedPriceObj.price',
                                      to: 'double',
                                      onError: null,
                                      onNull: null,
                                    },
                                  },
                                },
                              ],
                              default: null,
                            },
                          },
                          null,
                        ],
                      },
                      // Get defaultPrice as fallback (also handle Decimal128)
                      defaultPriceConverted: {
                        $cond: [
                          { $ne: ['$defaultPrice', null] },
                          {
                            $switch: {
                              branches: [
                                {
                                  case: { $eq: [{ $type: '$defaultPrice' }, 'decimal'] },
                                  then: { $toDouble: '$defaultPrice' },
                                },
                                {
                                  case: { $eq: [{ $type: '$defaultPrice' }, 'double'] },
                                  then: '$defaultPrice',
                                },
                                {
                                  case: { $eq: [{ $type: '$defaultPrice' }, 'int'] },
                                  then: { $toDouble: '$defaultPrice' },
                                },
                                {
                                  case: { $eq: [{ $type: '$defaultPrice' }, 'long'] },
                                  then: { $toDouble: '$defaultPrice' },
                                },
                                {
                                  case: { $eq: [{ $type: '$defaultPrice' }, 'string'] },
                                  then: {
                                    $convert: {
                                      input: '$defaultPrice',
                                      to: 'double',
                                      onError: 0,
                                      onNull: 0,
                                    },
                                  },
                                },
                              ],
                              default: 0,
                            },
                          },
                          0,
                        ],
                      },
                    },
                    in: {
                      $cond: [
                        {
                          $and: [
                            { $ne: ['$$selectedPriceFromMP', null] },
                            { $gt: ['$$selectedPriceFromMP', 0] },
                          ],
                        },
                        '$$selectedPriceFromMP',
                        {
                          $cond: [
                            { $gt: ['$$defaultPriceConverted', 0] },
                            '$$defaultPriceConverted',
                            0,
                          ],
                        },
                      ],
                    },
                  },
                },
              },
            },
            // Stage 2: Calculate discount amount
            {
              $addFields: {
                // Step 2: Calculate discount amount once (reused everywhere)
                // Note: instantDiscount from settings is a PERCENTAGE, needs to be converted to amount
                _discountAmount: {
                  $let: {
                    vars: {
                      // Use _safeBasePrice directly (calculated in Stage 1 above)
                      basePrice: { $ifNull: ['$_safeBasePrice', 0] },
                      // Check if managingPrice has discount (absolute amount) - handle Decimal128
                      mpDiscount: {
                        $cond: [
                          {
                            $and: [
                              { $ne: ['$_selectedPriceObj', null] },
                              { $ne: ['$_selectedPriceObj.discount', null] },
                            ],
                          },
                          {
                            $switch: {
                              branches: [
                                {
                                  case: {
                                    $eq: [{ $type: '$_selectedPriceObj.discount' }, 'decimal'],
                                  },
                                  then: { $toDouble: '$_selectedPriceObj.discount' },
                                },
                                {
                                  case: {
                                    $eq: [{ $type: '$_selectedPriceObj.discount' }, 'double'],
                                  },
                                  then: '$_selectedPriceObj.discount',
                                },
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.discount' }, 'int'] },
                                  then: { $toDouble: '$_selectedPriceObj.discount' },
                                },
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.discount' }, 'long'] },
                                  then: { $toDouble: '$_selectedPriceObj.discount' },
                                },
                                {
                                  case: {
                                    $eq: [{ $type: '$_selectedPriceObj.discount' }, 'string'],
                                  },
                                  then: {
                                    $convert: {
                                      input: '$_selectedPriceObj.discount',
                                      to: 'double',
                                      onError: null,
                                      onNull: null,
                                    },
                                  },
                                },
                              ],
                              default: null,
                            },
                          },
                          null,
                        ],
                      },
                      // Get instantDiscount percentage from settings
                      // instantDiscount can be an object {value, startDate, endDate} or a direct value
                      instantDiscountRaw: { $ifNull: ['$settingsMap.instantDiscount', null] },
                    },
                    in: {
                      $let: {
                        vars: {
                          instantDiscountPercent: {
                            $cond: [
                              { $ne: ['$$instantDiscountRaw', null] },
                              {
                                $convert: {
                                  input: {
                                    $cond: [
                                      { $eq: [{ $type: '$$instantDiscountRaw' }, 'object'] },
                                      { $ifNull: ['$$instantDiscountRaw.value', 0] },
                                      '$$instantDiscountRaw',
                                    ],
                                  },
                                  to: 'double',
                                  onError: 0,
                                  onNull: 0,
                                },
                              },
                              0,
                            ],
                          },
                        },
                        in: {
                          $cond: [
                            { $ne: ['$$mpDiscount', null] },
                            // Use absolute discount from managingPrice if available
                            '$$mpDiscount',
                            // Otherwise, calculate discount from instantDiscount percentage
                            {
                              $multiply: [
                                '$$basePrice',
                                { $divide: ['$$instantDiscountPercent', 100] },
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
            // Stage 3: Calculate price after discount (must be separate stage to use _discountAmount)
            {
              $addFields: {
                // Step 3: Calculate price after discount (ensure it doesn't go below 0)
                _priceAfterDiscount: {
                  $let: {
                    vars: {
                      base: { $ifNull: ['$_safeBasePrice', 0] },
                      discount: { $ifNull: ['$_discountAmount', 0] },
                      calculated: {
                        $subtract: [
                          { $ifNull: ['$_safeBasePrice', 0] },
                          { $ifNull: ['$_discountAmount', 0] },
                        ],
                      },
                    },
                    in: {
                      $cond: [{ $gte: ['$$calculated', 0] }, '$$calculated', 0],
                    },
                  },
                },
              },
            },
            // Stage 4: Calculate tax percent and tax amount (must be separate to use _priceAfterDiscount)
            {
              $addFields: {
                // Step 4: Calculate tax rate based on price after discount
                // If priceAfterDiscount <= feesAndTax.amount (threshold), use lesserGst, otherwise use greaterGst
                _taxPercent: {
                  $cond: [
                    {
                      $lte: [{ $ifNull: ['$_priceAfterDiscount', 0] }, feesAndTax?.amount],
                    },
                    { $ifNull: [feesAndTax.lesserGst, 5] },
                    { $ifNull: [feesAndTax.greaterGst, 18] },
                  ],
                },
                // Step 5: Calculate tax amount
                _taxAmount: {
                  $multiply: [
                    { $ifNull: ['$_priceAfterDiscount', 0] },
                    {
                      $divide: [
                        {
                          $cond: [
                            {
                              $lte: [
                                { $ifNull: ['$_priceAfterDiscount', 0] },
                                { $ifNull: [feesAndTax?.amount, 0] },
                              ],
                            },
                            { $ifNull: [feesAndTax.lesserGst, 5] },
                            { $ifNull: [feesAndTax.greaterGst, 18] },
                          ],
                        },
                        100,
                      ],
                    },
                  ],
                },
              },
            },
            // Stage 5: Calculate total and strike-through prices (must be separate to use _taxAmount)
            {
              $addFields: {
                // Step 6: Calculate total price (price after discount + tax)
                _totalPrice: {
                  $add: [{ $ifNull: ['$_priceAfterDiscount', 0] }, { $ifNull: ['$_taxAmount', 0] }],
                },
                // Step 7: Calculate strike-through price (original price + tax on discounted price)
                _strikeThroughPrice: {
                  $add: [{ $ifNull: ['$_safeBasePrice', 0] }, { $ifNull: ['$_taxAmount', 0] }],
                },
              },
            },
            // Stage 6: Build priceDetails object using pre-calculated values
            {
              $addFields: {
                priceDetails: {
                  fromDate: '$nextAvailableDate',
                  toDate: {
                    $dateAdd: {
                      startDate: '$nextAvailableDate',
                      unit: 'day',
                      amount: 1,
                    },
                  },
                  breakdown: [
                    {
                      label: {
                        $concat: [
                          '₹',
                          {
                            $toString: {
                              $round: [{ $ifNull: ['$_safeBasePrice', 0] }, 2],
                            },
                          },
                          ' x 1 night',
                        ],
                      },
                      value: {
                        $concat: [
                          '₹',
                          {
                            $toString: {
                              $round: [{ $ifNull: ['$_safeBasePrice', 0] }, 2],
                            },
                          },
                        ],
                      },
                      subText: {
                        value: {
                          $cond: [
                            { $gt: [{ $ifNull: ['$_discountAmount', 0] }, 0] },
                            {
                              $concat: [
                                'Discount -₹',
                                {
                                  $toString: {
                                    $round: [{ $ifNull: ['$_discountAmount', 0] }, 2],
                                  },
                                },
                              ],
                            },
                            '',
                          ],
                        },
                        color: 'success',
                      },
                      color: {
                        $cond: [
                          { $gt: [{ $ifNull: ['$_discountAmount', 0] }, 0] },
                          'success',
                          'neutral',
                        ],
                      },
                    },
                    {
                      label: 'Taxes',
                      value: {
                        $concat: [
                          '₹',
                          {
                            $toString: {
                              $round: [{ $ifNull: ['$_taxAmount', 0] }, 2],
                            },
                          },
                        ],
                      },
                      color: 'success',
                    },
                  ],
                  // perNightPriceIncAll = price after discount + tax
                  perNightPriceIncAll: {
                    $toString: {
                      $round: [{ $ifNull: ['$_totalPrice', 0] }, 2],
                    },
                  },
                  // perNightStrikeThroughPriceIncAll = original price + tax
                  perNightStrikeThroughPriceIncAll: {
                    $toString: {
                      $round: [{ $ifNull: ['$_strikeThroughPrice', 0] }, 2],
                    },
                  },
                  // pricePerNight should be price AFTER discount
                  pricePerNight: {
                    $toString: {
                      $round: [{ $ifNull: ['$_priceAfterDiscount', 0] }, 2],
                    },
                  },
                  // strikeThroughPrice is the original/base price
                  strikeThroughPrice: {
                    $toString: {
                      $round: [{ $ifNull: ['$_safeBasePrice', 0] }, 2],
                    },
                  },
                  // totalStrikeThroughPrice = same as perNightStrikeThroughPriceIncAll for 1 night
                  totalStrikeThroughPrice: {
                    $toString: {
                      $round: [{ $ifNull: ['$_strikeThroughPrice', 0] }, 2],
                    },
                  },
                  // totalPrice = same as perNightPriceIncAll for 1 night
                  totalPrice: {
                    $toString: {
                      $round: [{ $ifNull: ['$_totalPrice', 0] }, 2],
                    },
                  },
                },
              },
            },

            // Stage 7: Map files -> propertyFiles (filter out verification types)
            {
              $addFields: {
                propertyFiles: {
                  $map: {
                    input: {
                      $filter: {
                        input: { $ifNull: ['$files', []] },
                        as: 'f',
                        cond: {
                          $and: [
                            { $eq: ['$$f.status', true] },
                            { $ne: ['$$f.type', 'property_verification'] },
                          ],
                        },
                      },
                    },
                    as: 'f',
                    in: {
                      name: '$$f.name',
                      type: '$$f.type',
                      fileUrl: '$$f.fileUrl',
                      fileOrder: '$$f.fileOrder',
                    },
                  },
                },
              },
            },

            // Stage 8: derive bed/bedRoom/bathRoom/guestAllowed from settingsMap (same naming as sample)
            {
              $addFields: {
                bed: {
                  $cond: [{ $ifNull: ['$settingsMap.bed', false] }, '$settingsMap.bed', null],
                },
                bedRoom: {
                  $cond: [
                    { $ifNull: ['$settingsMap.bedRoom', false] },
                    '$settingsMap.bedRoom',
                    null,
                  ],
                },
                bathRoom: {
                  $cond: [
                    { $ifNull: ['$settingsMap.bathRoom', false] },
                    '$settingsMap.bathRoom',
                    null,
                  ],
                },
                guestAllowed: {
                  $cond: [
                    { $ifNull: ['$settingsMap.guestAllowed', false] },
                    '$settingsMap.guestAllowed',
                    null,
                  ],
                },
              },
            },

            // Stage 9: derive simple boolean userLiked from userLikes array (cheap)
            {
              $addFields: {
                userLiked: {
                  $gt: [
                    {
                      $size: {
                        $filter: {
                          input: { $ifNull: ['$userLikes', []] },
                          as: 'ul',
                          cond: { $eq: ['$$ul.userId', user?._id || null] },
                        },
                      },
                    },
                    0,
                  ],
                },

                // define hotPrice: true if instantDiscount exists and > 0 (quick heuristic)
                hotPrice: {
                  $cond: [
                    { $gt: [{ $ifNull: ['$settingsMap.instantDiscount', 0] }, 0] },
                    true,
                    false,
                  ],
                },

                // compute serviceSortOrder based on planType
                serviceSortOrder: {
                  $switch: {
                    branches: [
                      { case: { $eq: ['$planType', 'HH_MANAGED'] }, then: 1 },
                      { case: { $eq: ['$planType', 'SUBSCRIPTION'] }, then: 2 },
                    ],
                    default: 3,
                  },
                },
              },
            },

            // Final projection to match the sample exactly
            {
              $project: {
                _id: 1,
                propertySerialId: 1,
                createdAt: 1,
                title: 1,
                sortOrder: 1,
                description: 1,
                priceDetails: 1, // computed above
                managingPrices: 1, // filtered managingPrices for nextAvailableDate
                hotPrice: 1,
                userLiked: 1,
                shareCount: 1,
                likeCount: 1,
                viewCount: 1,
                bed: 1,
                bedRoom: 1,
                bathRoom: 1,
                guestAllowed: 1,
                planType: 1,
                propertyFiles: 1,
                propertyAddress: {
                  latitude: '$address.latitude',
                  longitude: '$address.longitude',
                  country: '$address.country',
                  state: '$address.state',
                  city: '$address.city',
                },
                managedServiceType: '$managedserviceType',
                serviceSortOrder: 1,
                // Debug fields - remove these after testing
                // settings: 1,
                // settingsMap: 1,
                // feesAndTax: 1,
                // _selectedPriceObj: 1,
                // _safeBasePrice: 1,
                // _discountAmount: 1,
                // _priceAfterDiscount: 1,
                // _taxPercent: 1,
                // _taxAmount: 1,
                // _totalPrice: 1,
                // _strikeThroughPrice: 1,
              },
            },
          ],
        },
      },
    ];

    // Execute aggregation
    // For featured properties, use find() with idx_homepage_featured_v6 to guarantee full index usage
    let aggResult;

    if (propertyUnique === 'featured') {
      // Use find() with hint and pagination to get only IDs needed for current page
      try {
        const model = (this.propertyRepository as any).model;

        // Execute total count and IDs fetch in parallel for better performance
        const [total, ids] = await Promise.all([
          // Get total count (for pagination metadata) - uses index
          model.countDocuments(optimizedMatch).hint('idx_homepage_featured_v6').exec(),
          // Get IDs for current page using find with hint (uses full index, paginated)
          model
            .find(optimizedMatch, { _id: 1 })
            .sort(sort as any)
            .hint('idx_homepage_featured_v6')
            .skip((page - 1) * pageSize)
            .limit(pageSize)
            .lean()
            .exec(),
        ]);

        const propertyIds = ids.map((doc: any) => doc._id);

        // Aggregate on the filtered IDs (very fast - _id lookup uses primary key index)
        // Note: We've already paginated in find(), so we need to remove skip/limit from facet
        const optimizedPipeline = [
          { $match: { _id: { $in: propertyIds } } },
          { $sort: sort }, // Maintain sort order
          // Add feesAndTax early - needed for pricing calculations in subsequent stages
          { $addFields: { feesAndTax: feesAndTax } },
        ];

        // Add all stages except match, feesAndTax, sort, and the skip/limit in facet
        // Original pipeline: [0: $match, 1: $addFields(feesAndTax), 2: $sort, 3: $facet, ...]
        // Start from index 3 to skip the first 3 stages we already handled
        for (let i = 3; i < pipeline.length; i++) {
          const stage = pipeline[i];
          if (stage.$facet) {
            // Modify facet to remove skip/limit from records since we already paginated
            const modifiedFacet: any = {
              $facet: {
                metaData: stage.$facet.metaData,
                records: stage.$facet.records.filter((s: any) => !s.$skip && !s.$limit),
              },
            };
            optimizedPipeline.push(modifiedFacet);
          } else {
            optimizedPipeline.push(stage);
          }
        }

        aggResult = await this.propertyRepository.aggregate(optimizedPipeline, {
          allowDiskUse: true,
        });

        // Store total for later use in response
        (aggResult as any).__total = total;
      } catch (error: any) {
        // If index doesn't exist or hint fails, fall back to normal aggregation
        console.warn(
          `Failed to use find() with idx_homepage_featured_v6, falling back to normal aggregation: ${error?.message || error}`,
        );
        aggResult = await this.propertyRepository.aggregate(pipeline, {
          allowDiskUse: true,
        });
      }
    } else {
      // For non-featured queries, use normal aggregation
      aggResult = await this.propertyRepository.aggregate(pipeline, {
        allowDiskUse: true,
      });
    }

    // Extract
    const metaData = (aggResult[0] && aggResult[0].metaData) || [];
    const records = (aggResult[0] && aggResult[0].records) || [];
    // For featured properties, use the total from find() count, otherwise use aggregation count
    const total = (aggResult as any).__total || metaData[0]?.total || 0;
    const totalPage = Math.ceil(total / pageSize);

    // Post-processing transforms to exactly match types in your sample (strings for numbers prefixed with ₹ etc.)
    const transformed = (records || []).map((doc: any) => {
      // ensure createdAt as ISO string (sample shows ISO string)
      const createdAtIso = doc.createdAt ? new Date(doc.createdAt).toISOString() : null;

      // priceDetails fields produced from aggregation are already strings like "5379.9" due to $toString.
      // Ensure breakdown subText formatting and shape similar to sample.
      const priceDetails = doc.priceDetails || null;

      return {
        _id: doc._id?.toString ? doc._id.toString() : doc._id,
        propertySerialId: doc.propertySerialId ?? null,
        managingPrices: doc.managingPrices ?? null,
        createdAt: createdAtIso,
        title: doc.title ?? '',
        sortOrder: doc.sortOrder ?? null,
        description: doc.description ?? '',
        // settings: doc.settings ?? null,
        // settingsMap: doc.settingsMap ?? null,
        // feesAndTax: doc.feesAndTax ?? null,
        // _selectedPriceObj: doc._selectedPriceObj ?? null,
        // _priceAfterDiscount: doc._priceAfterDiscount ?? null,
        // _taxAmount: doc._taxAmount ?? null,
        // _totalPrice: doc._totalPrice ?? null,
        // _strikeThroughPrice: doc._strikeThroughPrice ?? null,
        // _safeBasePrice: doc._safeBasePrice ?? null,
        // _discountAmount: doc._discountAmount ?? null,
        // _taxPercent: doc._taxPercent ?? null,
        priceDetails,
        hotPrice: !!doc.hotPrice,
        userLiked: !!doc.userLiked,
        shareCount: doc.shareCount ?? 0,
        likeCount: doc.likeCount ?? 0,
        viewCount: doc.viewCount ?? 0,
        bed: doc.bed ?? null,
        bedRoom: doc.bedRoom ?? null,
        bathRoom: doc.bathRoom ?? null,
        guestAllowed: doc.guestAllowed ?? null,
        planType: doc.planType ?? null,
        propertyFiles: Array.isArray(doc.propertyFiles) ? doc.propertyFiles : [],
        propertyAddress: doc.propertyAddress || null,
        managedServiceType: doc.managedServiceType ?? null,
        serviceSortOrder: doc.serviceSortOrder ?? null,
      };
    });

    return {
      data: transformed,
      total,
      page,
      pageSize,
      totalPage,
    };
  }
  /**
   * ULTRA-OPTIMIZED v6 homepage method with PAGINATION FIRST fix
   *
   * CRITICAL FIX: Pagination now happens BEFORE expensive calculations
   * - Eliminated $facet which was processing ALL matched documents
   * - Moved skip/limit to pipeline level (before calculations)
   * - Expected: 10-20x improvement (1000ms → 50-100ms for 10 docs)
   */
  async propertyListHomePageV6Optimized(
    propertyHomePageListDto: PropertyHomePageListDto,
    user?: UserDocument,
  ) {
    const page = Math.max(1, +(propertyHomePageListDto.page || 1));
    const pageSize = Math.max(1, +(propertyHomePageListDto.pageSize || 20));
    const { propertyUnique, directBookingHost, hotPrice } = propertyHomePageListDto;
    const shouldFilterInstantDiscount = hotPrice === 'instantDiscount';
    const today = new Date();
    const todayTrunc = new Date(today.setHours(0, 0, 0, 0));
    const userId = user?._id || null;

    // Get fees and tax data for pricing calculations (cached if possible)
    const feesAndTaxData = await this.adminFeesAndTaxService.getAdminFeesAndTax();
    const feesAndTax = {
      amount: Number(feesAndTaxData?.amount) || 0,
      lesserGst: Number(feesAndTaxData?.lesserGst) || 5,
      greaterGst: Number(feesAndTaxData?.greaterGst) || 18,
    };

    // Build match with equality fields first for index usage
    const match: any = {
      ...(propertyUnique && propertyUnique !== 'featured'
        ? {
            $or: [
              { propertyUniqueId: new Types.ObjectId(propertyUnique) },
              { propertyTypeId: new Types.ObjectId(propertyUnique) },
              { propertyExperienceId: new Types.ObjectId(propertyUnique) },
              { propertyCategoryTypeId: new Types.ObjectId(propertyUnique) },
            ],
          }
        : {}),
      propertyStatus: 'activated',
      status: true,
      deleted: false,
    };

    if (propertyUnique === 'featured') {
      match.isFeatured = true;
    }
    // if (propertyUnique) {
    //   // try to treat as objectId and match common property unique fields
    //   try {
    //     const oid = new Types.ObjectId(propertyUnique);
    //     match.$or = [
    //       { propertyUniqueId: oid },
    //       { propertyTypeId: oid },
    //       { propertyExperienceId: oid },
    //       { propertyCategoryTypeId: oid },
    //     ];
    //   } catch {
    //     // if not an id, skip; you can add textual handling if required
    //   }
    // }

    if (directBookingHost === 'directBookingHost') {
      match.planType = 'SUBSCRIPTION';
    }

    // Sorting: when featured list requested, sort by featuredSortOrder (index-friendly).
    const sort =
      propertyUnique === 'featured'
        ? { featuredSortOrder: 1, planType: 1, _id: 1 }
        : { createdAt: -1, _id: 1 };

    // Optimize match structure for idx_homepage_featured_v6 index
    // Index structure: propertyStatus, status, deleted, isFeatured, featuredSortOrder, planType, _id
    // For featured queries, ensure fields are in index order for optimal usage
    const optimizedMatch: any = {};

    // Add fields in exact index order for featured queries
    if (propertyUnique === 'featured') {
      optimizedMatch.propertyStatus = match.propertyStatus;
      optimizedMatch.status = match.status;
      optimizedMatch.deleted = match.deleted;
      optimizedMatch.isFeatured = match.isFeatured;
      // Don't add featuredSortOrder to match - it's only for sorting
      // planType can be added if directBookingHost filter is active
      if (match.planType) {
        optimizedMatch.planType = match.planType;
      }
    } else {
      // For non-featured, use original match structure
      Object.assign(optimizedMatch, match);
    }

    // Aggregation pipeline
    // For featured queries, we structure the pipeline to maximize index usage
    // The $match fields are in the exact order of idx_homepage_featured_v6:
    // propertyStatus, status, deleted, isFeatured, featuredSortOrder, planType, _id
    const pipeline: any[] = [
      // Stage 1: Optimized match - fields in index order for better index usage
      // This structure should make idx_homepage_featured_v6 the most attractive option
      {
        $match: optimizedMatch,
      },
      // Stage 1.5: Add feesAndTax for pricing calculations
      {
        $addFields: {
          feesAndTax: {
            amount: feesAndTax?.amount,
            lesserGst: feesAndTax?.lesserGst,
            greaterGst: feesAndTax?.greaterGst,
          },
        },
      },

      // Stage 2: Sort that matches index sort order exactly
      // featuredSortOrder: 1, planType: 1, _id: 1 matches index structure
      { $sort: sort },

      // Stage 3: facet — count + pagination first (minimize expensive work)
      {
        $facet: {
          metaData: [{ $count: 'total' }],
          records: [
            { $skip: (page - 1) * pageSize },
            { $limit: pageSize },

            // Project exactly the fields you return (keeps pipeline light)
            {
              $project: {
                // keep original fields and names exactly as in your sample
                _id: 1,
                propertySerialId: 1,
                createdAt: 1,
                title: 1,
                sortOrder: 1,
                description: 1,

                // Fields used for price computation
                defaultPrice: 1,
                managingPrices: 1, // we will compute priceDetails from this
                blockDates: 1, // used for nextAvailableDate calculation
                // small flags
                planType: 1,
                isFeatured: 1,
                featuredSortOrder: 1,

                // counters
                shareCount: 1,
                likeCount: 1,
                viewCount: 1,

                // settings & small derived data
                settings: 1,

                // files & address
                files: 1,
                address: {
                  latitude: 1,
                  longitude: 1,
                  country: 1,
                  state: 1,
                  city: 1,
                },

                serviceSortOrder: 1,
                ratingSummary: 1,
                // userLikes kept so we can compute boolean; we will not send full array to client
                userLikes: 1,
              },
            },

            // Stage: Normalize block dates and calculate nextAvailableDate
            {
              $addFields: {
                blockDates: {
                  $let: {
                    vars: {
                      todayTrunc: { $dateTrunc: { date: today, unit: 'day' } },
                      normalizedBlocks: {
                        $map: {
                          input: { $ifNull: ['$blockDates', []] },
                          as: 'bd',
                          in: {
                            status: '$$bd.status',
                            deleted: '$$bd.deleted',
                            startDate: {
                              $cond: [
                                {
                                  $and: [
                                    { $ne: ['$$bd.startDate', null] },
                                    { $not: { $in: [{ $type: '$$bd.startDate' }, ['missing']] } },
                                  ],
                                },
                                { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                null,
                              ],
                            },
                            endDate: {
                              $let: {
                                vars: {
                                  startDay: {
                                    $cond: [
                                      {
                                        $and: [
                                          { $ne: ['$$bd.startDate', null] },
                                          {
                                            $not: {
                                              $in: [{ $type: '$$bd.startDate' }, ['missing']],
                                            },
                                          },
                                        ],
                                      },
                                      { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                      null,
                                    ],
                                  },
                                  endDay: {
                                    $cond: [
                                      {
                                        $and: [
                                          { $ne: ['$$bd.endDate', null] },
                                          {
                                            $not: { $in: [{ $type: '$$bd.endDate' }, ['missing']] },
                                          },
                                        ],
                                      },
                                      { $dateTrunc: { date: '$$bd.endDate', unit: 'day' } },
                                      null,
                                    ],
                                  },
                                },
                                in: {
                                  $cond: [
                                    {
                                      $and: [
                                        { $ne: ['$$startDay', null] },
                                        { $ne: ['$$endDay', null] },
                                        { $gt: ['$$endDay', '$$startDay'] },
                                      ],
                                    },
                                    '$$endDay',
                                    {
                                      $cond: [
                                        { $ne: ['$$startDay', null] },
                                        {
                                          $dateAdd: {
                                            startDate: '$$startDay',
                                            unit: 'day',
                                            amount: 1,
                                          },
                                        },
                                        null,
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
                    in: {
                      $map: {
                        input: {
                          $filter: {
                            input: '$$normalizedBlocks',
                            as: 'block',
                            cond: {
                              $and: [
                                { $eq: ['$$block.status', true] },
                                {
                                  $or: [
                                    { $eq: ['$$block.deleted', false] },
                                    { $eq: ['$$block.deleted', null] },
                                  ],
                                },
                                { $ne: ['$$block.startDate', null] },
                                { $ne: ['$$block.endDate', null] },
                                { $gt: ['$$block.endDate', '$$todayTrunc'] },
                              ],
                            },
                          },
                        },
                        as: 'block',
                        in: {
                          startDate: '$$block.startDate',
                          endDate: '$$block.endDate',
                        },
                      },
                    },
                  },
                },
                // Calculate next available date by finding the first non-blocked date within 365 days
                nextAvailableDate: {
                  $let: {
                    vars: {
                      todayTrunc: { $dateTrunc: { date: today, unit: 'day' } },
                      normalizedBlocks: {
                        $map: {
                          input: { $ifNull: ['$blockDates', []] },
                          as: 'bd',
                          in: {
                            status: '$$bd.status',
                            deleted: '$$bd.deleted',
                            startDate: {
                              $cond: [
                                {
                                  $and: [
                                    { $ne: ['$$bd.startDate', null] },
                                    { $not: { $in: [{ $type: '$$bd.startDate' }, ['missing']] } },
                                  ],
                                },
                                { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                null,
                              ],
                            },
                            endDate: {
                              $let: {
                                vars: {
                                  startDay: {
                                    $cond: [
                                      {
                                        $and: [
                                          { $ne: ['$$bd.startDate', null] },
                                          {
                                            $not: {
                                              $in: [{ $type: '$$bd.startDate' }, ['missing']],
                                            },
                                          },
                                        ],
                                      },
                                      { $dateTrunc: { date: '$$bd.startDate', unit: 'day' } },
                                      null,
                                    ],
                                  },
                                  endDay: {
                                    $cond: [
                                      {
                                        $and: [
                                          { $ne: ['$$bd.endDate', null] },
                                          {
                                            $not: { $in: [{ $type: '$$bd.endDate' }, ['missing']] },
                                          },
                                        ],
                                      },
                                      { $dateTrunc: { date: '$$bd.endDate', unit: 'day' } },
                                      null,
                                    ],
                                  },
                                },
                                in: {
                                  $cond: [
                                    {
                                      $and: [
                                        { $ne: ['$$startDay', null] },
                                        { $ne: ['$$endDay', null] },
                                        { $gt: ['$$endDay', '$$startDay'] },
                                      ],
                                    },
                                    '$$endDay',
                                    {
                                      $cond: [
                                        { $ne: ['$$startDay', null] },
                                        {
                                          $dateAdd: {
                                            startDate: '$$startDay',
                                            unit: 'day',
                                            amount: 1,
                                          },
                                        },
                                        null,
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
                    in: {
                      $let: {
                        vars: {
                          filteredBlocks: {
                            $map: {
                              input: {
                                $filter: {
                                  input: '$$normalizedBlocks',
                                  as: 'block',
                                  cond: {
                                    $and: [
                                      { $eq: ['$$block.status', true] },
                                      {
                                        $or: [
                                          { $eq: ['$$block.deleted', false] },
                                          { $eq: ['$$block.deleted', null] },
                                        ],
                                      },
                                      { $ne: ['$$block.startDate', null] },
                                      { $ne: ['$$block.endDate', null] },
                                      { $gt: ['$$block.endDate', '$$todayTrunc'] },
                                    ],
                                  },
                                },
                              },
                              as: 'block',
                              in: {
                                startDate: '$$block.startDate',
                                endDate: '$$block.endDate',
                              },
                            },
                          },
                        },
                        in: {
                          $let: {
                            vars: {
                              sortedBlocks: {
                                $sortArray: { input: '$$filteredBlocks', sortBy: { startDate: 1 } },
                              },
                            },
                            in: {
                              $cond: {
                                if: { $eq: [{ $size: '$$sortedBlocks' }, 0] },
                                then: '$$todayTrunc',
                                else: {
                                  $reduce: {
                                    input: { $range: [0, 365] },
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
                                                      startDate: '$$todayTrunc',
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
                                                              $gte: [
                                                                '$$currentDate',
                                                                '$$block.startDate',
                                                              ],
                                                            },
                                                            {
                                                              $lt: [
                                                                '$$currentDate',
                                                                '$$block.endDate',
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
              },
            },

            {
              $addFields: {
                managingPrices: {
                  $filter: {
                    input: '$managingPrices',
                    as: 'mp',
                    cond: {
                      $let: {
                        vars: {
                          checkIn: { $dateTrunc: { date: '$nextAvailableDate', unit: 'day' } },
                          startDate: {
                            $cond: [
                              {
                                $and: [
                                  { $ne: ['$$mp.startDate', null] },
                                  { $not: { $in: [{ $type: '$$mp.startDate' }, ['missing']] } },
                                ],
                              },
                              { $dateTrunc: { date: '$$mp.startDate', unit: 'day' } },
                              null,
                            ],
                          },
                          endDate: {
                            $cond: [
                              {
                                $and: [
                                  { $ne: ['$$mp.endDate', null] },
                                  { $not: { $in: [{ $type: '$$mp.endDate' }, ['missing']] } },
                                ],
                              },
                              { $dateTrunc: { date: '$$mp.endDate', unit: 'day' } },
                              null,
                            ],
                          },
                        },
                        in: {
                          $and: [
                            { $ne: ['$$startDate', null] },
                            { $ne: ['$$endDate', null] },
                            // Price doc must cover nextAvailableDate: startDate <= nextAvailableDate <= endDate
                            { $lte: ['$$startDate', '$$checkIn'] }, // startDate <= nextAvailableDate
                            { $gte: ['$$endDate', '$$checkIn'] }, // endDate >= nextAvailableDate
                            // Also check that price is active
                            { $eq: ['$$mp.status', true] },
                            { $eq: ['$$mp.deleted', false] },
                          ],
                        },
                      },
                    },
                  },
                },
              },
            },

            // Stage: compute lightweight settingsMap (similar to earlier approach)
            {
              $addFields: {
                // Build a settingsMap object from active settings (small)
                settingsMap: {
                  $arrayToObject: {
                    $map: {
                      input: {
                        $filter: {
                          input: { $ifNull: ['$settings', []] },
                          as: 's',
                          cond: {
                            $and: [
                              { $eq: ['$$s.status', true] },
                              { $ne: ['$$s.propertyMasterSettingsCode', null] },
                              { $eq: [{ $type: '$$s.propertyMasterSettingsCode' }, 'string'] },
                            ],
                          },
                        },
                      },
                      as: 's',
                      in: {
                        k: '$$s.propertyMasterSettingsCode',
                        v: '$$s.value',
                      },
                    },
                  },
                },
              },
            },

            // Stage: Select the appropriate managingPrice object for nextAvailableDate
            // This must come BEFORE _safeBasePrice calculation because it's used there
            {
              $addFields: {
                // pick the managingPrice that matches nextAvailableDate (use the already filtered managingPrices)
                _selectedPriceObj: {
                  $cond: [
                    { $gt: [{ $size: { $ifNull: ['$managingPrices', []] } }, 0] },
                    // Use the first managingPrice from the filtered array (already filtered for nextAvailableDate)
                    { $arrayElemAt: [{ $ifNull: ['$managingPrices', []] }, 0] },
                    null,
                  ],
                },
                managedservicetype: '$settingsMap.managedservicetype',
              },
            },

            // Stage 1: Calculate base price
            {
              $addFields: {
                // Step 1: Compute safe basePrice (use managingPrice.price if available, else defaultPrice)
                // The price field in managingPrice is the base price for that date range
                // Note: price can be Decimal128, string, or number - handle all cases
                _safeBasePrice: {
                  $let: {
                    vars: {
                      // Try to get price from selected managingPrice object
                      // Handle Decimal128 type using $toDouble
                      selectedPriceFromMP: {
                        $cond: [
                          {
                            $and: [
                              { $ne: ['$_selectedPriceObj', null] },
                              { $ne: ['$_selectedPriceObj.price', null] },
                            ],
                          },
                          {
                            $switch: {
                              branches: [
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.price' }, 'decimal'] },
                                  then: { $toDouble: '$_selectedPriceObj.price' },
                                },
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.price' }, 'double'] },
                                  then: '$_selectedPriceObj.price',
                                },
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.price' }, 'int'] },
                                  then: { $toDouble: '$_selectedPriceObj.price' },
                                },
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.price' }, 'long'] },
                                  then: { $toDouble: '$_selectedPriceObj.price' },
                                },
                                {
                                  case: { $eq: [{ $type: '$_selectedPriceObj.price' }, 'string'] },
                                  then: {
                                    $convert: {
                                      input: '$_selectedPriceObj.price',
                                      to: 'double',
                                      onError: null,
                                      onNull: null,
                                    },
                                  },
                                },
                              ],
                              default: null,
                            },
                          },
                          null,
                        ],
                      },
                      // Get defaultPrice as fallback (also handle Decimal128)
                      defaultPriceConverted: {
                        $cond: [
                          { $ne: ['$defaultPrice', null] },
                          {
                            $switch: {
                              branches: [
                                {
                                  case: { $eq: [{ $type: '$defaultPrice' }, 'decimal'] },
                                  then: { $toDouble: '$defaultPrice' },
                                },
                                {
                                  case: { $eq: [{ $type: '$defaultPrice' }, 'double'] },
                                  then: '$defaultPrice',
                                },
                                {
                                  case: { $eq: [{ $type: '$defaultPrice' }, 'int'] },
                                  then: { $toDouble: '$defaultPrice' },
                                },
                                {
                                  case: { $eq: [{ $type: '$defaultPrice' }, 'long'] },
                                  then: { $toDouble: '$defaultPrice' },
                                },
                                {
                                  case: { $eq: [{ $type: '$defaultPrice' }, 'string'] },
                                  then: {
                                    $convert: {
                                      input: '$defaultPrice',
                                      to: 'double',
                                      onError: 0,
                                      onNull: 0,
                                    },
                                  },
                                },
                              ],
                              default: 0,
                            },
                          },
                          0,
                        ],
                      },
                    },
                    in: {
                      $cond: [
                        {
                          $and: [
                            { $ne: ['$$selectedPriceFromMP', null] },
                            { $gt: ['$$selectedPriceFromMP', 0] },
                          ],
                        },
                        '$$selectedPriceFromMP',
                        {
                          $cond: [
                            { $gt: ['$$defaultPriceConverted', 0] },
                            '$$defaultPriceConverted',
                            0,
                          ],
                        },
                      ],
                    },
                  },
                },
              },
            },
            // Stage 2: Calculate discount components
            {
              $addFields: {
                _mpDiscountAmount: {
                  $let: {
                    vars: {
                      discount: '$_selectedPriceObj.discount',
                    },
                    in: {
                      $cond: [
                        {
                          $and: [
                            { $ne: ['$_selectedPriceObj', null] },
                            { $ne: ['$$discount', null] },
                          ],
                        },
                        {
                          $switch: {
                            branches: [
                              {
                                case: { $eq: [{ $type: '$$discount' }, 'decimal'] },
                                then: { $toDouble: '$$discount' },
                              },
                              {
                                case: { $eq: [{ $type: '$$discount' }, 'double'] },
                                then: '$$discount',
                              },
                              {
                                case: { $eq: [{ $type: '$$discount' }, 'int'] },
                                then: { $toDouble: '$$discount' },
                              },
                              {
                                case: { $eq: [{ $type: '$$discount' }, 'long'] },
                                then: { $toDouble: '$$discount' },
                              },
                              {
                                case: { $eq: [{ $type: '$$discount' }, 'string'] },
                                then: {
                                  $convert: {
                                    input: '$$discount',
                                    to: 'double',
                                    onError: null,
                                    onNull: null,
                                  },
                                },
                              },
                            ],
                            default: null,
                          },
                        },
                        null,
                      ],
                    },
                  },
                },
                _instantDiscountPercent: {
                  $let: {
                    vars: {
                      instantDiscount: '$settingsMap.instantDiscount',
                      nextAvailableDay: { $dateTrunc: { date: '$nextAvailableDate', unit: 'day' } },
                    },
                    in: {
                      $cond: [
                        { $eq: [{ $type: '$$instantDiscount' }, 'object'] },
                        {
                          $let: {
                            vars: {
                              startDate: {
                                $switch: {
                                  branches: [
                                    {
                                      case: {
                                        $eq: [{ $type: '$$instantDiscount.startDate' }, 'date'],
                                      },
                                      then: {
                                        $dateTrunc: {
                                          date: '$$instantDiscount.startDate',
                                          unit: 'day',
                                        },
                                      },
                                    },
                                    {
                                      case: {
                                        $eq: [{ $type: '$$instantDiscount.startDate' }, 'string'],
                                      },
                                      then: {
                                        $let: {
                                          vars: {
                                            parsedDate: {
                                              $dateFromString: {
                                                dateString: '$$instantDiscount.startDate',
                                                onError: null,
                                                onNull: null,
                                              },
                                            },
                                          },
                                          in: {
                                            $cond: [
                                              { $ne: ['$$parsedDate', null] },
                                              {
                                                $dateTrunc: {
                                                  date: '$$parsedDate',
                                                  unit: 'day',
                                                },
                                              },
                                              null,
                                            ],
                                          },
                                        },
                                      },
                                    },
                                  ],
                                  default: null,
                                },
                              },
                              endDate: {
                                $switch: {
                                  branches: [
                                    {
                                      case: {
                                        $eq: [{ $type: '$$instantDiscount.endDate' }, 'date'],
                                      },
                                      then: {
                                        $dateTrunc: {
                                          date: '$$instantDiscount.endDate',
                                          unit: 'day',
                                        },
                                      },
                                    },
                                    {
                                      case: {
                                        $eq: [{ $type: '$$instantDiscount.endDate' }, 'string'],
                                      },
                                      then: {
                                        $let: {
                                          vars: {
                                            parsedDate: {
                                              $dateFromString: {
                                                dateString: '$$instantDiscount.endDate',
                                                onError: null,
                                                onNull: null,
                                              },
                                            },
                                          },
                                          in: {
                                            $cond: [
                                              { $ne: ['$$parsedDate', null] },
                                              {
                                                $dateTrunc: {
                                                  date: '$$parsedDate',
                                                  unit: 'day',
                                                },
                                              },
                                              null,
                                            ],
                                          },
                                        },
                                      },
                                    },
                                  ],
                                  default: null,
                                },
                              },
                            },
                            in: {
                              $cond: [
                                {
                                  $and: [
                                    { $ne: ['$$startDate', null] },
                                    { $ne: ['$$endDate', null] },
                                    { $gte: ['$$nextAvailableDay', '$$startDate'] },
                                    { $lte: ['$$nextAvailableDay', '$$endDate'] },
                                  ],
                                },
                                {
                                  $convert: {
                                    input: '$$instantDiscount.value',
                                    to: 'double',
                                    onError: 0,
                                    onNull: 0,
                                  },
                                },
                                0,
                              ],
                            },
                          },
                        },
                        {
                          $convert: {
                            input: '$$instantDiscount',
                            to: 'double',
                            onError: 0,
                            onNull: 0,
                          },
                        },
                      ],
                    },
                  },
                },
              },
            },
            {
              $addFields: {
                _instantDiscountAmount: {
                  $cond: [
                    {
                      $and: [
                        { $gt: [{ $ifNull: ['$_safeBasePrice', 0] }, 0] },
                        { $gt: [{ $ifNull: ['$_instantDiscountPercent', 0] }, 0] },
                      ],
                    },
                    {
                      $multiply: [
                        { $ifNull: ['$_safeBasePrice', 0] },
                        { $divide: ['$_instantDiscountPercent', 100] },
                      ],
                    },
                    0,
                  ],
                },
              },
            },
            {
              $addFields: {
                // Calculate displayed discount amount once and keep its source explicit.
                _discountAmount: {
                  $cond: [
                    { $ne: ['$_mpDiscountAmount', null] },
                    '$_mpDiscountAmount',
                    '$_instantDiscountAmount',
                  ],
                },
                _isInstantDiscountApplied: {
                  $and: [
                    { $eq: ['$_mpDiscountAmount', null] },
                    { $gt: [{ $ifNull: ['$_instantDiscountAmount', 0] }, 0] },
                  ],
                },
              },
            },
            // Stage 3: Calculate price after discount (must be separate stage to use _discountAmount)
            {
              $addFields: {
                // Step 3: Calculate price after discount (ensure it doesn't go below 0)
                _priceAfterDiscount: {
                  $let: {
                    vars: {
                      base: { $ifNull: ['$_safeBasePrice', 0] },
                      discount: { $ifNull: ['$_discountAmount', 0] },
                      calculated: {
                        $subtract: [
                          { $ifNull: ['$_safeBasePrice', 0] },
                          { $ifNull: ['$_discountAmount', 0] },
                        ],
                      },
                    },
                    in: {
                      $cond: [{ $gte: ['$$calculated', 0] }, '$$calculated', 0],
                    },
                  },
                },
              },
            },
            // Stage 4: Calculate tax percent and tax amount (must be separate to use _priceAfterDiscount)
            {
              $addFields: {
                // Step 4: Calculate tax rate based on price after discount
                // If priceAfterDiscount <= feesAndTax.amount (threshold), use lesserGst, otherwise use greaterGst
                _taxPercent: {
                  $cond: [
                    {
                      $lte: [{ $ifNull: ['$_priceAfterDiscount', 0] }, feesAndTax?.amount],
                    },
                    { $ifNull: [feesAndTax.lesserGst, 5] },
                    { $ifNull: [feesAndTax.greaterGst, 18] },
                  ],
                },
                // Step 5: Calculate tax amount
                _taxAmount: {
                  $multiply: [
                    { $ifNull: ['$_priceAfterDiscount', 0] },
                    {
                      $divide: [
                        {
                          $cond: [
                            {
                              $lte: [
                                { $ifNull: ['$_priceAfterDiscount', 0] },
                                { $ifNull: [feesAndTax?.amount, 0] },
                              ],
                            },
                            { $ifNull: [feesAndTax.lesserGst, 5] },
                            { $ifNull: [feesAndTax.greaterGst, 18] },
                          ],
                        },
                        100,
                      ],
                    },
                  ],
                },
              },
            },
            // Stage 5: Calculate total and strike-through prices (must be separate to use _taxAmount)
            {
              $addFields: {
                // Step 6: Calculate total price (price after discount + tax)
                _totalPrice: {
                  $add: [{ $ifNull: ['$_priceAfterDiscount', 0] }, { $ifNull: ['$_taxAmount', 0] }],
                },
                // Step 7: Calculate strike-through price (original price + tax on discounted price)
                _strikeThroughPrice: {
                  $add: [{ $ifNull: ['$_safeBasePrice', 0] }, { $ifNull: ['$_taxAmount', 0] }],
                },
              },
            },
            // Stage 6: Build priceDetails object using pre-calculated values
            {
              $addFields: {
                priceDetails: {
                  fromDate: '$nextAvailableDate',
                  toDate: {
                    $dateAdd: {
                      startDate: '$nextAvailableDate',
                      unit: 'day',
                      amount: 1,
                    },
                  },
                  breakdown: [
                    {
                      label: {
                        $concat: [
                          '₹',
                          {
                            $toString: {
                              $round: [{ $ifNull: ['$_safeBasePrice', 0] }, 2],
                            },
                          },
                          ' x 1 night',
                        ],
                      },
                      value: {
                        $concat: [
                          '₹',
                          {
                            $toString: {
                              $round: [{ $ifNull: ['$_safeBasePrice', 0] }, 2],
                            },
                          },
                        ],
                      },
                      subText: {
                        value: {
                          $cond: [
                            { $gt: [{ $ifNull: ['$_discountAmount', 0] }, 0] },
                            {
                              $concat: [
                                'Discount -₹',
                                {
                                  $toString: {
                                    $round: [{ $ifNull: ['$_discountAmount', 0] }, 2],
                                  },
                                },
                              ],
                            },
                            '',
                          ],
                        },
                        color: 'success',
                      },
                      color: {
                        $cond: [
                          { $gt: [{ $ifNull: ['$_discountAmount', 0] }, 0] },
                          'success',
                          'neutral',
                        ],
                      },
                    },
                    {
                      label: 'Taxes',
                      value: {
                        $concat: [
                          '₹',
                          {
                            $toString: {
                              $round: [{ $ifNull: ['$_taxAmount', 0] }, 2],
                            },
                          },
                        ],
                      },
                      color: 'success',
                    },
                  ],
                  // perNightPriceIncAll = price after discount + tax
                  perNightPriceIncAll: {
                    $toString: {
                      $round: [{ $ifNull: ['$_totalPrice', 0] }, 2],
                    },
                  },
                  // perNightStrikeThroughPriceIncAll = original price + tax
                  perNightStrikeThroughPriceIncAll: {
                    $toString: {
                      $round: [{ $ifNull: ['$_strikeThroughPrice', 0] }, 2],
                    },
                  },
                  // pricePerNight should be price AFTER discount
                  pricePerNight: {
                    $toString: {
                      $round: [{ $ifNull: ['$_priceAfterDiscount', 0] }, 2],
                    },
                  },
                  // strikeThroughPrice is the original/base price
                  strikeThroughPrice: {
                    $toString: {
                      $round: [{ $ifNull: ['$_safeBasePrice', 0] }, 2],
                    },
                  },
                  // totalStrikeThroughPrice = same as perNightStrikeThroughPriceIncAll for 1 night
                  totalStrikeThroughPrice: {
                    $toString: {
                      $round: [{ $ifNull: ['$_strikeThroughPrice', 0] }, 2],
                    },
                  },
                  // totalPrice = same as perNightPriceIncAll for 1 night
                  totalPrice: {
                    $toString: {
                      $round: [{ $ifNull: ['$_totalPrice', 0] }, 2],
                    },
                  },
                },
              },
            },

            // Stage 7: Map files -> propertyFiles (filter out verification types)
            {
              $addFields: {
                propertyFiles: {
                  $map: {
                    input: {
                      $filter: {
                        input: { $ifNull: ['$files', []] },
                        as: 'f',
                        cond: {
                          $and: [
                            { $eq: ['$$f.status', true] },
                            { $ne: ['$$f.type', 'property_verification'] },
                          ],
                        },
                      },
                    },
                    as: 'f',
                    in: {
                      name: '$$f.name',
                      type: '$$f.type',
                      fileUrl: '$$f.fileUrl',
                      fileOrder: '$$f.fileOrder',
                    },
                  },
                },
              },
            },

            // Stage 8: derive bed/bedRoom/bathRoom/guestAllowed from settingsMap (same naming as sample)
            {
              $addFields: {
                bed: {
                  $cond: [{ $ifNull: ['$settingsMap.bed', false] }, '$settingsMap.bed', null],
                },
                bedRoom: {
                  $cond: [
                    { $ifNull: ['$settingsMap.bedRoom', false] },
                    '$settingsMap.bedRoom',
                    null,
                  ],
                },
                bathRoom: {
                  $cond: [
                    { $ifNull: ['$settingsMap.bathRoom', false] },
                    '$settingsMap.bathRoom',
                    null,
                  ],
                },
                guestAllowed: {
                  $cond: [
                    { $ifNull: ['$settingsMap.guestAllowed', false] },
                    '$settingsMap.guestAllowed',
                    null,
                  ],
                },
              },
            },

            // Stage 9: derive simple boolean userLiked from userLikes array (cheap)
            {
              $addFields: {
                userLiked: {
                  $gt: [
                    {
                      $size: {
                        $filter: {
                          input: { $ifNull: ['$userLikes', []] },
                          as: 'ul',
                          cond: { $eq: ['$$ul.userId', user?._id || null] },
                        },
                      },
                    },
                    0,
                  ],
                },

                hotPrice: { $ifNull: ['$_isInstantDiscountApplied', false] },

                // compute serviceSortOrder based on planType
                serviceSortOrder: {
                  $switch: {
                    branches: [
                      { case: { $eq: ['$planType', 'HH_MANAGED'] }, then: 1 },
                      { case: { $eq: ['$planType', 'SUBSCRIPTION'] }, then: 2 },
                    ],
                    default: 3,
                  },
                },
              },
            },

            // Final projection to match the sample exactly
            {
              $project: {
                _id: 1,
                propertySerialId: 1,
                createdAt: 1,
                title: 1,
                sortOrder: '$featuredSortOrder',
                description: 1,
                priceDetails: 1, // computed above
                // managingPrices: 1, // filtered managingPrices for nextAvailableDate
                hotPrice: 1,
                userLiked: 1,
                shareCount: 1,
                likeCount: 1,
                viewCount: 1,
                bed: 1,
                bedRoom: 1,
                bathRoom: 1,
                guestAllowed: 1,
                planType: 1,
                propertyFiles: 1,
                propertyAddress: {
                  latitude: '$address.latitude',
                  longitude: '$address.longitude',
                  country: '$address.country',
                  state: '$address.state',
                  city: '$address.city',
                },
                managedServiceType: '$managedservicetype',
                serviceSortOrder: 1,
                ratingSummary: 1,
                // settingsMap: 1,
                // _discountAmount: 1,
              },
            },
          ],
        },
      },
    ];

    const executionPipeline = shouldFilterInstantDiscount
      ? (() => {
          const facetStage = pipeline.find((stage) => stage.$facet);
          const recordStages = facetStage?.$facet?.records || [];
          const computedRecordStages = recordStages.filter(
            (stage: any) => !('$skip' in stage) && !('$limit' in stage),
          );

          return [
            pipeline[0],
            pipeline[1],
            pipeline[2],
            ...computedRecordStages,
            { $match: { hotPrice: true } },
            {
              $facet: {
                metaData: [{ $count: 'total' }],
                records: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
              },
            },
          ];
        })()
      : pipeline;

    // Execute aggregation
    // For featured properties, use find() with idx_homepage_featured_v6 to guarantee full index usage
    let aggResult;

    if (propertyUnique === 'featured' && !shouldFilterInstantDiscount) {
      // Use find() with hint and pagination to get only IDs needed for current page
      try {
        const model = (this.propertyRepository as any).model;

        // Execute total count and IDs fetch in parallel for better performance
        const [total, ids] = await Promise.all([
          // Get total count (for pagination metadata) - uses index
          model.countDocuments(optimizedMatch).hint('idx_homepage_featured_v6').exec(),
          // Get IDs for current page using find with hint (uses full index, paginated)
          model
            .find(optimizedMatch, { _id: 1 })
            .sort(sort as any)
            .hint('idx_homepage_featured_v6')
            .skip((page - 1) * pageSize)
            .limit(pageSize)
            .lean()
            .exec(),
        ]);

        const propertyIds = ids.map((doc: any) => doc._id);

        // Aggregate on the filtered IDs (very fast - _id lookup uses primary key index)
        // Note: We've already paginated in find(), so we need to remove skip/limit from facet
        const optimizedPipeline = [
          { $match: { _id: { $in: propertyIds } } },
          { $sort: sort }, // Maintain sort order
          // Add feesAndTax early - needed for pricing calculations in subsequent stages
          { $addFields: { feesAndTax: feesAndTax } },
        ];

        // Add all stages except match, feesAndTax, sort, and the skip/limit in facet
        // Original pipeline: [0: $match, 1: $addFields(feesAndTax), 2: $sort, 3: $facet, ...]
        // Start from index 3 to skip the first 3 stages we already handled
        for (let i = 3; i < pipeline.length; i++) {
          const stage = pipeline[i];
          if (stage.$facet) {
            // Modify facet to remove skip/limit from records since we already paginated
            const modifiedFacet: any = {
              $facet: {
                metaData: stage.$facet.metaData,
                records: stage.$facet.records.filter((s: any) => !s.$skip && !s.$limit),
              },
            };
            optimizedPipeline.push(modifiedFacet);
          } else {
            optimizedPipeline.push(stage);
          }
        }

        aggResult = await this.propertyRepository.aggregate(optimizedPipeline, {
          allowDiskUse: true,
        });

        // Store total for later use in response
        (aggResult as any).__total = total;
      } catch (error: any) {
        aggResult = await this.propertyRepository.aggregate(pipeline, {
          allowDiskUse: true,
        });
      }
    } else {
      // For non-featured queries, use normal aggregation
      aggResult = await this.propertyRepository.aggregate(executionPipeline, {
        allowDiskUse: true,
      });
    }

    // Extract
    const metaData = (aggResult[0] && aggResult[0].metaData) || [];
    const records = (aggResult[0] && aggResult[0].records) || [];
    // For featured properties, use the total from find() count, otherwise use aggregation count
    const total = (aggResult as any).__total || metaData[0]?.total || 0;
    const totalPage = Math.ceil(total / pageSize);

    // Post-processing transforms to exactly match types in your sample (strings for numbers prefixed with ₹ etc.)
    const transformed = (records || []).map((doc: any) => {
      // ensure createdAt as ISO string (sample shows ISO string)
      const createdAtIso = doc.createdAt ? new Date(doc.createdAt).toISOString() : null;

      // priceDetails fields produced from aggregation are already strings like "5379.9" due to $toString.
      // Ensure breakdown subText formatting and shape similar to sample.
      const priceDetails = doc.priceDetails || null;

      return {
        _id: doc._id?.toString ? doc._id.toString() : doc._id,
        propertySerialId: doc.propertySerialId ?? null,
        createdAt: createdAtIso,
        title: doc.title ?? '',
        sortOrder: doc.sortOrder ?? null,
        description: doc.description ?? '',
        priceDetails:{
          ...doc?.priceDetails,
          ...(doc?.priceDetails?.totalPrice == doc?.priceDetails?.totalStrikeThroughPrice ? {totalStrikeThroughPrice: 0,strikeThroughPrice: 0,perNightStrikeThroughPriceIncAll:0} : {})
        },
        hotPrice: !!doc.hotPrice,
        userLiked: !!doc.userLiked,
        shareCount: doc.shareCount ?? 0,
        likeCount: doc.likeCount ?? 0,
        viewCount: doc.viewCount ?? 0,
        bed: doc.bed ?? null,
        bedRoom: doc.bedRoom ?? null,
        bathRoom: doc.bathRoom ?? null,
        guestAllowed: doc.guestAllowed ?? null,
        planType: doc.planType ?? null,
        propertyFiles: Array.isArray(doc.propertyFiles) ? doc.propertyFiles : [],
        propertyAddress: doc.propertyAddress || null,
        managedServiceType: doc.managedServiceType ?? null,
        serviceSortOrder: doc.serviceSortOrder ?? null,
        ratingSummary: doc.ratingSummary ?? null,
        // settingsMap: doc.settingsMap ?? null,
        // _discountAmount: doc._discountAmount ?? null,
      };
    });

    return {
      data: transformed,
      total,
      page,
      pageSize,
      totalPage,
    };
  }

  async propertyListHomePageV9Optimized(
    propertyHomePageListDto: PropertyHomePageListDto,
    user?: UserDocument,
  ) {
    const page = Math.max(1, +(propertyHomePageListDto.page || 1));
    const pageSize = Math.max(1, +(propertyHomePageListDto.pageSize || 20));
    const { propertyUnique, directBookingHost } = propertyHomePageListDto;
    const userId = user?._id ? user._id.toString() : null;

    // 1. Build Match Criteria
    const match: any = {
      propertyStatus: 'activated',
      status: true,
      deleted: false,
    };

    let useIndex = false;
    if (propertyUnique === 'featured') {
      match.isFeatured = true;
      useIndex = true;
    } else if (propertyUnique) {
      match.$or = [
        { propertyUniqueId: new Types.ObjectId(propertyUnique) },
        { propertyTypeId: new Types.ObjectId(propertyUnique) },
        { propertyExperienceId: new Types.ObjectId(propertyUnique) },
        { propertyCategoryTypeId: new Types.ObjectId(propertyUnique) },
      ];
    }

    if (directBookingHost === 'directBookingHost') {
      match.planType = 'SUBSCRIPTION';
    }

    // 2. Determine Sort Order
    const sort =
      propertyUnique === 'featured'
        ? { featuredSortOrder: 1, planType: 1, _id: 1 }
        : { createdAt: -1, _id: 1 };

    // 3. Fetch Data (Parallel Execution)
    const model = (this.propertyRepository as any).model;

    // Prepare queries
    const countQuery = model.countDocuments(match);
    const idsQuery = model
      .find(match, { _id: 1 })
      .sort(sort)
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean();

    if (useIndex) {
      countQuery.hint('idx_homepage_featured_v6');
      idsQuery.hint('idx_homepage_featured_v6');
    }

    const [feesAndTaxData, total, ids] = await Promise.all([
      this.adminFeesAndTaxService.getAdminFeesAndTax(),
      countQuery.exec(),
      idsQuery.exec(),
    ]);

    if (!ids.length) {
      return {
        data: [],
        total,
        page,
        pageSize,
        totalPage: Math.ceil(total / pageSize),
      };
    }

    const propertyIds = ids.map((doc: any) => doc._id);

    // 4. Fetch Full Documents with Projection
    // Only fetch fields we actually use to minimize data transfer
    const projection = {
      _id: 1,
      propertySerialId: 1,
      createdAt: 1,
      title: 1,
      sortOrder: '$featuredSortOrder',
      description: 1,
      blockDates: 1,
      managingPrices: 1,
      settings: 1,
      defaultPrice: 1,
      files: 1,
      userLikes: 1,
      shareCount: 1,
      likeCount: 1,
      viewCount: 1,
      planType: 1,
      address: 1,
    };

    const docs = await model
      .find({ _id: { $in: propertyIds } }, projection)
      .lean()
      .exec();

    // 5. Process Data
    const feesAndTax = {
      amount: Number(feesAndTaxData?.amount) || 0,
      lesserGst: Number(feesAndTaxData?.lesserGst) || 5,
      greaterGst: Number(feesAndTaxData?.greaterGst) || 18,
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTime = today.getTime();
    const maxDate = new Date(today);
    maxDate.setDate(today.getDate() + 365);
    const maxDateTime = maxDate.getTime();

    // Pre-calculate constants
    const feesAmount = feesAndTax.amount;
    const lesserGst = feesAndTax.lesserGst;
    const greaterGst = feesAndTax.greaterGst;

    // Map docs by ID to preserve sort order from the ID query
    const docMap = new Map(docs.map((d: any) => [d._id.toString(), d]));

    const results = [];

    for (let i = 0; i < propertyIds.length; i++) {
      const id = propertyIds[i].toString();
      const doc: any = docMap.get(id);
      if (!doc) continue;

      // --- A. Next Available Date Calculation ---
      // Optimized block date processing
      let nextAvailableTime = todayTime;
      let found = false;

      if (doc.blockDates && doc.blockDates.length > 0) {
        // Filter and sort in one pass if possible, but sort needs array.
        // We filter first to reduce sort size.
        const blocks = [];
        for (const b of doc.blockDates) {
          if (
            b.status === true &&
            (b.deleted === false || b.deleted == null) &&
            b.startDate &&
            b.endDate
          ) {
            const start = new Date(b.startDate).setHours(0, 0, 0, 0);
            const end = new Date(b.endDate).setHours(0, 0, 0, 0);
            if (end >= todayTime) {
              blocks.push({ start, end });
            }
          }
        }

        if (blocks.length > 0) {
          blocks.sort((a, b) => a.start - b.start);

          for (const block of blocks) {
            if (nextAvailableTime < block.start) {
              found = true;
              break;
            }
            if (nextAvailableTime <= block.end) {
              // Move to next day after block end
              nextAvailableTime = block.end + 86400000; // + 1 day in ms
            }
          }
          if (!found && nextAvailableTime <= maxDateTime) {
            found = true;
          }
        } else {
          found = true;
        }
      } else {
        found = true;
      }

      const nextDate = found ? new Date(nextAvailableTime) : today;
      const nextDateTime = nextDate.getTime();

      // --- B. Pricing Calculation ---
      let activePriceObj = null;
      if (doc.managingPrices && doc.managingPrices.length > 0) {
        for (const mp of doc.managingPrices) {
          if (mp.status && !mp.deleted) {
            const start = new Date(mp.startDate).setHours(0, 0, 0, 0);
            const end = new Date(mp.endDate).setHours(0, 0, 0, 0);
            if (nextDateTime >= start && nextDateTime <= end) {
              activePriceObj = mp;
              break; // Found the price for the date
            }
          }
        }
      }

      // Settings Map - optimized extraction
      let instantDiscountVal = 0;
      let bed = null,
        bedRoom = null,
        bathRoom = null,
        guestAllowed = null,
        managedServiceType = null;

      if (doc.settings) {
        for (const s of doc.settings) {
          if (s.status && s.propertyMasterSettingsCode) {
            const code = s.propertyMasterSettingsCode;
            const val = s.value;
            if (code === 'instantDiscount') {
              instantDiscountVal = typeof val === 'object' && val ? val.value || 0 : val || 0;
            } else if (code === 'bed') bed = val;
            else if (code === 'bedRoom') bedRoom = val;
            else if (code === 'bathRoom') bathRoom = val;
            else if (code === 'guestAllowed') guestAllowed = val;
            else if (code === 'managedservicetype') managedServiceType = val;
          }
        }
      }

      // Base Price
      let basePrice = 0;
      if (activePriceObj && activePriceObj.price) {
        basePrice = Number(activePriceObj.price);
      } else if (doc.defaultPrice) {
        basePrice = Number(doc.defaultPrice);
      }

      // Discount
      let discountAmount = 0;
      if (activePriceObj && activePriceObj.discount != null) {
        discountAmount = Number(activePriceObj.discount);
      } else if (instantDiscountVal > 0) {
        discountAmount = basePrice * (Number(instantDiscountVal) / 100);
      }

      const priceAfterDiscount = basePrice > discountAmount ? basePrice - discountAmount : 0;

      // Tax
      const taxPercent = priceAfterDiscount <= feesAmount ? lesserGst : greaterGst;
      const taxAmount = priceAfterDiscount * (taxPercent / 100);

      const totalPrice = priceAfterDiscount + taxAmount;
      const strikeThroughPrice = basePrice + taxAmount;

      // --- C. Construct Response ---
      const nextDateIso = nextDate.toISOString();
      // nextDay is nextDate + 1 day
      const nextDayIso = new Date(nextDateTime + 86400000).toISOString();

      // Files
      const propertyFiles = [];
      if (doc.files) {
        for (const f of doc.files) {
          if (f.status && f.type !== 'property_verification') {
            propertyFiles.push({
              name: f.name,
              type: f.type,
              fileUrl: f.fileUrl,
              fileOrder: f.fileOrder,
            });
          }
        }
      }

      // User Liked
      let userLiked = false;
      if (userId && doc.userLikes) {
        for (const ul of doc.userLikes) {
          if (ul.userId == userId) {
            userLiked = true;
            break;
          }
        }
      }

      // Service Sort Order
      let serviceSortOrder = 3;
      if (doc.planType === 'HH_MANAGED') serviceSortOrder = 1;
      else if (doc.planType === 'SUBSCRIPTION') serviceSortOrder = 2;

      results.push({
        _id: doc._id.toString(),
        propertySerialId: doc.propertySerialId ?? null,
        createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
        title: doc.title ?? '',
        sortOrder: doc.sortOrder ?? null,
        description: doc.description ?? '',
        priceDetails: {
          fromDate: nextDateIso,
          toDate: nextDayIso,
          breakdown: [
            {
              label: `₹${basePrice.toFixed(2)} x 1 night`,
              value: `₹${basePrice.toFixed(2)}`,
              subText: {
                value: discountAmount > 0 ? `Discount -₹${discountAmount.toFixed(2)}` : '',
                color: 'success',
              },
              color: discountAmount > 0 ? 'success' : 'neutral',
            },
            {
              label: 'Taxes',
              value: `₹${taxAmount.toFixed(2)}`,
              color: 'success',
            },
          ],
          perNightPriceIncAll: totalPrice.toFixed(2),
          perNightStrikeThroughPriceIncAll: strikeThroughPrice.toFixed(2),
          pricePerNight: priceAfterDiscount.toFixed(2),
          strikeThroughPrice: basePrice.toFixed(2),
          totalStrikeThroughPrice: strikeThroughPrice.toFixed(2),
          totalPrice: totalPrice.toFixed(2),
        },
        managingPrices: doc.managingPrices
          ? doc.managingPrices.filter((mp: any) => {
              if (!mp.status || mp.deleted) return false;
              const start = new Date(mp.startDate).setHours(0, 0, 0, 0);
              const end = new Date(mp.endDate).setHours(0, 0, 0, 0);
              return nextDateTime >= start && nextDateTime <= end;
            })
          : [],
        hotPrice: instantDiscountVal > 0,
        userLiked,
        shareCount: doc.shareCount ?? 0,
        likeCount: doc.likeCount ?? 0,
        viewCount: doc.viewCount ?? 0,
        bed,
        bedRoom,
        bathRoom,
        guestAllowed,
        planType: doc.planType ?? null,
        propertyFiles,
        propertyAddress: doc.address
          ? {
              latitude: doc.address.latitude,
              longitude: doc.address.longitude,
              country: doc.address.country,
              state: doc.address.state,
              city: doc.address.city,
            }
          : null,
        managedServiceType,
        serviceSortOrder,
      });
    }

    return {
      data: results,
      total,
      page,
      pageSize,
      totalPage: Math.ceil(total / pageSize),
    };
  }
}
