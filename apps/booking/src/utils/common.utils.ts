import { Response } from 'express';

export const getBookingStatus = (arg) => {
  const { checkInDate, checkOutDate, bookingStatus } = arg;
  const currentDate = new Date();

  const checkIn = new Date(checkInDate);
  const checkOut = new Date(checkOutDate);

  if (checkInDate && checkOutDate) {
    if (bookingStatus === 'cancelled') {
      return 'cancelled';
    } else if (bookingStatus === 'BDC-Removed') {
      return 'BDC-Removed';
    } else if (currentDate < checkIn) {
      return 'upcoming';
    } else if (currentDate >= checkIn && currentDate < checkOut) {
      return 'ongoing';
    } else {
      return 'completed';
    }
  }
};

export const convertTo24Hour = (time12h: string) => {
  const [time, modifier] = time12h.split(' ');
  // eslint-disable-next-line prefer-const
  let [hours, minutes] = time.split(':');
  if (hours === '12') {
    hours = '00';
  }
  if (modifier === 'PM') {
    hours = String(parseInt(hours, 10) + 12);
  }

  return `${hours}:${minutes}:00`;
};

export const getBookingStatusForAggragtion = (currentDate = new Date()) => {
  const pipeline = [];

  pipeline.push({
    $addFields: {
      tripStatus: {
        $cond: {
          if: {
            $eq: ['$bookingStatus', 'BDC-Removed'],
          },
          then: 'BDC-Removed',
          else: {
            $cond: {
              if: {
                $eq: ['$bookingStatus', 'cancelled'],
              },
              then: 'cancelled',
              else: {
                $cond: {
                  if: {
                    $lt: [currentDate, '$checkInDate'],
                  },
                  then: 'upcoming',
                  else: {
                    $cond: {
                      if: {
                        $and: [
                          {
                            $gte: [currentDate, '$checkInDate'],
                          },
                          {
                            $lt: [currentDate, '$checkOutDate'],
                          },
                        ],
                      },
                      then: 'ongoing',
                      else: 'completed',
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  return pipeline;
};

export const getSalesStatusForAggregation = (currentDate = new Date()) => {
  const pipeline = [];

  pipeline.push({
    $addFields: {
      salesStatus: {
        $cond: {
          if: {
            $eq: [
              {
                $size: {
                  $filter: {
                    input: {
                      $ifNull: [
                        {
                          $filter: {
                            input: '$userPayouts',
                            as: 'p',
                            cond: {
                              $and: [{ $eq: ['$$p.status', true] }],
                            },
                          },
                        },
                        [],
                      ],
                    },
                    as: 'payout',
                    cond: {
                      $or: [
                        { $eq: ['$$payout.isPaid', false] },
                        { $eq: ['$$payout.isPaid', null] },
                      ],
                    },
                  },
                },
              },
              0,
            ],
          },
          then: 'Paid',
          else: {
            $cond: {
              if: {
                $and: [
                  {
                    $gte: [
                      {
                        $toDate: {
                          $dateToString: {
                            format: '%Y-%m-%d',
                            date: '$checkInDate',
                          },
                        },
                      },
                      { $toDate: currentDate.toDateString() },
                    ], // Upcoming Pay condition
                  },
                  {
                    $ne: ['$tripStatus', 'cancelled'],
                  },
                ],
              },
              then: 'Upcoming Pay',
              else: 'Pending Payout',
            },
          },
        },
      },
    },
  });

  pipeline.push({
    $addFields: {
      sortOrder: {
        $cond: {
          if: { $eq: ['$salesStatus', 'Pending Payout'] },
          then: 0,
          else: {
            $cond: {
              if: { $eq: ['$salesStatus', 'Upcoming Pay'] },
              then: 1,
              else: 2,
            },
          },
        },
      },
    },
  });

  return pipeline;
};

export const calcValue = (type: string, a: number, b: number | [number, number]) => {
  return {
    lessThan: typeof b === 'number' && a < b,
    greaterThan: typeof b === 'number' && a > b,
    equal: typeof b === 'number' && a === b,
    notEqual: typeof b === 'number' && a !== b,
    lessThanOrEqual: typeof b === 'number' && a <= b,
    greaterThanOrEqual: typeof b === 'number' && a >= b,
    inBetween: Array.isArray(b) && a >= b[0] && a < b[1],
  }[type];
};

const calculateRefundAmount = (priceDetails: any, percentageArray: any[]) => {
  const dateWisePrice = priceDetails?.dateWisePrice
    .sort((a, b) => a.date - b.date)
    ?.map((el) => ({
      ...el,
      price: priceDetails?.priceForAllNightsAfterPromo / priceDetails?.noOfNights,
    }));

  const allNightInfo = percentageArray?.find((option) => option?.type === 'allNights');
  const refundInfo = {
    accommodationRefundAmount: 0,
    // cleaningFeesRefundAmount: 0,
    taxRefundAmount: 0,
  };

  const getRefundPercentage = (info) => {
    return info ? parseFloat(info?.refundPercentage) / 100 : 0;
  };

  const processDateRangeRefund = (range: number) => {
    return percentageArray?.find((option) => {
      const isDataRange = option?.type === 'dateRange';
      const thisDataRangeWillApply = option?.range?.[0] >= range && range <= option?.range?.[1];
      return isDataRange && thisDataRangeWillApply;
    });
  };

  const calculateTaxRefundAmount = () => {
    return +((refundInfo.accommodationRefundAmount / 100) * priceDetails?.totalTaxPercent).toFixed(
      2,
    );
    // return +(
    //   ((refundInfo.accommodationRefundAmount + (priceDetails?.cleaningFee || 0)) / 100) *
    //   priceDetails?.totalTaxPercent
    // ).toFixed(2);
  };

  dateWisePrice?.forEach((data, index) => {
    const { price } = data;
    const dateRangeRefundPercentageInfo = processDateRangeRefund(index + 1);
    const percentageInfo = dateRangeRefundPercentageInfo || allNightInfo;

    if (percentageInfo) {
      refundInfo.accommodationRefundAmount += price * getRefundPercentage(percentageInfo);
    }
  });

  if (refundInfo.accommodationRefundAmount) {
    // refundInfo.cleaningFeesRefundAmount = priceDetails?.cleaningFee ?? 0;
    refundInfo.taxRefundAmount = calculateTaxRefundAmount() ?? 0;
  }

  return refundInfo;
};

export const calculateCancellationRefund = async (priceDetails: any, matchingCondition) => {
  // Calculate Refund Amount
  const refundAmounts = calculateRefundAmount(priceDetails, matchingCondition.percentage);

  // Total refund amount
  const refundAmount =
    refundAmounts.accommodationRefundAmount +
    // refundAmounts.cleaningFeesRefundAmount +
    refundAmounts.taxRefundAmount;

  // Refund breakdown
  const refundAmountBreakdown = [
    {
      name: 'Accommodation',
      price: priceDetails?.priceForAllNightsAfterPromo,
      refund: refundAmounts.accommodationRefundAmount,
      code: 'accommodation',
    },
    // {
    //   name: 'Cleaning Fees',
    //   price: priceDetails?.cleaningFee != null ? priceDetails?.cleaningFee : 0,
    //   refund: refundAmounts.cleaningFeesRefundAmount,
    // },
    // { name: 'Service Fees', price: priceDetails?.serviceFee ?? 0, refund: 0 },
    {
      name: 'Tax',
      price: priceDetails?.totalTaxAmount != null ? priceDetails?.totalTaxAmount : 0,
      refund: refundAmounts.taxRefundAmount,
      code: 'tax',
    },
  ];

  return {
    paidAmount: priceDetails?.totalPrice,
    refundAmount,
    breakDown: refundAmountBreakdown,
  };
};

export const pdfGenerator = async (htmlContent: string, res?: Response): Promise<string | void> => {
  if (res) {
    res.setHeader('Content-Type', 'text/html');
    res.send(htmlContent);
  } else {
    return htmlContent;
  }
};

export function getValueByPath(obj: Record<string, any>, path: string) {
  return path.split('.').reduce((acc, key) => acc && acc[key], obj);
}

export const getDateRange = (checkIn, checkOut) => {
  const dates = [];
  const currentDate = new Date(checkIn);
  const endDate = new Date(checkOut);

  endDate.setUTCHours(0, 0, 0, 0);

  while (currentDate < endDate) {
    dates.push(currentDate.toISOString().split('T')[0]);
    currentDate.setDate(currentDate.getDate() + 1);
  }

  return dates;
};
