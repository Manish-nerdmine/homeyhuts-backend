/**
 * Centralized cache keys for Redis caching
 * Use these constants to ensure consistency across the codebase
 */
export const CACHE_KEYS = {
  ADMIN_FEES_AND_TAX: 'ADMIN_FEES_AND_TAX',
} as const;

/**
 * Cache TTL values in milliseconds
 */
export const CACHE_TTL = {
  /** 24 hours in milliseconds */
  TWENTY_FOUR_HOURS: 86400000,
  /** 1 hour in milliseconds */
  ONE_HOUR: 3600000,
} as const;
