import { Injectable, Module } from '@nestjs/common';
import { Redis } from 'ioredis';

@Injectable()
export class RedisService {
  private readonly redisClient: Redis;

  constructor() {
    // UAT Redis Local Service OR Condiotion Change to UAT URL
    const redisUrl = process.env.REDIS_URI || 'redis://<host>:<port>';

    this.redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        return Math.min(times * 50, 2000);
      },
    });

    this.redisClient.on('error', (err) => console.error('Redis Client Error:', err));
    this.redisClient.on('connect', () => console.log('Redis Client Connected'));
  }

  async convertToJSON<T>(value: string): Promise<T | null> {
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }

  async mGet(keys: string[]): Promise<(string | null)[]> {
    if (!keys?.length) return [];

    try {
      return await this.redisClient.mget(keys);
    } catch (error) {
      console.error('Redis MGET error:', error);
      throw error;
    }
  }

  async mGetJSON<T>(keys: string[]): Promise<(T | null)[]> {
    const values = await this.mGet(keys);
    let da = [];
    values.forEach((value) => {
      if (!value) return null;
      try {
        da.push(this.convertToJSON(value) as T);
      } catch {
        da.push(null);
      }
    });

    return await Promise.all(da);
  }

  async mSet(data) {
    try {
      return await this.redisClient.mset(data);
    } catch (error) {
      console.error('Redis MGET error:', error);
      throw error;
    }
  }
}
