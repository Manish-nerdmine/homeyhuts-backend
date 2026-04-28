import { BadRequestException, Inject, Injectable, forwardRef } from '@nestjs/common';

import { PropertyFileType } from '@app/common';
import { Types } from 'mongoose';
import { PropertyService } from '../property/property.service';
import { CreatePropertyFileArrayDto } from './dto/createPropertyFiles.dto';
import { DeletePropertyFileDto } from './dto/deletePropertyFiles.dto';
import { GetPropertyFilesDto } from './dto/getPropertyFiles.dto';
import { PropertyFilesRepository } from './propertyFiles.repository';

@Injectable()
export class PropertyFilesService {
  constructor(
    private readonly propertyFilesRepository: PropertyFilesRepository,
    @Inject(forwardRef(() => PropertyService))
    private readonly propertyService: PropertyService,
  ) { }

  // Create Property Image
  async createPropertyFiles(createPropertyFileArrayDto: CreatePropertyFileArrayDto) {
    const getpropertyId = await this.propertyService.getPropertyId({
      propertySerialId: createPropertyFileArrayDto?.propertySerialId,
    });

    if (!getpropertyId) {
      throw new BadRequestException('Property not found');
    }

    const propertyId = getpropertyId?._id;
    const fileList = createPropertyFileArrayDto?.fileList;

    if (fileList.length >= 5) {
      const propertyFilesList = fileList?.map((value) => ({
        ...value,
        name: value?.name,
        type: value?.type,
        fileUrl: value?.fileUrl,
        extension: value?.extension,
        captions: value?.captions,
        fileOrder: value?.fileOrder,
        propertyId: getpropertyId?._id,
      }));

      await this.removePropertyFiles({
        propertyId: propertyId,
      });

      const createPropertyFile =
        await this.propertyFilesRepository.createPropertyFiles(propertyFilesList);

      if (!createPropertyFile) {
        throw new BadRequestException('Property file not created');
      }

      await this.propertyService.updatePropertyFiles(propertyId, createPropertyFile);

      const currentStatus = await this.propertyService.updatePropertyCurrentStep({
        propertySerialId: createPropertyFileArrayDto?.propertySerialId,
        propertyCurrentStep: createPropertyFileArrayDto?.propertyCurrentStep,
        propertyStatus: createPropertyFileArrayDto?.propertyStatus,
      });

      return currentStatus;
    } else {
      throw new BadRequestException('Please upload minimum 5 photos');
    }
  }

  // Remove File
  async removePropertyFiles(deletePropertyFileDto: DeletePropertyFileDto): Promise<any> {
    return await this.propertyFilesRepository.removePropertyFile(deletePropertyFileDto);
  }

  // Create Property Verification Image
  async createPropertyVerificationFiles(createPropertyFileArrayDto: CreatePropertyFileArrayDto): Promise<any> {
    const getpropertyId = await this.propertyService.getPropertyId({
      propertySerialId: createPropertyFileArrayDto?.propertySerialId,
    });
    const propertyId = getpropertyId?._id;
    const fileList = createPropertyFileArrayDto?.fileList;

    await this.removePropertyVerificationFiles({
      propertyId,
    });

    if (fileList?.length) {
      const propertyFilesList = fileList.map((value) => ({
        ...value,
        name: value.name,
        type: value.type,
        fileUrl: value.fileUrl,
        extension: value.extension,
        propertyId,
      }));

      const createPropertyFile =
        await this.propertyFilesRepository.createPropertyFiles(propertyFilesList);

      if (createPropertyFile) {
        return await this.propertyService.updatePropertyCurrentStep({
          propertySerialId: createPropertyFileArrayDto?.propertySerialId,
          propertyCurrentStep: createPropertyFileArrayDto?.propertyCurrentStep,
          propertyStatus: createPropertyFileArrayDto?.propertyStatus,
        });
      }
    }

    return {
      propertySerialId: createPropertyFileArrayDto?.propertySerialId,
      propertyCurrentStep: createPropertyFileArrayDto?.propertyCurrentStep,
      propertyStatus: getpropertyId?.propertyStatus,
      hostUserId: getpropertyId?.hostUserId,
    };
  }

  async removePropertyVerificationFiles(deletePropertyFileDto: DeletePropertyFileDto) {
    return await this.propertyFilesRepository.removePropertyVerificationFile(deletePropertyFileDto);
  }

  // Get Property Image
  async getPropertyFiles(getPropertyFilesDto: GetPropertyFilesDto) {
    const propertyId = await this.propertyService.getPropertyId({
      propertySerialId: getPropertyFilesDto?.propertySerialId,
    });
    if (propertyId) {
      return await this.propertyFilesRepository.getPropertyFiles(propertyId?._id);
    }
    throw new BadRequestException('Property Not Found');
  }

  // Get Property Verification Image
  async getPropertyVerificationFiles(getPropertyFilesDto: GetPropertyFilesDto) {
    const propertyId = await this.propertyService.getPropertyId({
      propertySerialId: getPropertyFilesDto?.propertySerialId,
    });
    if (propertyId) {
      return await this.propertyFilesRepository.getPropertyVerificationFiles(propertyId?._id);
    }
    throw new BadRequestException('Property Not Found');
  }

  // Get Property Cover Image for Manage Listing
  async getPropertyCoverFiles(propertyId) {
    return await this.propertyFilesRepository.getPropertyCoverFiles(propertyId);
  }

  // Save Video Link
  async AddedVideoLink(propertyId: Types.ObjectId, videoLink: string) {
    const propertyFiles = await this.propertyFilesRepository.findOne({
      propertyId: propertyId,
      type: PropertyFileType.PROPERTYVIDEO
    })
    if (propertyFiles) {
      return await this.propertyFilesRepository.findOneAndUpdate(propertyFiles._id, {
        fileUrl: videoLink
      })
    }
    return await this.propertyFilesRepository.create({
      propertyId,
      type: PropertyFileType.PROPERTYVIDEO,
      fileUrl: videoLink,
      name: 'propertyVideo',
      extension: 'mp4',
      captions: '',
      fileOrder: 0
    });
  }
  async copyFiles(
    originalFileList: CreatePropertyFileArrayDto['fileList'],
    newPropertyId: Types.ObjectId,
  ) {
    const newFileList = originalFileList.map(file => ({
      ...file,
      propertyId: newPropertyId,
    }));

    return await this.propertyFilesRepository.createPropertyFiles(newFileList);
  }


  // Get Property Video
  async getPropertyVideo(getPropertyFilesDto: GetPropertyFilesDto) {
    const propertyId = await this.propertyService.getPropertyId({
      propertySerialId: getPropertyFilesDto?.propertySerialId,
    });
    if (propertyId) {
      return await this.propertyFilesRepository.getPropertyVideo(propertyId?._id);
    }
    throw new BadRequestException('Property Not Found');
  }
}
