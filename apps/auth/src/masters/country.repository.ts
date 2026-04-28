import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { CountryDocument } from '@app/common/models/country.schema';

@Injectable()
export class CountryRepository extends AbstractRepository<CountryDocument> {
  protected readonly logger = new Logger(CountryRepository.name);

  constructor(
    @InjectModel(CountryDocument.name)
    CountryModel: Model<CountryDocument>,
  ) {
    super(CountryModel);
  }

  async getCountryList() {
    const getCountry = await this.model
      .find()
      .select([
        'name',
        'phoneCode',
        'currency',
        'currencySymbol',
        'emoji',
        'latitude',
        'longitude',
      ]);

    return getCountry;
  }

  async getPropertyCountryList() {
    const getCountryList = await this.model
      .findOne({ iso2: 'IN' })
      .select([
        '_id',
        'name',
        'phoneCode',
        'currency',
        'currencySymbol',
        'emoji',
        'latitude',
        'longitude',
      ]);

    return getCountryList;
  }
}
