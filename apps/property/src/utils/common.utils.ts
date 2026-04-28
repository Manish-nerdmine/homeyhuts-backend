import dayjs from 'dayjs';
import { PipelineStage } from 'mongoose';
import * as ical from 'node-ical';

export const checkValueUndefined = function removeNull(obj: any) {
  return Object.fromEntries(
    Object.entries(obj)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      .filter(([_, value]) => value !== undefined)
      .map(([key, value]) => [key, value === Object(value) ? removeNull(value) : value]),
  );
};

export const changeStringValueToInteger = function processInstantDiscountValue(value) {
  if (value == null || value === undefined || value === '') {
    return '';
  } else {
    return parseInt(value.toString().replace('%', ''), 10);
  }
};

export const checkArrayValue = function arraysHaveSameValues(arr1, arr2) {
  if (arr1.length !== arr2.length) {
    return false; // Arrays have different lengths, so they can't have the same values
  }

  const sortedArr1 = arr1.slice().sort();
  const sortedArr2 = arr2.slice().sort();

  for (let i = 0; i < sortedArr1.length; i++) {
    if (sortedArr1[i] !== sortedArr2[i]) {
      return false; // The arrays have different values
    }
  }
  return true; // The arrays have the same values
};

export const addDays = (date: Date, days: number) => {
  const d = new Date(date.valueOf());
  d.setDate(d.getDate() + days);
  return d;
};

export function getDates(startDate: Date, stopDate: Date) {
  const dateArray = [];
  let currentDate = startDate;
  while (currentDate <= stopDate) {
    dateArray.push(new Date(currentDate));
    currentDate = addDays(currentDate, 1);
  }
  return dateArray;
}

export const formatDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

export const getBoundaryData = (coordinates: Array<Array<number>>) => {
  const latitudes = coordinates.map((coord) => coord[1]);
  const longitudes = coordinates.map((coord) => coord[0]);

  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);

  return {
    boundingBox: [
      [minLng, minLat],
      [maxLng, maxLat],
    ],
    bounds: {
      swLat: minLat,
      swLng: minLng,
      neLat: maxLat,
      neLng: maxLng,
    },
  };
};

function toRadians(deg) {
  return deg * (Math.PI / 180);
}

function radToDeg(rad) {
  return rad * (180 / Math.PI);
}

export function degToRad(deg) {
  return deg * (Math.PI / 180);
}

export function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371; // Earth's radius in kilometers
  const dLat = degToRad(lat2 - lat1);
  const dLng = degToRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(degToRad(lat1)) * Math.cos(degToRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // Distance in kilometers
}

export const getFormatBoundRes = ({ swLat, swLng, neLat, neLng }) => ({
  boundingBox: [
    [swLng, swLat],
    [neLng, neLat],
  ],
  bounds: {
    swLat,
    swLng,
    neLat,
    neLng,
  },
});

export function getBoundFromDis(centerLat, centerLng, distance, propertySearchDto) {
  let { swLat, swLng, neLat, neLng } = propertySearchDto;

  if (!!distance) {
    const earthRadius = 6371; // Radius of the Earth in km
    const latDistance = (distance * 1.8) / earthRadius;
    const lngDistance = (distance * 1.8) / (earthRadius * Math.cos(toRadians(centerLat)));

    swLat = centerLat - radToDeg(latDistance);
    swLng = centerLng - radToDeg(lngDistance);

    neLat = centerLat + radToDeg(latDistance);
    neLng = centerLng + radToDeg(lngDistance);
  }

  return getFormatBoundRes({ swLat, swLng, neLat, neLng });
}

