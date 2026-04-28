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
  AUTH_SERVICE: 'AUTH_SERVICE',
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
  convertDateIntoDays: jest.fn(),
  generateRandomString: jest.fn(() => 'ABCDE'),
  guestRoleId: 'guestRoleId',
  HOST_IT_YOURSELF: 'HOST_IT_YOURSELF',
  longTermCancellationPolicy: {},
  NOTIFICATIONS_SERVICE: 'NOTIFICATIONS_SERVICE',
  PlanTypes: {},
  PropertyCurrentSteps: {},
  PropertyFileType: {},
  PropertyStatusType: {},
  sendResponse: jest.fn(),
  standardCancellationPolicy: {},
  TRAVEL_AGENT_SERVICE: 'TRAVEL_AGENT_SERVICE',
  travelAgentCode: {},
  UserSubTypeCode: {},
  PropertyActivityEventType: { AVAILABILITY_UPDATED: 'AVAILABILITY_UPDATED' },
  PropertyActivitySource: { CHANNEL_MANAGER: 'CHANNEL_MANAGER' },
  BlockDetailsStatus: { SUCCESS: 'SUCCESS', FAILED: 'FAILED' },
  BlockHistoryType: { BOOK: 'BOOK', BLOCK: 'BLOCK' },
  ClusterBlockDetailsStatus: { CONNECTED: 'CONNECTED' },
  getSpecificDates: jest.fn(() => []),
  PropertyBlockDateDocument: class PropertyBlockDateDocument {},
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

jest.mock('../propertyAddress/propertyAddress.service', () => ({
  PropertyAddressService: class {},
}));

jest.mock('../propertyFiles/propertyFiles.service', () => ({
  PropertyFilesService: class {},
}));

jest.mock('../propertySettings/propertySettings.service', () => ({
  PropertySettingsService: class {},
}));

jest.mock('../accommodationType/accommodationType.service', () => ({
  PropertyAccommodationTypeService: class {},
}));

jest.mock('../adminFeesAndTax/adminFeesAndTax.service', () => ({
  AdminFeesAndTaxService: class {},
}));

jest.mock('../chatBotUserQueries/chatBotUserQueries.service', () => ({
  ChatBotUserQueriesService: class {},
}));

jest.mock('../propertyAmenities/propertyAmenities.service', () => ({
  PropertyAmenitiesService: class {},
}));

jest.mock('../propertyCluster/propertyCluster.service', () => ({
  PropertyClusterService: class {},
}));

jest.mock('../propertyLike/propertyLike.service', () => ({
  PropertyLikeService: class {},
}));

jest.mock('../propertyManagePrice/propertyManagePrice.service', () => ({
  PropertyManagePriceService: class {},
}));

jest.mock('../propertyMasterSettings/propertyMasterSettings.service', () => ({
  PropertyMasterSettingsService: class {},
}));

jest.mock('../propertyShareCount/propertyShareCount.service', () => ({
  PropertyShareCountService: class {},
}));

jest.mock('../propertyType/propertyType.service', () => ({
  PropertyTypeService: class {},
}));

jest.mock('../propertyUnique/propertyUnique.service', () => ({
  PropertyUniqueService: class {},
}));

jest.mock('../propertyViewCount/propertyViewCount.service', () => ({
  PropertyViewCountService: class {},
}));

jest.mock('../propertyCopy/propertyCopy.service', () => ({
  PropertyCopyService: class {},
}));

jest.mock('../trip-rating/trip-rating.service', () => ({
  TripRatingService: class {},
}));

jest.mock('../propertySeo/propertySeo.service', () => ({
  PropertySeoService: class {},
}));

jest.mock('@app/common/models/propertyActivityLog.schema', () => ({
  PropertyActivityLogDocument: class PropertyActivityLogDocument {},
}));

jest.mock('../propertyBlockDate/propertyBlockDate.service', () => ({
  PropertyBlockDateService: class {},
}));

