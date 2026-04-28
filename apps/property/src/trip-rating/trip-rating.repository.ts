import { AbstractRepository, PropertyRatingDocument } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, PipelineStage, Types, UpdateQuery } from 'mongoose';

type SortDirection = 1 | -1;

export interface RatingQueryOptions {
  page?: number;
  limit?: number;
  skip?: number;
  sort?: Record<string, SortDirection>;
  includeDeleted?: boolean;
  rating?: number;
  minRating?: number;
  maxRating?: number;
  bookingId?: string | Types.ObjectId;
  userId?: string | Types.ObjectId;
  highlights?: string[];
}

export interface RatingQueryResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PropertyRatingSummary {
  totalRatings: number;
  averageRating: number | null;
  ratingBreakdown: Array<{ rating: number; count: number }>;
  highlightBreakdown: Array<{ code: string; count: number }>;
}

@Injectable()
export class TripRatingRepository extends AbstractRepository<PropertyRatingDocument> {
  protected readonly logger = new Logger(TripRatingRepository.name);
  constructor(
    @InjectModel(PropertyRatingDocument.name)
    tripRatingModel: Model<PropertyRatingDocument>,
  ) {
    super(tripRatingModel);
  }

  async createRating(payload: Partial<PropertyRatingDocument>) {
    const ratedOn = payload.ratedOn ?? new Date();

    const ratingToCreate = {
      ...payload,
      propertyId: this.ensureObjectId(payload.propertyId),
      userId: this.ensureObjectId(payload.userId),
      bookingId: this.ensureObjectId(payload.bookingId),
      ratedOn,
    } as PropertyRatingDocument;

    return this.create(ratingToCreate);
  }

  async upsertRatingByBooking(
    bookingId: string | Types.ObjectId,
    update: UpdateQuery<PropertyRatingDocument>,
  ) {
    const filter: FilterQuery<PropertyRatingDocument> = {
      bookingId: this.ensureObjectId(bookingId),
    };

    const normalizedUpdate = this.normalizeUpdatePayload(update);

    const updatePayload: UpdateQuery<PropertyRatingDocument> = {
      ...normalizedUpdate,
      $setOnInsert: {
        ratedOn:
          (normalizedUpdate as UpdateQuery<PropertyRatingDocument> & { ratedOn?: Date }).ratedOn ??
          normalizedUpdate.$set?.ratedOn ??
          normalizedUpdate.$setOnInsert?.ratedOn ??
          new Date(),
        ...(normalizedUpdate.$setOnInsert || {}),
      },
    } as UpdateQuery<PropertyRatingDocument>;

    return this.model
      .findOneAndUpdate(filter, updatePayload, {
        new: true,
        lean: true,
        upsert: true,
        setDefaultsOnInsert: true,
      })
      .exec();
  }

