import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { BlockType, generateRandomString } from '@app/common';
import { parseExternalCalendarData } from '../utils';
import { PropertyCalenderSyncRepository } from './propertyCalenderSync.repository';
import { PropertyService } from '../property/property.service';
import { OtherOtaMasterRepository } from './otherOTAmaster.repository';
import { PropertyBlockDateService } from '../propertyBlockDate/propertyBlockDate.service';
import { PropertyCalenderSyncDto } from './dto/propertyCalenderSync.dto';
import { GetPropertyCalenderDto } from './dto/getpropertyCalender.dto';
import { Types } from 'mongoose';
import axios from 'axios';
import dayjs from 'dayjs';

@Injectable()
export class PropertyCalenderSyncService {
  constructor(
    private readonly propertyCalenderSyncRepository: PropertyCalenderSyncRepository,
    private readonly otherOtaMasterRepository: OtherOtaMasterRepository,
    private readonly propertyService: PropertyService,
    private readonly propertyBlockDateService: PropertyBlockDateService,
  ) {}

  async addCanlenderSync(propertyCalenderSyncDto: PropertyCalenderSyncDto) {
    const propertyDetails = await this.propertyService.getPropertyBySerialId({
      propertySerialId: propertyCalenderSyncDto.propertySerialId,
    });

    if (!propertyDetails) {
      throw new NotFoundException('Property not found');
    }

    const checkPropertyCalender = await this.propertyCalenderSyncRepository.getPropertyCalendercheck(propertyCalenderSyncDto.url);
    if (checkPropertyCalender) {
      throw new BadRequestException('Ota Link already exist');
    }
  
    // const otherOtaMaster = await this.propertyCalenderSyncRepository.find({
    //   propertyId: propertyDetails?._id,
    //   ota: propertyCalenderSyncDto?.ota,
    //   status: true,
    // });
    // if (otherOtaMaster.length > 0) {
    //   throw new BadRequestException('Ota already exist');
    // }
    const otaBlockId = generateRandomString(5);
    const calenderSync = await this.propertyCalenderSyncRepository.addUrl(
      propertyDetails._id,
      propertyCalenderSyncDto,
      otaBlockId,
    );

    try {
      // Fetch calendar data from external URL
      const response = await axios({
        method: 'GET',
        url: propertyCalenderSyncDto.url,
        // headers: {
        //   'User-Agent': 'HomeyHuts-Calendar-Sync/1.0',
        //   Accept: 'text/calendar',
        // },
        // timeout: 10000,
      });
      // Parse the iCal data to extract relevant event details
      const events = parseExternalCalendarData(response.data);

     // Process each event and create block dates
  //     for (const event of events) {
  //       const correctedEndDate = new Date(event.end);
  // correctedEndDate.setDate(correctedEndDate.getDate() - 1);
  //       const blockDateDto = {
  //         propertyId: propertyDetails._id,
  //         propertySerialId: propertyDetails.propertySerialId,
  //         startDate: event,
  //         endDate: correctedEndDate,
  //         reason: `Imported from ${propertyCalenderSyncDto?.platform}`,
  //         status: true,
  //         blockType: 'block' as BlockType,
  //         blockId: otaBlockId,
  //       };
     // Process each event and create block dates
  //     for (const event of events) {
  //       const correctedEndDate = new Date(event.end);
  // correctedEndDate.setDate(correctedEndDate.getDate() - 1);
  //       const blockDateDto = {
  //         propertyId: propertyDetails._id,
  //         propertySerialId: propertyDetails.propertySerialId,
  //         startDate: event,
  //         endDate: correctedEndDate,
  //         reason: `Imported from ${propertyCalenderSyncDto?.platform}`,
  //         status: true,
  //         blockType: 'block' as BlockType,
  //         blockId: otaBlockId,
  //       };

      

  //     //Check and create block date for the property
  //    await this.propertyBlockDateService.updateBookingBlockDate(blockDateDto);
  //     }
      

  //     //Check and create block date for the property
  //    await this.propertyBlockDateService.updateBookingBlockDate(blockDateDto);
  //     }

      const blockDates = events.flatMap((event) => {
              const correctedEndDate = new Date(event.end);
  correctedEndDate.setDate(correctedEndDate.getDate() - 1);
        const startDate = new Date(event.start);
        const endDate = new Date(event.end);

       // endDate.setDate(endDate.getDate() - 1);
        console.log("endDate ", endDate)

        const dates = [];
        let currentDate = new Date(startDate);

        while (currentDate <= endDate) {
          dates.push(currentDate.toISOString().split('T')[0]);
          currentDate.setDate(currentDate.getDate() + 1);
        }

        return dates;
      });

      const uniqueBlockDates = [...new Set(blockDates)];

      const blockDateDto = {
        dates: uniqueBlockDates,
        propertySerialId: propertyDetails.propertySerialId,
        blockType: 'block' as BlockType,
        reason: `Imported from ${propertyCalenderSyncDto.platform}`,
        blockId: otaBlockId,
      };
      console.log("blockDateDto", blockDateDto)
      console.log("blockDateDto", blockDateDto)

      await this.propertyBlockDateService.createBlockDate(blockDateDto);

      return calenderSync;
    } catch (error) {
      throw new BadRequestException(
        `Failed to import calendar from ${propertyCalenderSyncDto.platform}: ${error.message}`,
      );
    }
  }

