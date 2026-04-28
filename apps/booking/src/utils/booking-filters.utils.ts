export const buildArrivingSoonMatchCondition = (currentUTCDate: Date, in48Hours: Date) => {
  return {
    bookingStatus: 'success',
    $expr: {
      $and: [
        { $gte: [{ $toDate: '$checkInDate' }, currentUTCDate] },
        { $lte: [{ $toDate: '$checkInDate' }, in48Hours] },
      ],
    },
  };
};

export const buildBookingRequestMatchCondition = () => {
  return {
    bookingStatus: { $in: ['created', 'cancelled'] },
    $expr: {
      $gt: [{ $size: { $ifNull: ['$ConfirmationPipeline', []] } }, 0],
    },
    ConfirmationPipeline: {
      $elemMatch: {
        requestStatus: { $nin: ['PAYMENT_PENDING', 'APPROVED'] },
      },
    },
  };
};
