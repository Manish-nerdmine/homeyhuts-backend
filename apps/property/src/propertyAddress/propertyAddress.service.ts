import { AUTH_SERVICE } from '@app/common';
import { BadRequestException, Inject, Injectable, forwardRef } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';

import { Types } from 'mongoose';
import { PropertyService } from '../property/property.service';
import { GetPropertyAddressDto } from './dto/getPropertyAddress.dto';
import { PropertyAddressDto } from './dto/propertyAddress.dto';
import { PropertyAddressRepository } from './propertyAddress.repository';

@Injectable()
export class PropertyAddressService {
  constructor(
    private readonly propertyAddressRepository: PropertyAddressRepository,
    @Inject(forwardRef(() => PropertyService))
    private readonly propertyService: PropertyService,
    @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
  ) { }

  async createAndUpdateAddress(propertyAddressDto: PropertyAddressDto): Promise<any> {
    const getPropertyId = await this.propertyService.getPropertyId({
      propertySerialId: propertyAddressDto?.propertySerialId,
    });
    if (getPropertyId) {
      await this.propertyService.updatePropertyAddress(getPropertyId?._id, propertyAddressDto);
      const checkAddress = await this.propertyAddressRepository.findOne({
        propertyId: getPropertyId?._id,
      });


      if (checkAddress) {
        return await this.updatePropertyAddress(getPropertyId?._id, propertyAddressDto);
      }
      await this.propertyAddressRepository.createAddress(getPropertyId?._id, propertyAddressDto);

      return await this.propertyService.updatePropertyCurrentStep({
        propertySerialId: propertyAddressDto?.propertySerialId,
        propertyCurrentStep: propertyAddressDto?.propertyCurrentStep,
        propertyStatus: propertyAddressDto?.propertyStatus,
      });
    }
    throw new BadRequestException('Property not found,so address not updated');
  }

  async getPropertyAddress(getPropertyAddressDto: GetPropertyAddressDto) {
    const getPropertyId = await this.propertyService.getPropertyId({
      propertySerialId: getPropertyAddressDto?.propertySerialId,
    });
    if (getPropertyId) {
      return await this.propertyAddressRepository.getAddress(getPropertyId?._id);
    }
    throw new BadRequestException('Property not found');
  }

  async updatePropertyAddress(propertyId: Types.ObjectId, propertyAddressDto: PropertyAddressDto): Promise<any> {
    await this.propertyAddressRepository.updatePropertyAddress(propertyId, propertyAddressDto);
    return await this.propertyService.updatePropertyCurrentStep({
      propertySerialId: propertyAddressDto?.propertySerialId,
      propertyCurrentStep: propertyAddressDto?.propertyCurrentStep,
      propertyStatus: propertyAddressDto?.propertyStatus,
    });
  }

  async getPropertyStateCityList() {
    const proeprtyData = await this.propertyService.getPublishedProperty();

    const propertyIds = proeprtyData?.map((el) => el._id);

    const getStateList = await this.propertyAddressRepository.getPropertyStateCityList(propertyIds);

    const stateIds = getStateList?.map((el) => el.state);

    const contextDatas = this.authClient.send('getAllStateCitiesList', stateIds);
    const stateDetails = await lastValueFrom(contextDatas);

    // Create a map for faster lookup of state names
    const stateMap = new Map(stateDetails.map((state) => [state._id, state.name]));

    // Map over getStateList to only include city and stateName
    const cityStateList = getStateList.map((item) => ({
      _id: item._id,
      state: stateMap.get(item.state.toString()) || '',
      city: item.city.trim(),
    }));

    // Removing duplicates and excluding the state ID
    const uniqueCityList = Array.from(
      new Map(cityStateList.map((item) => [item.city + item.state, item])).values(),
    );

    return uniqueCityList;
  }

  async getPropertyChatbotStateCityList() {
    const proeprtyData = await this.propertyService.getPublishedProperty();

    const propertyIds = proeprtyData?.map((el) => el._id);

    const getStateList = await this.propertyAddressRepository.getPropertyStateCityList(propertyIds);

    const stateIds = getStateList?.map((el) => el.state);
    const cityName = getStateList?.map((el) => el.city);

    const contextDatas = this.authClient.send('getAllStateCitiesList', stateIds);
    const stateDetails = await lastValueFrom(contextDatas);

    const stateMap = stateDetails.map((state) => state.name);
    const cityMap = [...new Set(cityName)];

    return { state: stateMap || '', city: cityMap || '' };
  }
}