  async getPropertyBySerialId(propertyId: Types.ObjectId) {
    return await this.propertyCalenderSyncRepository.find({
      propertyId: propertyId,
      status: true,
    });
  }

  async getCalenderDisconnected(getPropertyCalenderDto: GetPropertyCalenderDto) {
    const data = await this.propertyCalenderSyncRepository.findOne({
      _id: getPropertyCalenderDto?._id,
      status: true,
      deleted: false,
    });
    if (!data) {
      throw new BadRequestException('Sync url not found ');
    }
     await this.propertyBlockDateService.deleteBlockDateBlockId(data?.otaBlockId);

    const getBlockDates = await this.propertyBlockDateService.getBlockDatesUsingBlockId(
      data?.otaBlockId,
    );

    const blockDates: any = getBlockDates.map((block) =>
      dayjs(block.startDate).format('YYYY-MM-DD'),
    );

    if (blockDates.length > 0) {
      await this.propertyBlockDateService.deleteBlockDates({
        dates: blockDates,
        propertyId: data.propertyId,
      });
    }

    return await this.propertyCalenderSyncRepository.getCalenderDisconnected(data?.otaBlockId);
  }

  async calenderSyncGetById(getPropertyCalenderDto: GetPropertyCalenderDto) {
    const data = await this.propertyCalenderSyncRepository.findOne({
      _id: getPropertyCalenderDto?._id,
      status: true,
    });
    if (!data) {
      throw new BadRequestException('Sync url not found');
    }
    const propertyDetails = await this.propertyService.getPropertyById(data?.propertyId);

    if (!propertyDetails) {
      throw new NotFoundException('Property not found');
    }


    try {
      // Fetch calendar data from external URL
      const response = await axios({
        method: 'GET',
        url: data.url,
        // headers: {
        //   'User-Agent': 'HomeyHuts-Calendar-Sync/1.0',
        //   Accept: 'text/calendar',
        // },
        // timeout: 10000,
      });

      await this.propertyBlockDateService.deleteBlockDateBlockId(data?.otaBlockId);

      // Parse the iCal data to extract relevant event details
      const events = parseExternalCalendarData(response.data);
      

      // Process each event and create block dates
      // for (const event of events) {
      //   const blockDateDto = {
      //     propertyId: propertyDetails._id,
      //     propertySerialId: propertyDetails.propertySerialId,
      //     startDate: event.start,
      //     endDate: event.end,
      //     reason: `Imported from ${data?.name}`,
      //     status: true,
      //     blockType: 'block' as BlockType,
      //     blockId: data.otaBlockId,
      //   };

      //   // Check and create block date for the property
      //   await this.propertyBlockDateService.updateBookingBlockDate(blockDateDto);
      // }
      // return data;

      const blockDates = events.flatMap((event) => {
        const correctedEndDate = new Date(event.end);
        correctedEndDate.setDate(correctedEndDate.getDate() - 1);
        const startDate = new Date(event.start);
        const endDate = new Date(event.end);

        //endDate.setDate(endDate.getDate() - 1);

        const dates = [];
        let currentDate = new Date(startDate);

        while (currentDate <= endDate) {
          dates.push(currentDate.toISOString().split('T')[0]);
          currentDate.setDate(currentDate.getDate() + 1);
        }

        return dates;
      });


      const uniqueBlockDates = [...new Set(blockDates)];

      console.log(uniqueBlockDates, 'uniqueBlockDates');

      const blockDateDto = {
        dates: uniqueBlockDates,
        propertySerialId: propertyDetails.propertySerialId,
        blockType: 'block' as BlockType,
        reason: `Imported from ${data.name}`,
        blockId: data.otaBlockId,
      };


      await this.propertyBlockDateService.createBlockDate(blockDateDto);

      return data;
    } catch (error) {
      throw new BadRequestException(
        `Failed to import calendar from ${data.name}: ${error.message}`,
      );
    }
  }

  async getOtherOtaList() {
    return await this.otherOtaMasterRepository.getOtherOtaList();
  }
}
