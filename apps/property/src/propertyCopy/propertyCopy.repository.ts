import {
  AbstractRepository,
  PropertyCurrentSteps,
  PropertyDocument,
  UserDocument,
  UserSubTypeCode
} from '@app/common';

import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';


@Injectable()
export class PropertyCopyRepository extends AbstractRepository<PropertyDocument> {
  protected readonly logger = new Logger(PropertyCopyRepository.name);

  constructor(
    @InjectModel(PropertyDocument.name)
    PropertyModel: Model<PropertyDocument>,
  ) {
    super(PropertyModel);
  }

  async copyExitingProperty(user: UserDocument, propertySerialId: number, title?: string) {
    const propertyDetails = await this.model.findOne({ propertySerialId: propertySerialId });
    if (!propertyDetails) {
      throw new BadRequestException('Property not found');
    }

    const propertyCreation = {
      title: title ? `${title}` : `${propertyDetails.title}`,
      description: propertyDetails.description,
      propertyTypeId: propertyDetails.propertyTypeId,
      neighbourhood: propertyDetails.neighbourhood,
      propertyOwnerType: propertyDetails.propertyOwnerType,
      propertyOwnerName: propertyDetails.propertyOwnerName,
      propertyOwnerEmail: propertyDetails.propertyOwnerEmail,
      propertyMasterSettingsId: propertyDetails.propertyMasterSettingsId,
      propertyAmenitiesId: propertyDetails.propertyAmenitiesId,
      propertyUniqueId: propertyDetails.propertyUniqueId,
      propertyAccommodationTypeId: propertyDetails.propertyAccommodationTypeId,
      propertyExperienceId: propertyDetails.propertyExperienceId,
      IsSecurityCamera: propertyDetails.IsSecurityCamera,
      IsInstantBooking: propertyDetails.IsInstantBooking,
      propertyStatus: 'draft',
      propertyCurrentStep: PropertyCurrentSteps.PROPERTYTYPE,
      minimumGuestAge: propertyDetails.minimumGuestAge,
      checkIn: propertyDetails.checkIn,
      checkOut: propertyDetails.checkOut,
      countryCode: propertyDetails.countryCode,
      phone: propertyDetails.phone,
      IsDisplayPhone: propertyDetails.IsDisplayPhone,
      checkInMethod: propertyDetails.checkInMethod,
      checkInInstruction: propertyDetails.checkInInstruction,
      otherPropertyAmenities: propertyDetails.otherPropertyAmenities,
      manageServiceType: propertyDetails.manageServiceType,
      hostUserId: user?._id,
      users: {
        userId: user?._id,
        role: UserSubTypeCode.HHHOST,
      },
      bookingExclusiveListing: propertyDetails.bookingExclusiveListing,
      bookingVerifiedProfile: propertyDetails.bookingVerifiedProfile,
      userMapping: user?._id,
      companyId: user?.companyId,
      planType: propertyDetails?.planType,
      defaultPrice: propertyDetails.defaultPrice || 1,
      address: propertyDetails.address,
      files: propertyDetails.files,
      settings: propertyDetails.settings
    };
    console.log("propertyCreation:", propertyCreation);
    const createdProperty = await this.model.create(propertyCreation);
    return {
      _id: createdProperty._id,
      propertySerialId: createdProperty.propertySerialId,
      oldPropertyId: propertyDetails._id,
      propertyCurrentStep: propertyDetails.propertyCurrentStep
    };
  }

}  