  async findRatingsByProperty(
    propertyId: string | Types.ObjectId,
    options: RatingQueryOptions & { excludeAttributes?: string[] } = {},
  ): Promise<RatingQueryResult<PropertyRatingDocument>> {
    const filter: FilterQuery<PropertyRatingDocument> = {
      propertyId: this.ensureObjectId(propertyId),
    };

    if (!options.includeDeleted) {
      filter.deleted = { $ne: true } as any;
    }

    if (typeof options.rating === 'number') {
      filter.rating = options.rating;
    } else {
      if (typeof options.minRating === 'number' || typeof options.maxRating === 'number') {
        const rangeFilter: any = {};
        if (typeof options.minRating === 'number') {
          rangeFilter.$gte = options.minRating;
        }
        if (typeof options.maxRating === 'number') {
          rangeFilter.$lte = options.maxRating;
        }
        filter.rating = rangeFilter;
      }
    }

    if (options.bookingId) {
      filter.bookingId = this.ensureObjectId(options.bookingId);
    }

    if (options.userId) {
      filter.userId = this.ensureObjectId(options.userId);
    }

    if (options.highlights && options.highlights.length) {
      filter.highlights = { $all: options.highlights } as any;
    }

    const sort = options.sort ?? { ratedOn: -1 };

    const limit = typeof options.limit === 'number' ? options.limit : 10;
    const page = typeof options.page === 'number' ? options.page : 1;
    const skip = typeof options.skip === 'number' ? options.skip : Math.max((page - 1) * (limit > 0 ? limit : 1), 0);

    const projection = options.excludeAttributes?.length
      ? options.excludeAttributes.reduce((acc, attr) => {
          acc[attr] = 0;
          return acc;
        }, {} as Record<string, 0>)
      : undefined;

    const query = this.model.find(filter, projection, { lean: true }).sort(sort);

    if (skip) {
      query.skip(skip);
    }

    if (limit && limit > 0) {
      query.limit(limit);
    }

    const [data, total] = await Promise.all([
      query.exec(),
      this.model.countDocuments(filter),
    ]);

    const effectiveLimit = limit && limit > 0 ? limit : total || 1;
    const currentPage = limit && limit > 0 ? page : 1;
    const totalPages = limit && limit > 0 ? Math.max(Math.ceil(total / effectiveLimit), 1) : 1;

    return {
      data,
      total,
      page: currentPage,
      limit: effectiveLimit,
      totalPages,
      hasNextPage: limit && limit > 0 ? skip + data.length < total : false,
      hasPrevPage: limit && limit > 0 ? skip > 0 : false,
    };
  }

  async findRatingByBooking(
    bookingId: string | Types.ObjectId,
    propertyId?: string | Types.ObjectId,
    includeDeleted = false,
  ) {
    const filter: FilterQuery<PropertyRatingDocument> = {
      bookingId: this.ensureObjectId(bookingId),
    };

    if (propertyId) {
      filter.propertyId = this.ensureObjectId(propertyId);
    }

    if (!includeDeleted) {
      filter.deleted = { $ne: true } as any;
    }

    return await this.findOne(filter);
  }

  async findRatingById(id: string | Types.ObjectId, includeDeleted = false) {
    const filter: FilterQuery<PropertyRatingDocument> = {
      _id: this.ensureObjectId(id),
    };

    if (!includeDeleted) {
      filter.deleted = { $ne: true } as any;
    }

    return this.findOne(filter);
  }

  async updateRatingById(
    id: string | Types.ObjectId,
    update: UpdateQuery<PropertyRatingDocument>,
  ) {
    const normalizedUpdate = this.normalizeUpdatePayload(update);

    return this.model
      .findOneAndUpdate(
        { _id: this.ensureObjectId(id) },
        {
          ...normalizedUpdate,
          $set: {
            ...(normalizedUpdate.$set || {}),
            updatedAt: new Date(),
          },
        },
        {
          new: true,
          lean: true,
        },
      )
      .exec();
  }

  async softDeleteRatingById(
    id: string | Types.ObjectId,
    deletedBy?: string | Types.ObjectId,
  ) {
    const update: UpdateQuery<PropertyRatingDocument> = {
      status: false,
      deleted: true,
      deletedAt: new Date(),
    };

    if (deletedBy) {
      update.deletedBy = this.ensureObjectId(deletedBy) as any;
    }

    return this.model
      .findOneAndUpdate(
        { _id: this.ensureObjectId(id) },
        update,
        {
          new: true,
          lean: true,
        },
      )
      .exec();
  }

  async findRatingByUserAndProperty(
    userId: string | Types.ObjectId,
    propertyId: string | Types.ObjectId,
  ) {
    return this.findOne({
      userId: this.ensureObjectId(userId),
      propertyId: this.ensureObjectId(propertyId),
    });
  }

  async removeRatingByBooking(bookingId: string | Types.ObjectId) {
    return this.findOneAndDelete({ bookingId: this.ensureObjectId(bookingId) });
  }

