import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { RecentSearch, RecentSearchDocument } from '@app/common/models/recentSearch.schema';

export interface CreateRecentSearchDto {
  userId?: string;
  sessionId: string;
  location: {
    placeId?: string;
    name: string;
    city?: string;
    lat?: number;
    lng?: number;
    neLat?: number;
    neLng?: number;
    swLat?: number;
    swLng?: number;
    placeType?: string;
  };
  dates: {
    checkIn?: string;
    checkOut?: string;
  };
  guests: {
    adults: number;
    children: number;
    infants: number;
    pets: number;
  };
  filters?: {
    priceMin?: number;
    priceMax?: number;
    propertyType?: string[];
  };
}

@Injectable()
export class RecentSearchService {
  private readonly logger = new Logger(RecentSearchService.name);

  constructor(
    @InjectModel(RecentSearch.name)
    private readonly recentSearchModel: Model<RecentSearchDocument>,
  ) {}

  /**
   * Fetch recent searches for a specific user or an anonymous string ID.
   * Limits returning array to the most recent 8 items.
   */
  async getRecentSearches(userId?: string, sessionId?: string): Promise<RecentSearch[]> {
    const query: any = {};
    if (userId) {
      query.userId = new Types.ObjectId(userId);
    } else if (sessionId) {
      query.sessionId = sessionId;
      // If anonymous, ensure we only fetch records that aren't tied to an actual user yet
      query.userId = { $exists: false }; 
    } else {
      return [];
    }

    return this.recentSearchModel
      .find(query)
      .sort({ createdAt: -1 }) // ensure descending order (newest first)
      .limit(8)
      .exec();
  }

  /**
   * Adds a search or bumps it to the top via an upsert.
   * Concept: A "duplicate" is defined by matching User + City/Destination + CheckIn Month + Guest Count.
   */
  async upsertRecentSearch(dto: CreateRecentSearchDto): Promise<boolean> {
    try {
      const matchCriteria: any = {};
      
      if (dto.userId) {
        matchCriteria.userId = new Types.ObjectId(dto.userId);
      } else {
        matchCriteria.sessionId = dto.sessionId;
        matchCriteria.userId = { $exists: false };
      }

      // To deduplicate intelligently, we only match the destination & checkIn month.
      // E.g., if checking in on 2026-04-10 vs 2026-04-17 with same guests in Goa, merge it to 1 recent search block.
      matchCriteria['location.name'] = dto.location.name;
      
      if (dto.dates?.checkIn) {
        const d = new Date(dto.dates.checkIn);
        const startOfMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
        const endOfMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 23, 59, 59));
        
        matchCriteria['dates.checkIn'] = {
          $gte: startOfMonth,
          $lte: endOfMonth
        };
      } else {
         matchCriteria['dates.checkIn'] = { $exists: false };
      }

      matchCriteria['guests.adults'] = dto.guests.adults;
      matchCriteria['guests.children'] = dto.guests.children;

      // Prepare dates
      const datesObj: any = {};
      if (dto.dates?.checkIn) datesObj.checkIn = new Date(dto.dates.checkIn);
      if (dto.dates?.checkOut) datesObj.checkOut = new Date(dto.dates.checkOut);

      // Perform upsert (creates if not exists, overwrites and updates timestamps if it does)
      await this.recentSearchModel.findOneAndUpdate(
        matchCriteria,
        {
          $set: {
            sessionId: dto.sessionId,
            location: dto.location,
            dates: datesObj,
            guests: dto.guests,
            filters: dto.filters,
            updatedAt: new Date(),
          },
          $setOnInsert: {
            createdAt: new Date(),
          }
        },
        { upsert: true }
      ).exec();

      // Enforce the 8 maximum searches policy (Delete older ones exceeding limit)
      await this.enforceMaximumLimit(dto.userId, dto.sessionId);

      return true;
    } catch (error) {
      this.logger.error('Failed to upsert recent search', error.stack);
      return false;
    }
  }

  /**
   * Merges anonymous searches belonging to a `sessionId` into an authenticated `userId`.
   * Occurs upon User Login, accepting the frontend's localStorage array payload.
   */
  async mergeAnonymousToUser(searches: CreateRecentSearchDto[], userId: string): Promise<boolean> {
    try {
      if (!searches || !searches.length) return true;

      for (const search of searches) {
        // Run through the deduplication logic for the user
        await this.upsertRecentSearch({
          ...search,
          userId,
        });
      }

      return true;
    } catch (error) {
      this.logger.error(`Error merging anonymous offline searches to user: ${userId}`, error.stack);
      return false;
    }
  }

  /**
   * Enforces a maximum array limit per user/session by deleting the oldest records.
   */
  private async enforceMaximumLimit(userId?: string, sessionId?: string): Promise<void> {
    const query: any = {};
    if (userId) {
      query.userId = new Types.ObjectId(userId);
    } else {
      query.sessionId = sessionId;
      query.userId = { $exists: false };
    }

    // Identify exactly how many documents exist
    const count = await this.recentSearchModel.countDocuments(query).exec();
    
    // If over 8, delete the oldest
    if (count > 8) {
      const recordsToKeep = await this.recentSearchModel
        .find(query)
        .sort({ createdAt: -1 })
        .limit(8)
        .select('_id')
        .exec();

      const keeperIds = recordsToKeep.map(r => r._id);

      await this.recentSearchModel.deleteMany({
        ...query,
        _id: { $nin: keeperIds }
      }).exec();
    }
  }
}