export const addPricePipeline = (
  data: { checkIn?: string; checkOut?: string; promoDisPercent?: number; b2bPrice?: number },
  from: 'search' | 'info',
) => {
  const pipeline: PipelineStage[] = [];
  const hasCheckInOutDate = !!data.checkIn && !!data.checkOut;

  pipeline.push({
    $addFields: {
      checkIn: '',
      checkOut: '',
      noOfNights: 1,
      dateRange: [],
      extraGuestFeePerNight: {
        $multiply: [
          { $ifNull: ['$extraGuestFee.value.amount', 0] },
          {
            $max: [
              {
                $subtract: [
                  { $min: ['$guestAllowed.value', '$guest'] },
                  { $min: ['$extraGuestFee.value.count', '$guestAllowed.value'] },
                ],
              },
              0,
            ],
          },
        ],
      },
    },
  });

  if (hasCheckInOutDate) {
    const checkInDate = new Date(data.checkIn);
    const checkOutDate = new Date(data.checkOut);

    pipeline.push({
      $set: {
        checkIn: checkInDate,
        checkOut: checkOutDate,
      },
    });

    // checkOutDate.setDate(checkOutDate.getDate() - 1);

    if (from === 'search') {
      pipeline.push({
        $addFields: {
          propAvailStatus: {
            $map: {
              input: '$propertyBlockDates',
              as: 'block',
              in: {
                $or: [
                  {
                    $and: [
                      {
                        $lt: [
                          {
                            $toDate: {
                              $dateToString: {
                                format: '%Y-%m-%d',
                                date: '$$block.startDate',
                              },
                            },
                          },
                          checkOutDate,
                        ],
                      },
                      {
                        $gt: [
                          {
                            $toDate: {
                              $dateToString: {
                                format: '%Y-%m-%d',
                                date: '$$block.endDate',
                              },
                            },
                          },
                          checkInDate,
                        ],
                      },
                    ],
                  },
                  {
                    $and: [
                      {
                        $lt: [
                          {
                            $toDate: {
                              $dateToString: {
                                format: '%Y-%m-%d',
                                date: '$$block.startDate',
                              },
                            },
                          },
                          checkOutDate,
                        ],
                      },
                      {
                        $gte: [
                          {
                            $toDate: {
                              $dateToString: {
                                format: '%Y-%m-%d',
                                date: '$$block.startDate',
                              },
                            },
                          },
                          checkInDate,
                        ],
                      },
                    ],
                  },
                  {
                    $and: [
                      {
                        $lte: [
                          {
                            $toDate: {
                              $dateToString: {
                                format: '%Y-%m-%d',
                                date: '$$block.endDate',
                              },
                            },
                          },
                          checkOutDate,
                        ],
                      },
                      {
                        $gt: [
                          {
                            $toDate: {
                              $dateToString: {
                                format: '%Y-%m-%d',
                                date: '$$block.endDate',
                              },
                            },
                          },
                          checkInDate,
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          },
        },
      });

      pipeline.push({
        $match: {
          $expr: {
            $cond: {
              if: { $eq: [{ $size: '$propAvailStatus' }, 0] },
              then: true,
              else: {
                $not: {
                  $anyElementTrue: '$propAvailStatus',
                },
              },
            },
          },
        },
      });
    }
  } else {
    pipeline.push({
      $lookup: {
        from: 'propertyblockdatedocuments',
        foreignField: 'propertyId',
        localField: 'propertyDetails._id',
        as: 'processBlockDate',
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
            },
          },
          {
            $addFields: {
              dRange: {
                $range: [0, 1, 1],
              },
            },
          },
          {
            $addFields: {
              result: {
                $map: {
                  input: '$dRange',
                  in: {
                    $toDate: {
                      $dateToString: {
                        format: '%Y-%m-%d',
                        date: {
                          $toDate: {
                            $add: [
                              {
                                $toDate: '$startDate',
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
          {
            $unwind: {
              path: '$result',
            },
          },
          {
            $group: {
              _id: null,
              list: {
                $push: '$result',
              },
            },
          },
          {
            $set: {
              list: {
                $filter: {
                  input: '$list',
                  cond: {
                    $gte: [
                      '$$this',
                      {
                        $dateToString: {
                          format: '%Y-%m-%d',
                          date: {
                            $toDate: new Date(),
                          },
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
              list: {
                $sortArray: {
                  input: '$list',
                  sortBy: 1,
                },
              },
            },
          },
          {
            $addFields: {
              nextAvailableDate: {
                $reduce: {
                  input: '$list',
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
          {
            $unset: ['_id', 'list'],
          },
        ],
      },
    });

    pipeline.push({
      $addFields: {
        processBlockDateArrayEl: { $arrayElemAt: ['$processBlockDate', 0] },
        extraGuestFeePerNight: {
          $multiply: [
            { $ifNull: ['$extraGuestFee.value.amount', 0] },
            {
              $max: [
                {
                  $subtract: [
                    { $min: ['$guestAllowed.value', '$guest'] },
                    { $min: ['$extraGuestFee.value.count', '$guestAllowed.value'] },
                  ],
                },
                0,
              ],
            },
          ],
        },
      },
    });

    pipeline.push({
      $addFields: {
        nextAvailDate: {
          $toDate: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: {
                $toDate: {
                  $ifNull: ['$processBlockDateArrayEl.nextAvailableDate', new Date()],
                },
              },
            },
          },
        },
      },
    });

    pipeline.push({
      $set: {
        checkIn: '$nextAvailDate',
        checkOut: {
          $dateAdd: {
            startDate: {
              $toDate: '$nextAvailDate',
            },
            unit: 'day',
            amount: 1,
          },
        },
      },
    });
  }

  pipeline.push({
    $set: {
      dateRange: {
        $map: {
          input: {
            $range: [
              0,
              {
                $round: [
                  {
                    $max: [
                      {
                        $ifNull: [
                          {
                            $add: [
                              {
                                $divide: [
                                  {
                                    $subtract: [
                                      {
                                        $toDate: '$checkOut',
                                      },
                                      {
                                        $toDate: '$checkIn',
                                      },
                                    ],
                                  },
                                  {
                                    $multiply: [24, 60, 60, 1000],
                                  },
                                ],
                              },
                              0,
                            ],
                          },
                          1,
                        ],
                      },
                      1,
                    ],
                  },
                  0,
                ],
              },
              1,
            ],
          },
          in: {
            $add: [
              {
                $toDate: '$checkIn',
              },
              {
                $multiply: ['$$this', 24, 60, 60, 1000],
              },
            ],
          },
        },
      },
    },
  });

  pipeline.push({
    $set: {
      noOfNights: { $size: '$dateRange' },
    },
  });

  pipeline.push({
    $lookup: {
      from: 'propertymanagingpricedocuments',
      localField: 'propertyDetails._id',
      foreignField: 'propertyId',
      let: { checkIn: { $toDate: '$checkIn' }, checkOut: { $toDate: '$checkOut' } },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [
                // Range overlap check: startDate < checkOut AND endDate > checkIn
                {
                  $lt: [{ $toDate: '$startDate' }, '$$checkOut'],
                },
                {
                  $gt: [{ $toDate: '$endDate' }, '$$checkIn'],
                },
                {
                  $eq: ['$status', true],
                },
                {
                  $ne: ['$deleted', true],
                },
              ],
            },
          },
        },
      ],
      as: 'priceList',
    },
  });

  const priceCalcQuery = {
    $add: [
      {
        $ifNull: [
          {
            $let: {
              vars: {
                matchPrice: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: '$priceList',
                        as: 'priceItem',
                        cond: {
                          // Check if date falls within the range [startDate, endDate)
                          $and: [
                            { $gte: ['$$date', '$$priceItem.startDate'] },
                            { $lt: ['$$date', '$$priceItem.endDate'] },
                          ],
                        },
                      },
                    },
                    0,
                  ],
                },
              },
              in: '$$matchPrice.price',
            },
          },
          {
            $toDouble: '$propertyDetails.defaultPrice',
          },
        ],
      },
      '$extraGuestFeePerNight',
    ],
  };

  const priceQuery = {
    $cond: {
      if: {
        $gte: ['$extraGuestFee.value.maxPrice', 1],
      },
      then: { $min: ['$extraGuestFee.value.maxPrice', priceCalcQuery] },
      else: priceCalcQuery,
    },
  };

  const weekDisQuery = {
    $cond: {
      if: {
        $gte: ['$noOfNights', 88],
      },
      then: {
        $ifNull: [
          '$threeOrMoreDiscount.value',
          '$monthlyDiscount.value',
          '$weeklyDiscount.value',
          0,
        ],
      },
      else: {
        $cond: {
          if: { $gte: ['$noOfNights', 28] },
          then: {
            $ifNull: ['$monthlyDiscount.value', '$weeklyDiscount.value', 0],
          },
          else: {
            $cond: {
              if: { $gte: ['$noOfNights', 5] },
              then: {
                $ifNull: ['$weeklyDiscount.value', 0],
              },
              else: 0,
            },
          },
        },
      },
    },
  };

  const instantDisQuery = {
    $cond: {
      if: {
        $and: [
          {
            $gte: [
              '$$date',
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
              '$$date',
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
      then: '$instantDiscount.value',
      else: 0,
    },
  };

  const discountQuery = {
    $min: [
      {
        $sum: [
          { $sum: [weekDisQuery, instantDisQuery] }, // Sum of weekDisQuery and instantDisQuery
          Number(data?.b2bPrice) || 0, // Add b2bPrice, default to 0 if undefined
        ],
      },
      100, // Ensure the result does not exceed 100
    ],
  };

  pipeline.push({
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
 
      dateWisePriceWithoutDiscount: {
        $map: {
          input: '$dateRange',
          as: 'date',
          in: {
            price: {
              $toInt: {
                $round: [priceQuery, 2],
              },
            },
            date: '$$date',
          },
        },
      },
      dateWisePriceWithDiscount: {
        $map: {
          input: '$dateRange',
          as: 'date',
          in: {
            price: {
              $toInt: {
                $round: [
                  {
                    $subtract: [
                      priceQuery,
                      { $multiply: [priceQuery, { $divide: [discountQuery, 100] }] },
                    ],
                  },
                  2,
                ],
              },
            },
            date: '$$date',
          },
        },
      },
    },
  });

  pipeline.push({
    $addFields: {
      dateWisePrice: {
        $cond: {
          if: { $gt: [data.promoDisPercent, 0] },
          then: {
            $map: {
              input: '$dateWisePriceWithDiscount',
              as: 'd',
              in: {
                price: {
                  $toInt: {
                    $round: [
                      {
                        $subtract: [
                          '$$d.price',
                          data.promoDisPercent
                            ? { $multiply: ['$$d.price', { $divide: [data.promoDisPercent, 100] }] }
                            : 0,
                        ],
                      },
                      2,
                    ],
                  },
                },
                date: '$$d.date',
              },
            },
          },
          else: '$dateWisePriceWithDiscount',
        },
      },
      avgPriceBeforeDiscount: {
        $avg: '$dateWisePriceWithoutDiscount.price',
      },
      avgPriceAfterDiscount: {
        $max: [
          {
            $round: [
              {
                $avg: {
                  $map: {
                    input: '$dateWisePriceWithDiscount',
                    as: 'value',
                    in: '$$value.price',
                  },
                },
              },
            ],
          },
          0,
        ],
      },
    },
  });

  pipeline.push({
    $addFields: {
      discountPercent: {
        $ifNull: [
          {
            $subtract: [
              100,
              {
                $multiply: [
                  {
                    $cond: {
                      if: { $eq: ['$avgPriceBeforeDiscount', 0] },
                      then: 0,
                      else: { $divide: ['$avgPriceAfterDiscount', '$avgPriceBeforeDiscount'] }
                    }
                  },
                  100,
                ],
              },
            ],
          },
          0,
        ],
      },
      priceForAllNightsAfterDiscount: {
        $toInt: {
          $floor: { $multiply: ['$avgPriceAfterDiscount', '$noOfNights'] },
        },
      },
      priceForAllNightsBeforeDiscount: {
        $toInt: {
          $floor: { $multiply: ['$avgPriceBeforeDiscount', '$noOfNights'] },
        },
      },
    },
  });

  const promoQuery = {};
  if (data.promoDisPercent) {
    promoQuery['promoPercent'] = data.promoDisPercent;
    promoQuery['promoAmount'] = {
      $round: [
        {
          $subtract: [
            { $sum: '$dateWisePriceWithDiscount.price' },
            { $sum: '$dateWisePrice.price' },
          ],
        },
        2,
      ],
    };

    pipeline.push({
      $addFields: {
        ...promoQuery,
      },
    });
  }

  const b2bPriceQuery = {};
  if (data.b2bPrice) {
    b2bPriceQuery['b2bPricePercent'] = data.b2bPrice;
    b2bPriceQuery['b2bPriceAmount'] = {
      $round: [
        {
          $multiply: ['$priceForAllNightsAfterDiscount', data.b2bPrice / 100],
        },
        2,
      ],
    };

    pipeline.push({
      $addFields: {
        ...b2bPriceQuery,
      },
    });
  }

  pipeline.push({
    $addFields: {
      priceForAllNightsAfterPromo: {
        $subtract: ['$priceForAllNightsAfterDiscount', { $ifNull: ['$promoAmount', 0] }],
      },
    },
  });

  pipeline.push({
    $addFields: {
      priceForAllNightsAfterb2bPrice: {
        $add: ['$priceForAllNightsAfterPromo', { $ifNull: ['$b2bPriceAmount', 0] }],
      },
    },
  });

  pipeline.push({
    $addFields: {
      taxSubTotal: {
        $add: [
          '$priceForAllNightsAfterPromo',
          // { $ifNull: [{ $toInt: '$cleaningFee.value' }, 0] }
        ],
      },
      // guestServiceFeeExclTax: {
      //   $round: [
      //     {
      //       $multiply: [
      //         '$priceForAllNightsAfterPromo',
      //         { $divide: [{ $ifNull: ['$feesAndTax.serviceFeesPercentage', 0] }, 100] },
      //       ],
      //     },
      //     2,
      //   ],
      // },
    },
  });

  // pipeline.push({
  //   $addFields: {
  //     guestServiceFeeTax: {
  //       $round: [
  //         {
  //           $multiply: ['$guestServiceFeeExclTax', 0.18],
  //         },
  //         2,
  //       ],
  //     },
  //   },
  // });

  pipeline.push({
    $addFields: {
      // guestServiceFee: {
      //   $add: ['$guestServiceFeeExclTax', '$guestServiceFeeTax'],
      // },
      gstTax: {
        $cond: {
          if: {
            $lte: ['$avgPriceAfterDiscount', '$feesAndTax.amount'],
          },
          then: '$feesAndTax.lesserGst',
          else: '$feesAndTax.greaterGst',
        },
      },
      otherTax: {
        $toInt: {
          $replaceAll: {
            input: {
              $toString: {
                $ifNull: ['$additionalTax.value', '0'],
              },
            },
            find: '%',
            replacement: '',
          },
        },
      },
    },
  });

  pipeline.push({
    $addFields: {
      taxPercent: {
        $sum: ['$gstTax', '$otherTax'],
      },
      gstTaxValue: {
        $multiply: ['$taxSubTotal', { $divide: ['$gstTax', 100] }],
      },
      otherTaxValue: {
        $multiply: ['$taxSubTotal', { $divide: ['$otherTax', 100] }],
      },
    },
  });

  pipeline.push({
    $addFields: {
      taxValue: {
        $add: ['$gstTaxValue', '$otherTaxValue'],
      },
    },
  });

  pipeline.push({
    $addFields: {
      priceWithTax: {
        $add: ['$taxSubTotal', '$taxValue'],
      },
    },
  });

  pipeline.push({
    $addFields: {
      totalPrice: {
        $add: [
          '$priceWithTax',
          // '$guestServiceFee'
        ],
      },
      discount: {
        $subtract: ['$priceForAllNightsBeforeDiscount', '$priceForAllNightsAfterDiscount'],
      },
    },
  });

  pipeline.push({
    $addFields: {
      strikeThroughtPrice: {
        $cond: {
          if: { $gt: ['$discount', 0] },
          then: '$avgPriceBeforeDiscount',
          else: 0,
        },
      },
      totalStrikeThroughPrice: {
        $cond: {
          if: { $or: [{ $gt: ['$discount', 0] }, { $gt: ['$promoAmount', 0] }] },
          then: {
            $add: ['$totalPrice', { $ifNull: ['$discount', 0] }, { $ifNull: ['$promoAmount', 0] }],
          },
          else: 0,
        },
      },
      hotPrice: {
        $cond: {
          if: {
            $gte: ['$discountPercent', 10],
          },
          then: true,
          else: false,
        },
      },
    },
  });

  const discountSubText = {
    value: {
      $cond: {
        if: { $gt: ['$discount', 0] },
        then: { $concat: ['Discount -₹', { $toString: { $round: ['$discount', 2] } }] },
        else: null,
      },
    },
    color: 'success',
  };

  const priceBreakdown = [
    {
      label: {
        $concat: [
          '₹',
          { $toString: '$avgPriceAfterDiscount' },
          ' x ',
          { $toString: '$noOfNights' },
          {
            $cond: {
              if: {
                $gt: ['$noOfNights', 1],
              },
              then: ' nights',
              else: ' night',
            },
          },
        ],
      },
      value: {
        $cond: {
          if: { $or: [{ $eq: ['$avgPriceAfterDiscount', 0] }] },
          then: null,
          else: {
            $concat: ['₹', { $toString: { $round: ['$priceForAllNightsAfterDiscount', 2] } }],
          },
        },
      },
      subText: discountSubText,
    },
    {
      label: `Promo code applied`,
      value: {
        $cond: {
          if: { $gt: ['$promoAmount', 0] },
          then: { $concat: ['-₹', { $toString: { $round: ['$promoAmount', 2] } }] },
          else: null,
        },
      },
      color: 'success',
    },
    // {
    //   label: `Cleaning fees`,
    //   value: {
    //     $cond: {
    //       if: { $gt: [{ $toInt: '$cleaningFee.value' }, 0] },
    //       then: { $concat: ['₹', { $toString: { $round: ['$cleaningFee.value', 2] } }] },
    //       else: 0,
    //     },
    //   },
    // },
    {
      label: `Taxes`,
      value: {
        $cond: {
          if: { $gt: ['$taxValue', 0] },
          then: { $concat: ['₹', { $toString: { $round: ['$taxValue', 2] } }] },
          else: null,
        },
      },
    },
    // {
    //   label: `Service fees`,
    //   value: {
    //     $cond: {
    //       if: { $gt: ['$guestServiceFee', 0] },
    //       then: { $concat: ['₹', { $toString: { $round: ['$guestServiceFee', 2] } }] },
    //       else: null,
    //     },
    //   },
    // },
  ];

  pipeline.push({
    $addFields: {
      priceDetails: {
        test: '$test',
        priceForAllNightsBeforeDiscount: '$priceForAllNightsBeforeDiscount',
        priceForAllNightsAfterDiscount: '$priceForAllNightsAfterDiscount',
        priceForAllNightsAfterPromo: '$priceForAllNightsAfterPromo',
        totalTaxAmount: { $round: ['$taxValue', 2] },
        totalTaxPercent: '$taxPercent',
        b2bPricePercentage: { $round: ['$b2bPricePercent', 2] },
        discountPercent: { $round: ['$discountPercent', 2] },
        discountAmount: { $round: ['$discount', 2] },
        promoPercent: { $round: ['$promoPercent', 2] },
        promoAmount: { $round: ['$promoAmount', 2] },
        b2bPriceAmount: { $round: ['$b2bPriceAmount', 2] },
        gstPercent: { $round: ['$gstTax', 2] },
        gstAmount: { $round: ['$gstTaxValue', 2] },
        noOfNights: '$noOfNights',
        // cleaningFee: { $round: ['$cleaningFee.value', 2] },
        // serviceFee: { $round: ['$guestServiceFee', 2] },
        fromDate: '$checkIn',
        toDate: '$checkOut',
        // serviceFeeExclTax: '$guestServiceFeeExclTax',
        // serviceFeeTax: '$guestServiceFeeTax',
        dateWisePrice: '$dateWisePrice',
        pricePerNight: { $round: ['$avgPriceAfterDiscount', 2] },
        strikeThroughtPrice: { $round: ['$strikeThroughtPrice', 2] },
        totalPrice: { $round: ['$totalPrice', 2] },
        totalStrikeThroughPrice: { $round: ['$totalStrikeThroughPrice', 2] },
        perNightPriceIncAll: {
          $cond: {
            if: { $gt: ['$totalPrice', 0] },
            then: { $round: [{ $divide: ['$totalPrice', '$noOfNights'] }, 2] },
            else: 0,
          },
        },
        perNightStrikeThroughPriceIncAll: {
          $cond: {
            if: { $gt: ['$totalStrikeThroughPrice', 0] },
            then: { $round: [{ $divide: ['$totalStrikeThroughPrice', '$noOfNights'] }, 2] },
            else: 0,
          },
        },
        breakdown: {
          $filter: { input: priceBreakdown, as: 'p', cond: { $ne: ['$$p.value', null] } },
        },
        extraGuestFee: {
          count: '$extraGuestFee.value.count',
          amount: '$extraGuestFee.value.amount',
          maxPrice: '$extraGuestFee.value.maxPrice',
          extraGuestFeePerNight: '$extraGuestFeePerNight',
        },
      },
    },
  });

  return pipeline;
};

export const getReviewSummary = ({
  ratingDetails,
  tripHighlightsName,
}: {
  ratingDetails: any;
  tripHighlightsName: any;
}) => {
  const ratingDetailsHighlights = ratingDetails
    ?.map((el) => el.highlights)
    ?.flat()
    ?.reduce((a, c) => ({ ...a, [c]: (a[c] || 0) + 1 }), {});

  const ratingSummary = {
    totalNoOfRating: ratingDetails.length,
    avgRating:
      Number(
        (ratingDetails?.reduce((a, c) => a + c.rating, 0) / ratingDetails.length).toFixed(2),
      ) || 0,
    highlights: Object.keys(ratingDetailsHighlights)
      .map((el) => ({
        name: tripHighlightsName[el],
        count: ratingDetailsHighlights[el],
      }))
      ?.filter((f) => !!f.name),
  };

  return ratingSummary;
};

export const updateSortOrder = (
  data: { propertyId: string; value: { sortOrder: number; show: boolean } }[],
  input: { propertyId: string; newSortOrder: number },
) => {
  const { propertyId, newSortOrder } = input;

  const itemToUpdate = data.find((item) => item.propertyId === propertyId);

  const originalSortOrder = itemToUpdate.value.sortOrder;

  itemToUpdate.value.sortOrder = newSortOrder;

  data.forEach((item) => {
    if (item.propertyId !== propertyId) {
      if (
        newSortOrder < originalSortOrder &&
        item.value.sortOrder >= newSortOrder &&
        item.value.sortOrder < originalSortOrder
      ) {
        item.value.sortOrder += 1;
      }

      if (
        newSortOrder > originalSortOrder &&
        item.value.sortOrder <= newSortOrder &&
        item.value.sortOrder > originalSortOrder
      ) {
        item.value.sortOrder -= 1;
      }
    }
  });

  return data.sort((a, b) => a.value.sortOrder - b.value.sortOrder);
};



export const parseExternalCalendarData = (icsData: string) => {
  const parsed = ical.parseICS(icsData);

  const events = Object.values(parsed).filter((event: any) => event.type === 'VEVENT');

  return events.map((event: any) => {
    let endDate = new Date(event.end);

    const isAllDay =
      event.end.getTime() % (24 * 60 * 60 * 1000) === 0 && event.end.getTimezoneOffset() === 0;

    if (isAllDay) {
      endDate = new Date(endDate.setDate(endDate.getDate() - 1));
    }

    return {
      start: event.start,
      end: endDate,
      summary: event.summary,
    };
  });
};

// export async function shouldUnblock6BR(
//   deletePropertyBlockDateDto,
//   propertyId,
//   clusterMappings,
//   getBlockDateList,
// ) {
//   // const childProperties = clusterMappings.affectProperty.map((p) => p.hhPropertyId);
//   console.log(getBlockDateList, '+++++++');

//   if (propertyId?.toString() === clusterMappings[0]) {
//     console.log(`Property ${propertyId} is the parent property, UNBLOCK child properties.`);
//     return true;
//   }
//   console.log(deletePropertyBlockDateDto, 'deletePropertyBlockDateDto');

//   for (const date of deletePropertyBlockDateDto) {
//     for (const child of clusterMappings) {
//       console.log(child, 'child');

//       const isBlocked = getBlockDateList.some(
//         (block) =>
//           block.propertyId.toString() == child &&
//           dayjs(block?.startDate).format('YYYY-MM-DD') === dayjs(date).format('YYYY-MM-DD'),
//       );

//       console.log(`Checking ${child} on ${date} -> Blocked:`, isBlocked);

//       if (isBlocked) {
//         console.log(`Child property ${child} is still blocked on ${date}, do NOT unblock.`);
//         return false;
//       }
//     }
//   }

//   console.log(`No conflicts found, UNBLOCK.`);
//   return true;
// }

//New Code
export async function shouldUnblock6BR(
  deletePropertyBlockDateDto,
  propertyId,
  clusterMappings,
  getBlockDateList,
) {
  const datesToUnblock = [];

  for (const date of deletePropertyBlockDateDto) {
    const formattedDate = dayjs(date).format('YYYY-MM-DD');

    let shouldSkipUnblock = false;

    for (const childPropertyId of clusterMappings) {
      const isBlocked = getBlockDateList.some(
        (block) =>
          block.propertyId.toString() === childPropertyId &&
          dayjs(block.startDate).format('YYYY-MM-DD') === formattedDate,
      );

      if (isBlocked) {
        shouldSkipUnblock = true;
        break;
      }
    }

    if (!shouldSkipUnblock) {
      datesToUnblock.push(date);
    }
  }

  return datesToUnblock;
}

export const dayNameToNumber = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};