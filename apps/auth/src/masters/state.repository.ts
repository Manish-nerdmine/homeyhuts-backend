import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository } from '@app/common';
import { StateDocument } from '@app/common/models/country.schema';

import { GetStateListDto } from './dto/getStateList.dto';

@Injectable()
export class StateRepository extends AbstractRepository<StateDocument> {
  protected readonly logger = new Logger(StateRepository.name);

  constructor(
    @InjectModel(StateDocument.name)
    StateModel: Model<StateDocument>,
  ) {
    super(StateModel);
  }

  async getStateList(getStateListDto: GetStateListDto) {
    const { countryId } = getStateListDto;
    const getStateList = await this.model
      .find({ country: countryId })
      .select(['_id', 'name', 'latitude', 'longitude']);

    return getStateList;
  }

  async getAllStateList(stateId: Types.ObjectId[]) {
    return await this.model
      .find({ _id: { $in: stateId } })
      .select('name')
      .exec();
  }
}
