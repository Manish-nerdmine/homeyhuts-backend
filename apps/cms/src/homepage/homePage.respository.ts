import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AbstractRepository, HomePageContentDocument } from '@app/common';
import { HomePageContentDto } from './dto/homePageDto.dto';
import { OffersDto } from './dto/offerDto.dto';
import { DestinationsDto } from './dto/destinationDto.dto';
@Injectable()
export class HomePageContentRespository extends AbstractRepository<HomePageContentDocument> {
  protected readonly logger = new Logger(HomePageContentRespository.name);

  constructor(
    @InjectModel(HomePageContentDocument.name)
    HomePageContentModel: Model<HomePageContentDocument>,
  ) {
    super(HomePageContentModel);
  }

  async createHeoSection(homePageContentDto: HomePageContentDto) {
    return await this.model.create({ heroSection: homePageContentDto });
  }

  async getHomePage() {
    return await this.model.findOne({});
  }

  async createNewOffer(offerDto: OffersDto) {
    return await this.model.create({ offers: [offerDto] });
  }

  async createDestination(homePageContentDestinationDto: DestinationsDto) {
    return await this.model.create(homePageContentDestinationDto);
  }

  async getHomepageContentById(_id: Types.ObjectId) {
    return await this.model.findById({ _id: _id });
  }

  async getAllHomePageContent() {
    return await this.model.find();
  }

  async findOneAndUpdateOffer(_id: Types.ObjectId, offerDto: OffersDto) {
    return await this.model.findByIdAndUpdate({ _id: _id }, { ...offerDto });
  }
}
