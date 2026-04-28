import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { Types } from 'mongoose';
import { sendResponse } from '@app/common';

import { HomePageContentRespository } from './homePage.respository';
import { HomePageContentDto } from './dto/homePageDto.dto';
import { OffersDto } from './dto/offerDto.dto';
import { DestinationsDto } from './dto/destinationDto.dto';
import axios from 'axios';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class HomePageContentService {
  constructor(
    private readonly homePageContentRespository: HomePageContentRespository,
    private readonly configService: ConfigService,
  ) {}

  async create(homePageContentDto: HomePageContentDto) {
    const exitingDestination = await this.homePageContentRespository.getAllHomePageContent();

    if (exitingDestination.length > 0) {
      await this.homePageContentRespository.findOneAndUpdate(
        { _id: exitingDestination[0]._id },
        {
          heroSection: homePageContentDto,
        },
      );
      await axios.get(
        `${this.configService.get('FRONTEND_DOMAIN')}api/revalidate/?token=${this.configService.get(
          'FRONTEND_API_TOKEN',
        )}&path=/`,
      );

      return sendResponse('Hero Section  save successfully');
    }

    await this.homePageContentRespository.createHeoSection(homePageContentDto);
    await axios.get(
      `${this.configService.get('FRONTEND_DOMAIN')}api/revalidate/?token=${this.configService.get(
        'FRONTEND_API_TOKEN',
      )}&path=/`,
    );

    return sendResponse('Hero Section save sucessfully ');
  }

  async createOffer(newOffer: OffersDto) {
    const homePageContent = await this.homePageContentRespository.findOne({});
    if (!homePageContent) {
      throw new UnprocessableEntityException('Add Header image and content before add Offers');
    }
    homePageContent.offers = [];
    for (let i = 0; i < newOffer.offer.length; i++) {
      const obj = {
        imageUrl: newOffer.offer[i].imageUrl,
        link: newOffer.offer[i].link,
      };
      homePageContent.offers.push(obj);
    }
    await this.homePageContentRespository.findOneAndUpdate(
      { _id: homePageContent?._id },
      homePageContent,
    );
    await axios.get(
      `${this.configService.get('FRONTEND_DOMAIN')}api/revalidate/?token=${this.configService.get(
        'FRONTEND_API_TOKEN',
      )}&path=/`,
    );

    return homePageContent.offers;
  }

  async createDestination(newDestination: DestinationsDto) {
    const homePageContent = await this.homePageContentRespository.findOne({});
    homePageContent.destinations = [];
    for (let i = 0; i < newDestination.destination.length; i++) {
      const dest = {
        imageUrl: newDestination.destination[i].imageUrl,
        title: newDestination.destination[i].title,
        pathUrl: newDestination.destination[i].pathUrl,
      };
      homePageContent?.destinations.push(dest);
    }
    await this.homePageContentRespository.findOneAndUpdate(
      { _id: homePageContent?._id },
      homePageContent,
    );
    await axios.get(
      `${this.configService.get('FRONTEND_DOMAIN')}api/revalidate/?token=${this.configService.get(
        'FRONTEND_API_TOKEN',
      )}&path=/`,
    );

    return homePageContent.destinations;
  }

  async deleteOfferByIdFromArray(offerId: Types.ObjectId) {
    const existingOffer = await this.homePageContentRespository.getAllHomePageContent();

    if (existingOffer.length === 0) {
      throw new UnprocessableEntityException('HomePageContent not found');
    }

    const updatedOffers = existingOffer[0].offers.filter(
      (offer) => offer._id.toString() !== offerId.toString(),
    );

    if (existingOffer[0].offers.length === updatedOffers.length) {
      throw new UnprocessableEntityException('Offer not found');
    }

    existingOffer[0].offers = updatedOffers;
    await existingOffer[0].save();

    return sendResponse('Offer deleted successfully');
  }

  async deleteDestinationByIdFromArray(destinationId: Types.ObjectId) {
    const existingOffer = await this.homePageContentRespository.getAllHomePageContent();

    if (existingOffer.length === 0) {
      throw new UnprocessableEntityException('HomePageContent not found');
    }

    const updatedOffers = existingOffer[0].destinations.filter((des) => des._id !== destinationId);

    if (existingOffer[0].destinations.length === updatedOffers.length) {
      throw new UnprocessableEntityException('Offer not found');
    }

    existingOffer[0].destinations = updatedOffers;
    await existingOffer[0].save();

    return sendResponse('Offer deleted successfully');
  }

  async getHeroSection() {
    const heroSection = await this.homePageContentRespository.getAllHomePageContent();
    return sendResponse('Hero Section', heroSection[0].heroSection);
  }

  async getOffers() {
    const offer = await this.homePageContentRespository.getAllHomePageContent();
    if (offer.length > 0) {
      return sendResponse('Offer ', offer[0].offers);
    }
    throw new UnprocessableEntityException('Add the offers first');
  }

  async getDestinations() {
    const destination = await this.homePageContentRespository.getAllHomePageContent();
    if (destination.length > 0) {
      const result = {
        _id: destination[0]._id,
        destination: destination[0].destinations,
      };
      return sendResponse('', result);
    }
    return sendResponse(' Add the  Destinations');
  }

  async getHomePage() {
    return this.homePageContentRespository.getHomePage();
  }
}
