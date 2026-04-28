import 'reflect-metadata';
import { Logger } from '@nestjs/common';

import { CACHE_KEYS, CACHE_TTL } from '@app/common/constants';

jest.mock('./adminFeesAndTax.repository', () => ({
  AdminFeesAndTaxRepository: class {},
}));

import { AdminFeesAndTaxService } from './adminFeesAndTax.service';

describe('AdminFeesAndTaxService', () => {
  const repo = {
    createAdminFeesAndTax: jest.fn(),
    getAdminFeesAndTax: jest.fn(),
  };

  const cacheManager = {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
  };

  let service: AdminFeesAndTaxService;
  let loggerWarnSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    service = new AdminFeesAndTaxService(
      repo as never,
      cacheManager as never,
    );
  });

  afterEach(() => {
    loggerWarnSpy.mockRestore();
  });

  it('returns cached admin fees data without querying the repository', async () => {
    const cachedValue = {
      amount: '199.00',
      lesserGst: 12,
      greaterGst: 18,
    };

    cacheManager.get.mockResolvedValue(cachedValue);

    await expect(service.getAdminFeesAndTax()).resolves.toEqual(cachedValue);

    expect(cacheManager.get).toHaveBeenCalledWith(CACHE_KEYS.ADMIN_FEES_AND_TAX);
    expect(repo.getAdminFeesAndTax).not.toHaveBeenCalled();
    expect(cacheManager.set).not.toHaveBeenCalled();
  });

  it('falls back to the repository when cache read throws a Dragonfly loading error', async () => {
    const dbValue = {
      amount: '249.00',
      lesserGst: 5,
      greaterGst: 18,
    };

    cacheManager.get.mockRejectedValue(
      new Error('LOADING Dragonfly is loading the dataset in memory'),
    );
    repo.getAdminFeesAndTax.mockResolvedValue(dbValue);
    cacheManager.set.mockResolvedValue(undefined);

    await expect(service.getAdminFeesAndTax()).resolves.toEqual(dbValue);

    expect(repo.getAdminFeesAndTax).toHaveBeenCalledTimes(1);
    expect(cacheManager.set).toHaveBeenCalledWith(
      CACHE_KEYS.ADMIN_FEES_AND_TAX,
      dbValue,
      CACHE_TTL.TWENTY_FOUR_HOURS,
    );
    expect(loggerWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('cache read failed; continuing without cache'),
    );
  });

  it('returns repository data even when cache warm-up fails', async () => {
    const dbValue = {
      amount: '349.00',
      lesserGst: 5,
      greaterGst: 18,
    };

    cacheManager.get.mockResolvedValue(undefined);
    repo.getAdminFeesAndTax.mockResolvedValue(dbValue);
    cacheManager.set.mockRejectedValue(new Error('connect ETIMEDOUT'));

    await expect(service.getAdminFeesAndTax()).resolves.toEqual(dbValue);

    expect(repo.getAdminFeesAndTax).toHaveBeenCalledTimes(1);
    expect(loggerWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('cache write failed; continuing without cache'),
    );
  });

  it('still returns create result when cache invalidation fails', async () => {
    const payload = {
      serviceFeesPercentage: 10,
      amount: '100',
      lesserGst: 5,
      greaterGst: 18,
    };
    const createdValue = { _id: 'fees-1', ...payload };

    repo.createAdminFeesAndTax.mockResolvedValue(createdValue);
    cacheManager.del.mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(service.createAdminFeesAndTax(payload as never)).resolves.toEqual(createdValue);

    expect(repo.createAdminFeesAndTax).toHaveBeenCalledWith(payload);
    expect(cacheManager.del).toHaveBeenCalledWith(CACHE_KEYS.ADMIN_FEES_AND_TAX);
    expect(loggerWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('cache invalidate failed; continuing without cache'),
    );
  });
});
