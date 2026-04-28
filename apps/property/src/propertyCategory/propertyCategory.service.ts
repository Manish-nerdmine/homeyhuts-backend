import { Injectable } from '@nestjs/common';
import { PropertyService } from '../property/property.service';
import { PropertySettingsService } from '../propertySettings/propertySettings.service';
import { PropertyCategoryRepository } from './propertyCategory.repository';

import { sendResponse } from '@app/common';
import { Types } from 'mongoose';
import { AddCategoryDto } from './dto/addCategory.dto';

@Injectable()
export class PropertyCategoryService {
  constructor(
    private readonly propertyAmenitiesRepository: PropertyCategoryRepository,
    private readonly propertyService: PropertyService,
    private readonly propertySettingsService: PropertySettingsService,
  ) { }

  async getCategory() {
    return this.propertyAmenitiesRepository.getCategory();
  }

  async addCategory(propertyId: Types.ObjectId, addCategoryDto: AddCategoryDto) {
    const property = await this.propertyService.getPropertyById(propertyId, 'propertyCategoryId propertySerialId _id settings');
    const featured = property?.settings?.find((item) => item?.propertyMasterSettingsCode === 'featured');

    if (!addCategoryDto?.propertyCategoryId || addCategoryDto?.propertyCategoryId?.toString() === '') {
      await this.propertySettingsService.createPropertySettings({
        propertySerialId: property?.propertySerialId,
        featured: {
          show: false,
          sortOrder: featured?.value?.sortOrder,
        }
      });
      await this.propertyService.removeCategory(propertyId);
      return sendResponse('Category Updated');
    }
    await this.propertySettingsService.createPropertySettings({
      propertySerialId: property?.propertySerialId,
      featured: {
        show: true,
        sortOrder: featured?.value?.sortOrder || 100,
      }
    });

    return await this.propertyService.addCategory(propertyId, addCategoryDto?.propertyCategoryId);
  }
}
