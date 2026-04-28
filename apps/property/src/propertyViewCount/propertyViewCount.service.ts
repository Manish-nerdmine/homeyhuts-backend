import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { PropertyService } from '../property/property.service';
import { CreatePropertyViewCountDto } from './dto/createPropertyViewCount.dto';
import { PropertyViewCountRepository } from './propertyViewCount.repository';

@Injectable()
export class PropertyViewCountService {
  constructor(private readonly propertyViewCountRepository: PropertyViewCountRepository,
    @Inject(forwardRef(() => PropertyService))
    private readonly propertyService: PropertyService,

  ) { }

  async createPropertyViewCount(createPropertyViewCountDto: CreatePropertyViewCountDto) {
    const propertyCountCheck = await this.getPropertyViewCount(
      createPropertyViewCountDto?.propertyId,
    );

    await this.propertyService.updatePropertyViewCount(createPropertyViewCountDto?.propertyId, true);
    if (propertyCountCheck) {
      const propertyInfoCountValue = propertyCountCheck?.infoViewCount + 1;
      return await this.updatePropertyViewCount(propertyInfoCountValue, propertyCountCheck?._id);
    } else {
      return await this.propertyViewCountRepository.createPropertyInfoViewCount(
        createPropertyViewCountDto,
      );
    }
  }

  async updatePropertyViewCount(infoViewCount: number, _id: Types.ObjectId) {
    await this.propertyService.updatePropertyViewCount(_id, false);
    return await this.propertyViewCountRepository.updatePropertyInfoViewCount(infoViewCount, _id);
  }

  async getPropertyViewCount(propertyId: Types.ObjectId) {
    return await this.propertyViewCountRepository.findOne({ propertyId: propertyId });
  }
}
