import {
  BOOKING_SERVICE,
  NOTIFICATIONS_SERVICE,
  UserDocument,
  addDays,
  emailTemplates,
} from '@app/common';
import { Workbook } from 'exceljs';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { Types } from 'mongoose';
import { lastValueFrom } from 'rxjs';

import { PropertyRatingDocument } from '@app/common';
import { PropertyRepository } from '../property/property.repository';
import { CreateTripRatingDto } from './dto/create-trip-rating.dto';
import { GetTripRatingsQueryDto } from './dto/get-trip-ratings.dto';
import { UpdateTripRatingDto } from './dto/update-trip-rating.dto';
import { PropertyRatingSummary, TripRatingRepository } from './trip-rating.repository';

interface RatingSummaryResponse {
  summary: {
    totalNoOfRating: number;
    avgRating: number;
    highlights: Array<{ label: string; count: number }>;
  };
  breakdown: PropertyRatingSummary;
}

@Injectable()
export class TripRatingService {
  private readonly logger = new Logger(TripRatingService.name);
  private highlightCache: Record<string, string> | null = null;

  constructor(
    private readonly tripRatingRepository: TripRatingRepository,
    private readonly propertyRepository: PropertyRepository,
    @Inject(BOOKING_SERVICE) private readonly bookingClient: ClientProxy,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationClient: ClientProxy,
  ) { }

  async createRating(
    propertyId: string,
    user: UserDocument,
    dto: CreateTripRatingDto,
  ) {
    // Debug: log incoming parameters
    console.log('[createRating] propertyId:', String(propertyId), typeof propertyId);
    // console.log('[createRating] user:', JSON.stringify(user));
    console.log('[createRating] dto:', JSON.stringify(dto));

    const propertyObjectId = new Types.ObjectId(propertyId?.toString());
    console.log('[createRating] propertyObjectId:', propertyObjectId);

    const property = await this.ensurePropertyExists(propertyObjectId);
    console.log('[createRating] property:', JSON.stringify(property));

    const booking = await this.fetchBooking(dto.bookingId);
    console.log('[createRating] booking:', JSON.stringify(booking));

    if (booking?.propertyId && String(booking.propertyId) !== propertyObjectId.toString()) {
      console.log('[createRating] booking.propertyId !== propertyObjectId:', booking.propertyId, propertyObjectId.toString());
      throw new BadRequestException('Booking does not belong to the specified property.');
    }

    const isAdmin = this.isAdminUser(user);
    console.log('[createRating] isAdmin:', isAdmin);
    this.assertBookingEligibility(booking, isAdmin);

    const existing = await this.tripRatingRepository.findRatingByBooking(
      dto.bookingId,
      propertyObjectId,
    );
    console.log('[createRating] existing rating:', JSON.stringify(existing));

    if (existing) {
      console.log('[createRating] existing rating found, throwing ConflictException');
      throw new ConflictException('This trip has already been rated.');
    }

    const reviewerUserId = booking?.userId;

    const userSnapshot = this.extractUserSnapshot(booking);

    // Prepare rating creation payload
    const ratingPayload = {
      propertyId: propertyObjectId,
      bookingId: this.toObjectId(dto.bookingId, 'Invalid booking identifier provided.'),
      userId: reviewerUserId,
      rating: dto.rating,
      review: dto.review,
      highlights: dto.highlights,
      user: userSnapshot,
      createdBy: user?._id ? this.toObjectId(user._id) : undefined,
      ratedOn: new Date(booking?.checkOutDate),

    };
    console.log('[createRating] ratingPayload:', JSON.stringify(ratingPayload));

    const rating = await this.tripRatingRepository.createRating(ratingPayload);
    console.log('[createRating] created rating:', JSON.stringify(rating));

    const aggregates = await this.syncPropertyAggregates(propertyObjectId);
    console.log('[createRating] aggregates:', JSON.stringify(aggregates));

    if (!isAdmin) {
      console.log('[createRating] sending guest review email');
      this.sendGuestReviewEmail(property, userSnapshot);
    }

    // Prepare return object
    const result = {
      rating,
      summary: aggregates.summary,
      breakdown: aggregates.breakdown,
      property,
    };
    console.log('[createRating] returning result:', JSON.stringify(result));

    return rating;
  }

