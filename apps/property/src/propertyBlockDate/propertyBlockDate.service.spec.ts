import 'reflect-metadata';
import { Types } from 'mongoose';

jest.mock(
  'apps/booking/src/dto/createCancellation.dto',
  () => ({
    CancellationPolicyType: {},
  }),
  { virtual: true },
);

jest.mock('@app/common', () => ({
  BlockDetailsStatus: { SUCCESS: 'SUCCESS', FAILED: 'FAILED' },
  BlockHistoryType: { BOOK: 'BOOK', BLOCK: 'BLOCK' },
  BlockType: {
    BOOKING: 'booking',
    CHANNELMANAGER: 'channelManager',
    BLOCK: 'block',
    ICAL: 'ical',
    OTHEROTA: 'otherOta',
    BOOKING_REQUEST: 'booking_request',
    MANUAL_DIRECT_BOOKING: 'manualDirectBooking',
  },
  BOOKING_SERVICE: 'BOOKING_SERVICE',
  CHANNEL_MANAGER_SERVICE_X: 'CHANNEL_MANAGER_SERVICE_X',
  ClusterBlockDetailsStatus: { CONNECTED: 'CONNECTED' },
  getSpecificDates: jest.fn(() => []),
  PropertyBlockDateDocument: class PropertyBlockDateDocument {},
  PropertyActivityEventType: { AVAILABILITY_UPDATED: 'AVAILABILITY_UPDATED' },
  PropertyActivitySource: { CHANNEL_MANAGER: 'CHANNEL_MANAGER' },
}));

jest.mock(
  'apps/booking/src/utils',
  () => ({
    convertTo24Hour: jest.fn(() => '00:00:00'),
  }),
  { virtual: true },
);

jest.mock('../property/property.repository', () => ({
  PropertyRepository: class {},
}));

jest.mock('../property/property.service', () => ({
  PropertyService: class {},
}));

jest.mock('../propertyBlockHistory/propertyBlockHistory.service', () => ({
  PropertyBlockHistoryService: class {},
}));

jest.mock('../propertyCluster/propertyCluster.service', () => ({
  PropertyClusterService: class {},
}));

jest.mock('../propertyClusterMapping/propertyClusterMapping.service', () => ({
  PropertyClusterMappingService: class {},
}));

jest.mock('./propertyBlockDate.repository', () => ({
  PropertyBlockDateRepository: class {},
}));

import { BlockType } from '@app/common';

import { PropertyBlockDateService } from './propertyBlockDate.service';

describe('PropertyBlockDateService block reason precedence', () => {
  let consoleLogSpy: jest.SpyInstance;

  const createService = () =>
    new PropertyBlockDateService(
      {} as never,
      {
        getPropertyBlockDateList: jest.fn(),
      } as never,
      {
        getPropertyId: jest.fn(),
      } as never,
      {} as never,
      {
        send: jest.fn(),
      } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {
        emit: jest.fn(),
      } as never,
    );

  const createBlock = (overrides: Record<string, any> = {}) => ({
    _id: new Types.ObjectId(),
    startDate: new Date('2026-04-24T00:00:00.000Z'),
    endDate: new Date('2026-04-26T00:00:00.000Z'),
    blockType: BlockType.BLOCK,
    reason: 'Owner blocked',
    propertyId: new Types.ObjectId(),
    blockId: 'block-1',
    status: true,
    deleted: false,
    deletedAt: null,
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
  });

  it('returns the child manual reason when a direct child block overlaps a derived sibling block', async () => {
    const service = createService();
    const propertyId = new Types.ObjectId();
    const manualReason = 'Owner blocked for maintenance';

    (service as any).propertyService.getPropertyId.mockResolvedValue({ _id: propertyId });
    (service as any).propertyBlockDateRepository.getPropertyBlockDateList.mockResolvedValue([
      createBlock({
        propertyId,
        reason: 'Child Listing Blocked',
        blockId: 'propagation-1',
      }),
      createBlock({
        propertyId,
        reason: manualReason,
        blockId: 'manual-1',
      }),
    ]);

    const result = await service.getPropertyBlockDates({ propertySerialId: 5616 } as never);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual(
      expect.objectContaining({
        reason: manualReason,
        blockId: 'manual-1',
        bookingDetail: null,
      }),
    );
  });

  it('keeps the parent derived reason when there is no direct manual override', () => {
    const service = createService();
    const parentId = new Types.ObjectId();

    const resolved = service.resolveBlockDisplayConflicts([
      createBlock({
        propertyId: parentId,
        reason: 'Child Listing Blocked',
        blockId: 'parent-derived',
      }),
    ]);

    expect(resolved).toEqual([
      expect.objectContaining({
        propertyId: parentId,
        reason: 'Child Listing Blocked',
        blockId: 'parent-derived',
      }),
    ]);
  });

  it('replaces overlapping derived cluster coverage in generateParentPropertyBlockDates', async () => {
    const service = createService();
    const propertyId = new Types.ObjectId();
    const existingDerived = createBlock({
      propertyId,
      reason: 'Child Listing Blocked',
      blockId: 'propagation-1',
    });
    const directManual = createBlock({
      _id: new Types.ObjectId(),
      propertyId,
      reason: 'Owner blocked for maintenance',
      blockId: 'manual-1',
    });

    const result = await (service as any).generateParentPropertyBlockDates(
      [existingDerived],
      [directManual],
      new Date('2026-04-24T00:00:00.000Z'),
      new Date('2026-04-26T00:00:00.000Z'),
    );

    expect(result.pullBlockIds.map((id: Types.ObjectId) => id.toString())).toEqual([
      existingDerived._id.toString(),
    ]);
    expect(result.pushBlocks).toEqual([
      expect.objectContaining({
        propertyId,
        reason: 'Owner blocked for maintenance',
        startDate: new Date('2026-04-24T00:00:00.000Z'),
        endDate: new Date('2026-04-26T00:00:00.000Z'),
      }),
    ]);
  });

  it('replaces overlapping derived cluster coverage in generateSinglePropertyBlockDates', () => {
    const service = createService();
    const propertyId = new Types.ObjectId();
    const existingDerived = createBlock({
      propertyId,
      reason: 'Child Listing Blocked',
      blockId: 'propagation-1',
    });

    const result = (service as any).generateSinglePropertyBlockDates(
      [existingDerived],
      new Date('2026-04-24T00:00:00.000Z'),
      new Date('2026-04-26T00:00:00.000Z'),
      {
        blockType: BlockType.BLOCK,
        reason: 'Owner blocked for maintenance',
        bookingId: null,
        blockId: 'manual-1',
      },
      propertyId,
    );

    expect(result.pullBlockIds.map((id: Types.ObjectId) => id.toString())).toEqual([
      existingDerived._id.toString(),
    ]);
    expect(result.pushBlocks).toEqual([
      expect.objectContaining({
        propertyId,
        reason: 'Owner blocked for maintenance',
        startDate: new Date('2026-04-24T00:00:00.000Z'),
        endDate: new Date('2026-04-26T00:00:00.000Z'),
      }),
    ]);
  });
});
