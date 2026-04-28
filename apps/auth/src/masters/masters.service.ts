import { Types } from 'mongoose';
import { Injectable } from '@nestjs/common';

import { GetStateListDto } from './dto/getStateList.dto';
import { CountryRepository } from './country.repository';
import { StateRepository } from './state.repository';
import { GetPropertyStateListDto } from './dto/getPropertyStateList.dto';

@Injectable()
export class MastersService {
  constructor(
    private readonly countryRepository: CountryRepository,
    private readonly stateRepository: StateRepository,
  ) {}

  async getCountryList() {
    return this.countryRepository.getCountryList();
  }

  async getStateList(getStateListDto: GetStateListDto) {
    return this.stateRepository.getStateList(getStateListDto);
  }

  async getPropertyStateList(getPropertyStateListDto: GetPropertyStateListDto) {
    const { stateName } = getPropertyStateListDto;

    const countryValue = await this.countryRepository.getPropertyCountryList();

    const stateValue = await this.stateRepository.getStateList({
      countryId: String(countryValue._id),
    });

    const selectedState = stateValue.find((state) => state.name === stateName);

    if (selectedState) {
      return { state: selectedState, country: countryValue };
    } else {
      return null;
    }
  }

  async getAllStateList(stateId: Types.ObjectId[]) {
    return await this.stateRepository.getAllStateList(stateId);
  }

  async getCountryStateInfo(stateId: Types.ObjectId) {
    const countryValue = await this.countryRepository.getPropertyCountryList();

    const stateValue = await this.stateRepository.getStateList({
      countryId: String(countryValue._id),
    });

    const selectedState = stateValue.find((state) => state._id == stateId);

    if (selectedState) {
      return { stateName: selectedState.name, countryName: countryValue.name };
    } else {
      return null;
    }
  }
}