  async bulkImportReviewsFromExcel(file: any, user: UserDocument) {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    const workbook = new Workbook();
    await workbook.xlsx.load(file.buffer);
    const worksheet = workbook.getWorksheet(1);

    const headers: Record<string, number> = {};
    worksheet.getRow(1).eachCell((cell, col) => {
      headers[cell.value?.toString().trim()] = col;
    });

    const bookingIdCol = headers['Booking ID'];
    const propertyMongoIdCol = headers['Property Mongo ID'];
    const reviewCol = headers['Review'];
    const ratingsCol = headers['Ratings'];

    if (!bookingIdCol || !propertyMongoIdCol || !reviewCol || !ratingsCol) {
      throw new BadRequestException(
        'Missing required columns: Booking ID, Property Mongo ID, Review, Ratings',
      );
    }

    const results = {
      success: 0,
      failed: 0,
      skipped: 0,
      errors: [] as { row: number; bookingId: string; reason: string }[],
    };

    const rows = worksheet.getRows(2, worksheet.rowCount - 1) ?? [];

    for (const row of rows) {
      const rawBookingId = row.getCell(bookingIdCol).value?.toString().trim() ?? '';
      const sheetPropertyMongoId = row.getCell(propertyMongoIdCol).value?.toString().trim() ?? '';
      const reviewText = row.getCell(reviewCol).value?.toString().trim() ?? '';
      const ratingValue = row.getCell(ratingsCol).value;

      if (!rawBookingId || !reviewText) {
        results.skipped++;
        continue;
      }

      const numericId = rawBookingId.replace(/\D/g, '');
      if (!numericId) {
        results.failed++;
        results.errors.push({ row: row.number, bookingId: rawBookingId, reason: 'Could not parse numeric booking ID' });
        continue;
      }

      try {
        const booking = await lastValueFrom(
          this.bookingClient.send('getBookingDetailsByBooking', numericId),
        );

        if (!booking) {
          results.failed++;
          results.errors.push({ row: row.number, bookingId: rawBookingId, reason: 'Booking not found' });
          continue;
        }

        if (sheetPropertyMongoId && String(booking.propertyId) !== sheetPropertyMongoId) {
          results.failed++;
          results.errors.push({ row: row.number, bookingId: rawBookingId, reason: 'Property ID mismatch' });
          continue;
        }

        const propertyObjectId = new Types.ObjectId(String(booking.propertyId));
        const bookingObjectId = new Types.ObjectId(String(booking._id));

        const existing = await this.tripRatingRepository.findRatingByBooking(
          bookingObjectId.toString(),
          propertyObjectId,
        );

        if (existing) {
          results.skipped++;
          continue;
        }

        const userSnapshot = {
          _id: booking.userId,
          firstName: booking.bookingContactDetail?.firstName,
          lastName: booking.bookingContactDetail?.lastName,
          email: booking.bookingContactDetail?.email,
        };

        await this.tripRatingRepository.createRating({
          propertyId: propertyObjectId,
          bookingId: bookingObjectId,
          userId: booking.userId,
          rating: Number(ratingValue ?? 0),
          review: reviewText,
          highlights: [],
          user: userSnapshot,
          ratedOn: new Date(booking.checkOutDate),
          createdBy: user?._id ? this.toObjectId(user._id) : undefined,
        });

        await this.syncPropertyAggregates(propertyObjectId);
        results.success++;
      } catch (error) {
        results.failed++;
        results.errors.push({ row: row.number, bookingId: rawBookingId, reason: error?.message ?? 'Unknown error' });
      }
    }

    return results;
  }

  async updateRating(
    propertyId: string,
    ratingId: string,
    user: UserDocument,
    dto: UpdateTripRatingDto,
  ) {
    const propertyObjectId = this.toObjectId(propertyId, 'Invalid property identifier provided.');
    await this.ensurePropertyExists(propertyObjectId);

    const rating = await this.tripRatingRepository.findRatingById(ratingId);

    if (!rating || String(rating.propertyId) !== propertyObjectId.toString()) {
      throw new NotFoundException('Rating not found for the specified property.');
    }

    this.assertCanMutateRating(user, rating);

    if (dto.bookingId && dto.bookingId !== rating.bookingId?.toString()) {
      const existing = await this.tripRatingRepository.findRatingByBooking(
        dto.bookingId,
        propertyObjectId,
      );

      if (existing && String(existing._id) !== String(rating._id)) {
        throw new ConflictException('Another rating already exists for the provided booking.');
      }
    }

    const normalizedUpdate: any = { $set: {} };

    if (dto.rating !== undefined) {
      normalizedUpdate.$set.rating = dto.rating;
    }

    if (dto.review !== undefined) {
      normalizedUpdate.$set.review = dto.review;
    }

    if (dto.highlights) {
      normalizedUpdate.$set.highlights = dto.highlights;
    }

    if (dto.bookingId) {
      normalizedUpdate.$set.bookingId = this.toObjectId(
        dto.bookingId,
        'Invalid booking identifier provided.',
      );
    }

    if (user?._id) {
      normalizedUpdate.$set.updatedBy = this.toObjectId(user._id);
    }

    normalizedUpdate.$set.updatedAt = new Date();

    if (Object.keys(normalizedUpdate.$set).length === 1 && normalizedUpdate.$set.updatedAt) {
      throw new BadRequestException('At least one field is required to update the rating.');
    }

    const updated = await this.tripRatingRepository.updateRatingById(ratingId, normalizedUpdate);

    const aggregates = await this.syncPropertyAggregates(propertyObjectId);
    return updated;

    // return {
    //   rating: updated,
    //   summary: aggregates.summary,
    //   breakdown: aggregates.breakdown,
    // };
  }