jest.mock('dayjs', () => {
  const actualDayjs = jest.requireActual('dayjs');
  return {
    __esModule: true,
    default: actualDayjs,
  };
});

jest.mock('exceljs', () => ({
  Workbook: class Workbook {},
}));

import { BlockType } from '@app/common';

import { PropertyService } from './property.service';

describe('PropertyService getAllPropertyBlocks', () => {
  const createPropertyService = (propertyRepository: any, propertyBlockDateService: any) =>
    new PropertyService(
      {} as never,
      {} as never,
      {} as never,
      propertyRepository as never,
      {} as never,
      propertyBlockDateService as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {
        send: jest.fn(),
      } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {
        emit: jest.fn(),
      } as never,
      {} as never,
    );

  const resolveBlockDisplayConflicts = (blocks: any[]) => {
    const manualBlocks = blocks.filter(
      (block) =>
        block.blockType === BlockType.BLOCK &&
        !block.bookingId &&
        block.reason !== 'Child Listing Blocked' &&
        block.reason !== 'Parent Listing Blocked',
    );

    return blocks.filter((block) => {
      if (
        block.blockType !== BlockType.BLOCK ||
        block.bookingId ||
        (block.reason !== 'Child Listing Blocked' && block.reason !== 'Parent Listing Blocked')
      ) {
        return true;
      }

      return !manualBlocks.some(
        (manualBlock) =>
          manualBlock.propertyId.toString() === block.propertyId.toString() &&
          new Date(manualBlock.startDate).getTime() < new Date(block.endDate).getTime() &&
          new Date(manualBlock.endDate).getTime() > new Date(block.startDate).getTime(),
      );
    });
  };

  const createBlock = (propertyId: Types.ObjectId, reason: string, blockId: string) => ({
    _id: new Types.ObjectId(),
    propertyId,
    startDate: new Date('2026-04-24T00:00:00.000Z'),
    endDate: new Date('2026-04-26T00:00:00.000Z'),
    blockType: BlockType.BLOCK,
    reason,
    blockId,
    status: true,
    deleted: false,
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('keeps sibling children isolated while preserving the parent derived reason', async () => {
    const parentId = new Types.ObjectId();
    const childOneId = new Types.ObjectId();
    const childTwoId = new Types.ObjectId();

    const propertyRepository = {
      getAllPropertyList: jest.fn().mockResolvedValue([
        { _id: childOneId, propertySerialId: 1001 },
        { _id: childTwoId, propertySerialId: 1002 },
        { _id: parentId, propertySerialId: 3003 },
      ]),
    };

    const propertyBlockDateService = {
      getBlockDateList: jest.fn(async (propertyId: Types.ObjectId) => {
        if (propertyId.toString() === childOneId.toString()) {
          return [];
        }

        if (propertyId.toString() === childTwoId.toString()) {
          return [
            createBlock(childTwoId, 'Child Listing Blocked', 'propagation-1'),
            createBlock(childTwoId, 'Owner blocked for maintenance', 'manual-1'),
          ] as never;
        }

        return [createBlock(parentId, 'Child Listing Blocked', 'parent-derived-1')] as never;
      }),
      resolveBlockDisplayConflicts: jest.fn(resolveBlockDisplayConflicts),
    };

    const service = createPropertyService(propertyRepository, propertyBlockDateService);

    const result = await service.getAllPropertyBlocks(
      {
        from: '2026-04-24',
        to: '2026-04-25',
      } as never,
      {} as never,
    );

    expect(result[1001].blocks).toEqual({});
    expect(result[1002].blocks['2026-04-24']).toEqual({
      blockId: 'manual-1',
      reason: 'Owner blocked for maintenance',
    });
    expect(result[3003].blocks['2026-04-24']).toEqual({
      blockId: 'parent-derived-1',
      reason: 'Child Listing Blocked',
    });
    expect(propertyBlockDateService.resolveBlockDisplayConflicts).toHaveBeenCalledTimes(3);
  });
});