  async getPropertyRatingSummary(
    propertyId: string | Types.ObjectId,
    includeDeleted = false,
  ): Promise<PropertyRatingSummary> {
    const propertyObjectId = this.ensureObjectId(propertyId);

    const matchStage: FilterQuery<PropertyRatingDocument> = {
      propertyId: propertyObjectId,
    };

    if (!includeDeleted) {
      matchStage.deleted = { $ne: true } as any;
    }

    const pipeline: PipelineStage[] = [
      {
        $match: matchStage,
      },
      {
        $facet: {
          ratings: [
            {
              $group: {
                _id: '$rating',
                count: { $sum: 1 },
              },
            },
            {
              $group: {
                _id: null,
                totalRatings: { $sum: '$count' },
                ratingBreakdown: {
                  $push: {
                    rating: '$_id',
                    count: '$count',
                  },
                },
                weightedSum: {
                  $sum: { $multiply: ['$_id', '$count'] },
                },
              },
            },
            {
              $addFields: {
                averageRating: {
                  $cond: [
                    { $eq: ['$totalRatings', 0] },
                    null,
                    { $round: [{ $divide: ['$weightedSum', '$totalRatings'] }, 2] },
                  ],
                },
              },
            },
            {
              $project: {
                _id: 0,
                totalRatings: 1,
                averageRating: 1,
                ratingBreakdown: 1,
              },
            },
          ],
          highlights: [
            {
              $unwind: {
                path: '$highlights',
                preserveNullAndEmptyArrays: false,
              },
            },
            {
              $group: {
                _id: '$highlights',
                count: { $sum: 1 },
              },
            },
            {
              $project: {
                _id: 0,
                code: '$_id',
                count: 1,
              },
            },
            {
              $sort: { count: -1, code: 1 },
            },
          ],
        },
      },
      {
        $project: {
          ratings: { $arrayElemAt: ['$ratings', 0] },
          highlightBreakdown: '$highlights',
        },
      },
      {
        $project: {
          totalRatings: { $ifNull: ['$ratings.totalRatings', 0] },
          averageRating: '$ratings.averageRating',
          ratingBreakdown: { $ifNull: ['$ratings.ratingBreakdown', []] },
          highlightBreakdown: { $ifNull: ['$highlightBreakdown', []] },
        },
      },
    ];

    const [summary] = await this.aggregate(pipeline);

    return (
      summary ?? {
        totalRatings: 0,
        averageRating: null,
        ratingBreakdown: [],
        highlightBreakdown: [],
      }
    );
  }

  private ensureObjectId(id: string | Types.ObjectId | undefined | null) {
    if (!id) {
      return id as undefined;
    }

    if (id instanceof Types.ObjectId) {
      return id;
    }

    // if (Types.ObjectId.isValid(id)) {
    //   return new Types.ObjectId(id);
    // }

    return new Types.ObjectId(id) as unknown as Types.ObjectId;
  }

  private normalizeUpdatePayload(update: UpdateQuery<PropertyRatingDocument>) {
    const normalizedUpdate: UpdateQuery<PropertyRatingDocument> = {
      ...update,
      $set: { ...(update.$set || {}) },
      $setOnInsert: { ...(update.$setOnInsert || {}) },
    };

    const directFields: Array<keyof PropertyRatingDocument> = ['propertyId', 'userId', 'bookingId'];

    directFields.forEach((field) => {
      if (field in normalizedUpdate) {
        (normalizedUpdate as any)[field] = this.ensureObjectId((normalizedUpdate as any)[field]);
      }
    });

    directFields.forEach((field) => {
      if (normalizedUpdate.$set && field in normalizedUpdate.$set) {
        (normalizedUpdate.$set as any)[field] = this.ensureObjectId(
          (normalizedUpdate.$set as any)[field],
        );
      }

      if (normalizedUpdate.$setOnInsert && field in normalizedUpdate.$setOnInsert) {
        (normalizedUpdate.$setOnInsert as any)[field] = this.ensureObjectId(
          (normalizedUpdate.$setOnInsert as any)[field],
        );
      }
    });

    return normalizedUpdate;
  }
}