  async getRatings(propertyId: string, query: GetTripRatingsQueryDto) {
    const propertyObjectId = this.toObjectId(propertyId, 'Invalid property identifier provided.');
    await this.ensurePropertyExists(propertyObjectId);

    const sortField = query.sortBy ?? 'ratedOn';
    const sortOrder = query.sortOrder === 'asc' ? 1 : -1;

    const result = await this.tripRatingRepository.findRatingsByProperty(propertyObjectId, {
      page: query.page,
      limit: query.limit,
      rating: query.rating,
      minRating: query.minRating,
      maxRating: query.maxRating,
      bookingId: query.bookingId,
      userId: query.userId,
      highlights: query.highlights,
      includeDeleted: query.includeDeleted,
      excludeAttributes: query.excludeAttributes,
      sort: { [sortField]: sortOrder },
    });

    const summary = await this.tripRatingRepository.getPropertyRatingSummary(
      propertyObjectId,
      query.includeDeleted,
    );

    const breakdown = await this.decorateBreakdown(summary);

    return {
      data: result.data,
      meta: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
        hasNextPage: result.hasNextPage,
        hasPrevPage: result.hasPrevPage,
      },
      summary: breakdown.summary,
      breakdown: breakdown.breakdown,
    };
  }

  async softDeleteRating(propertyId: string, ratingId: string, user: UserDocument) {
    const propertyObjectId = this.toObjectId(propertyId, 'Invalid property identifier provided.');
    await this.ensurePropertyExists(propertyObjectId);

    const rating = await this.tripRatingRepository.findRatingById(ratingId);

    if (!rating || String(rating.propertyId) !== propertyObjectId.toString()) {
      throw new NotFoundException('Rating not found for the specified property.');
    }

    this.assertCanMutateRating(user, rating);

    const deleted = await this.tripRatingRepository.softDeleteRatingById(
      ratingId,
      user?._id ? this.toObjectId(user._id) : undefined,
    );

    const aggregates = await this.syncPropertyAggregates(propertyObjectId);

    return {
      rating: deleted,
      summary: aggregates.summary,
      breakdown: aggregates.breakdown,
    };
  }

  private async syncPropertyAggregates(propertyId: Types.ObjectId): Promise<RatingSummaryResponse> {
    const summary = await this.tripRatingRepository.getPropertyRatingSummary(propertyId);

    const highlightDictionary = await this.getHighlightDictionary();

    const ratingSummary = {
      totalNoOfRating: summary.totalRatings ?? 0,
      avgRating: summary.averageRating ?? 0,
      highlights: (summary.highlightBreakdown || []).map(({ code, count }) => ({
        label: highlightDictionary[code] ?? code,
        count,
      })),
    };


    await this.propertyRepository.updateRatingAggregation(propertyId, ratingSummary);

    return {
      summary: ratingSummary,
      breakdown: summary,
    };
  }

  private async decorateBreakdown(summary: PropertyRatingSummary): Promise<RatingSummaryResponse> {
    const highlightDictionary = await this.getHighlightDictionary();

    const ratingSummary = {
      totalNoOfRating: summary.totalRatings ?? 0,
      avgRating: summary.averageRating ?? 0,
      highlights: (summary.highlightBreakdown ?? []).map(({ code, count }) => ({
        label: highlightDictionary[code] ?? code,
        count,
      })),
    };

    return {
      summary: ratingSummary,
      breakdown: summary,
    };
  }

  private async ensurePropertyExists(propertyId: Types.ObjectId) {
    const property = await this.propertyRepository.findOne({
      _id: propertyId,
      status: true,
      deleted: { $ne: true } as any,
    } as any);

    if (!property) {
      throw new NotFoundException('Property not found.');
    }

    return property;
  }

  private async fetchBooking(bookingId: string) {
    try {
      const booking = await lastValueFrom(
        this.bookingClient.send('getBookingInfo', bookingId),
      );

      if (!booking) {
        throw new NotFoundException('Booking not found.');
      }

      return booking;
    } catch (error) {
      this.logger.error('Failed to fetch booking details', error);

      if (error instanceof NotFoundException) {
        throw error;
      }

      throw new BadRequestException('Unable to fetch booking details.');
    }
  }

  private assertBookingEligibility(booking: any, isAdmin: boolean) {
    const currentDate = new Date();
    const checkout = booking?.checkOutDate ? new Date(booking.checkOutDate) : null;
    console.log('[assertBookingEligibility] checkout:', checkout);
    if (!checkout || Number.isNaN(checkout.getTime())) {
      throw new BadRequestException('Invalid booking checkout date.');
    }

    if (currentDate <= checkout) {
      throw new BadRequestException("You can't rate trip before completion");
    }

    if (!isAdmin && currentDate > addDays(checkout, 15)) {
      throw new BadRequestException("You can't rate trip after 15 days from completed");
    }
  }

  private resolveReviewerUserId(user: UserDocument, booking: any): Types.ObjectId {
    const isAdmin = this.isAdminUser(user);

  
    if (user?._id) {
      return this.toObjectId(user._id, 'Invalid user identifier provided.');
    }

    throw new BadRequestException('Authenticated user is required to submit a rating.');
  }

  private extractUserSnapshot(booking: any) {
    if (!booking) {
      return undefined;
    }

    return {
      _id: booking?.userId,
      firstName: booking?.bookingContactDetail?.firstName,
      lastName: booking?.bookingContactDetail?.lastName,
      email: booking?.bookingContactDetail?.email,
    };
  }

  private assertCanMutateRating(user: UserDocument, rating: PropertyRatingDocument) {
    const isOwner = user?._id && rating?.userId && String(user._id) === String(rating.userId);
    const isAdmin = this.isAdminUser(user);

    if (!isOwner && !isAdmin) {
      throw new ForbiddenException('You are not allowed to modify this rating.');
    }
  }

  private isAdminUser(user?: UserDocument | null): boolean {
    if (!user) {
      return false;
    }

    if (user.isAdmin) {
      return true;
    }

    const userType: any = user.userType;

    if (typeof userType === 'string') {
      return userType.toLowerCase() === 'admin';
    }

    const userTypeCode = typeof userType === 'object' ? userType?.code : undefined;

    return typeof userTypeCode === 'string' && userTypeCode.toLowerCase() === 'admin';
  }

  private sendGuestReviewEmail(
    property: any,
    userSnapshot?: { firstName?: string; email?: string },
  ) {
    if (!userSnapshot?.email) {
      return;
    }

    try {
      this.notificationClient.emit('notify_email', {
        email: userSnapshot.email,
        data: {
          username: userSnapshot.firstName,
          propertyName: property?.title,
        },
        templateName: emailTemplates.guestReview.name,
        subject: emailTemplates.guestReview.subject,
      });
    } catch (error) {
      this.logger.warn(
        `Failed to dispatch guest review email notification: ${(error as Error)?.message ?? error}`,
      );
    }
  }

  private toObjectId(
    value: string | Types.ObjectId,
    errorMessage = 'Invalid identifier provided.',
  ): Types.ObjectId {
    // if (value instanceof Types.ObjectId) {
    //   return value;
    // }

    return value instanceof Types.ObjectId ? value : new Types.ObjectId(value); // This will throw if invalid

    // throw new BadRequestException(errorMessage);
  }

  private async getHighlightDictionary(): Promise<Record<string, string>> {
    if (this.highlightCache) {
      return this.highlightCache;
    }

    try {
      const highlights = await lastValueFrom(
        this.bookingClient.send('getAllTripHighlights', {}),
      );

      if (Array.isArray(highlights)) {
        this.highlightCache = highlights.reduce(
          (acc, item) => ({
            ...acc,
            [item.code]: item.name,
          }),
          {},
        );
      } else {
        this.highlightCache = {};
      }
    } catch (error) {
      this.logger.warn('Failed to fetch trip highlight dictionary', error as Error);
      this.highlightCache = {};
    }

    return this.highlightCache;
  }
}
