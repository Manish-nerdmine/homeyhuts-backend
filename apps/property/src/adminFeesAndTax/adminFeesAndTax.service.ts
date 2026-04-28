import { Inject, Injectable, Logger } from '@nestjs/common';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { CACHE_KEYS, CACHE_TTL } from '@app/common/constants';
import { CreateAdminFeesAndTaxDto } from './dto/createAdminFeesAndTax.dto';
import { AdminFeesAndTaxRepository } from './adminFeesAndTax.repository';

/** Interface for fees and tax data returned by the service */
export interface FeesAndTaxData {
  _id?: unknown;
  serviceFeesPercentage?: number;
  amount: string | number;
  lesserGst: number;
  greaterGst: number;
  status?: boolean;
}

@Injectable()
export class AdminFeesAndTaxService {
  private readonly logger = new Logger(AdminFeesAndTaxService.name);

  constructor(
    private readonly adminFeesAndTaxRepository: AdminFeesAndTaxRepository,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  /**
   * Creates or updates admin fees and tax configuration.
   * Invalidates the cache to ensure fresh data is fetched on next get request.
   */
  async createAdminFeesAndTax(createAdminFeesAndTaxDto: CreateAdminFeesAndTaxDto) {
    const result =
      await this.adminFeesAndTaxRepository.createAdminFeesAndTax(createAdminFeesAndTaxDto);

    try {
      await this.cacheManager.del(CACHE_KEYS.ADMIN_FEES_AND_TAX);
    } catch (error) {
      this.logCacheWarning('invalidate', error);
    }

    return result;
  }

  /**
   * Retrieves admin fees and tax configuration.
   * Uses Redis caching with 24-hour TTL for optimal performance.
   */
  async getAdminFeesAndTax(): Promise<FeesAndTaxData> {
    try {
      const cached = await this.cacheManager.get<FeesAndTaxData>(CACHE_KEYS.ADMIN_FEES_AND_TAX);
      if (cached) {
        return cached;
      }
    } catch (error) {
      this.logCacheWarning('read', error);
    }

    const data = await this.adminFeesAndTaxRepository.getAdminFeesAndTax();

    if (data) {
      try {
        await this.cacheManager.set(
          CACHE_KEYS.ADMIN_FEES_AND_TAX,
          data,
          CACHE_TTL.TWENTY_FOUR_HOURS,
        );
      } catch (error) {
        this.logCacheWarning('write', error);
      }
    }

    return data as FeesAndTaxData;
  }

  private logCacheWarning(operation: 'read' | 'write' | 'invalidate', error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    this.logger.warn(
      `Admin fees/tax cache ${operation} failed; continuing without cache. ${message}`,
    );
  }
}
