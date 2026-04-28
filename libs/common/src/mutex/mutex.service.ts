import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import Redlock, { Lock, ResourceLockedError } from 'redlock';

/**
 * Distributed Mutex Service using Redlock algorithm.
 * Provides distributed locking capabilities across multiple service instances.
 * 
 * @example
 * ```typescript
 * // Using withLock for automatic lock management
 * await mutexService.withLock('webhook:booking:123', async () => {
 *   // Critical section - only one instance can execute this at a time
 *   await processBooking();
 * });
 * 
 * // Manual lock management
 * const lock = await mutexService.acquireLock('resource:key');
 * try {
 *   await doWork();
 * } finally {
 *   await mutexService.releaseLock(lock);
 * }
 * ```
 */
@Injectable()
export class MutexService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(MutexService.name);
    private redlock: Redlock;
    private redisClient: Redis;

    /** Default lock TTL in milliseconds (30 seconds) */
    private readonly DEFAULT_TTL = 30000;

    /** Lock key prefix to namespace all locks */
    private readonly LOCK_PREFIX = 'lock:';

    constructor(private readonly configService: ConfigService) { }

    async onModuleInit() {
        const redisUrl = 'rediss://default:p41m5o82b4pe@a0tahsv32.dragonflydb.cloud:6385'

        // Check if TLS is required (rediss:// protocol)
        const isTls = redisUrl.startsWith('rediss://');

        this.redisClient = new Redis(redisUrl, {
            maxRetriesPerRequest: 3,
            retryStrategy(times) {
                return Math.min(times * 50, 2000);
            },
            lazyConnect: true,
            // Enable TLS for rediss:// connections (e.g., DragonflyDB)
            ...(isTls && { tls: { rejectUnauthorized: false } }),
        });

        this.redisClient.on('error', (err) => {
            this.logger.error('Redis Client Error:', err);
        });

        this.redisClient.on('connect', () => {
            this.logger.log('Redis Client Connected for Mutex');
        });

        await this.redisClient.connect();

        // Initialize Redlock with a single Redis instance
        // For high availability, you can pass multiple Redis instances
        this.redlock = new Redlock([this.redisClient], {
            // The expected clock drift; for more details see:
            // http://redis.io/topics/distlock
            driftFactor: 0.01, // multiplied by lock ttl to determine drift time

            // The max number of times Redlock will attempt to lock a resource
            retryCount: 3,

            // The time in ms between attempts
            retryDelay: 200,

            // The max time in ms randomly added to retries
            retryJitter: 200,

            // Time in ms to automatically extend the lock
            automaticExtensionThreshold: 500,
        });

        this.redlock.on('error', (error) => {
            // Ignore cases where a resource is explicitly unavailable
            if (error instanceof ResourceLockedError) {
                this.logger.warn(`Resource is locked: ${error.message}`);
                return;
            }
            this.logger.error('Redlock Error:', error);
        });

        this.logger.log('MutexService initialized with Redlock');
    }

    async onModuleDestroy() {
        if (this.redisClient) {
            await this.redisClient.quit();
            this.logger.log('Redis Client disconnected');
        }
    }

    /**
     * Acquire a distributed lock for a resource.
     * 
     * @param resource - Unique identifier for the resource to lock (e.g., 'webhook:booking:123')
     * @param ttl - Lock time-to-live in milliseconds (default: 30000)
     * @returns The acquired lock object
     * @throws Error if lock cannot be acquired after retries
     */
    async acquireLock(resource: string, ttl: number = this.DEFAULT_TTL): Promise<Lock> {
        const lockKey = `${this.LOCK_PREFIX}${resource}`;
        this.logger.debug(`Acquiring lock for: ${lockKey}`);

        try {
            const lock = await this.redlock.acquire([lockKey], ttl);
            this.logger.log(`Lock acquired for: ${lockKey}`);
            return lock;
        } catch (error) {
            this.logger.error(`Failed to acquire lock for: ${lockKey}`, error);
            throw error;
        }
    }

    /**
     * Release a previously acquired lock.
     * 
     * @param lock - The lock object returned from acquireLock
     */
    async releaseLock(lock: Lock): Promise<void> {
        try {
            await lock.release();
            this.logger.debug(`Lock released`);
        } catch (error) {
            this.logger.error('Failed to release lock:', error);
            // Don't throw - lock will expire naturally
        }
    }

    /**
     * Execute a function within a distributed lock.
     * The lock is automatically acquired before execution and released after.
     * 
     * @param resource - Unique identifier for the resource to lock
     * @param fn - The async function to execute while holding the lock
     * @param ttl - Lock time-to-live in milliseconds (default: 30000)
     * @returns The result of the function execution
     * @throws Error if lock cannot be acquired or if the function throws
     */
    async withLock<T>(
        resource: string,
        fn: () => Promise<T>,
        ttl: number = this.DEFAULT_TTL,
    ): Promise<T> {
        const lock = await this.acquireLock(resource, ttl);
        try {
            return await fn();
        } finally {
            await this.releaseLock(lock);
        }
    }

    /**
     * Try to acquire a lock without retrying.
     * Returns null if the lock is already held by another process.
     * 
     * @param resource - Unique identifier for the resource to lock
     * @param ttl - Lock time-to-live in milliseconds (default: 30000)
     * @returns The lock object or null if lock couldn't be acquired
     */
    async tryAcquireLock(resource: string, ttl: number = this.DEFAULT_TTL): Promise<Lock | null> {
        const lockKey = `${this.LOCK_PREFIX}${resource}`;

        try {
            // Create a new Redlock instance with no retries for this operation
            const noRetryRedlock = new Redlock([this.redisClient], {
                driftFactor: 0.01,
                retryCount: 0,
                retryDelay: 0,
                retryJitter: 0,
            });

            const lock = await noRetryRedlock.acquire([lockKey], ttl);
            this.logger.log(`Lock acquired (no retry) for: ${lockKey}`);
            return lock;
        } catch (error) {
            if (error instanceof ResourceLockedError) {
                this.logger.warn(`Resource already locked: ${lockKey}`);
                return null;
            }
            throw error;
        }
    }
}
