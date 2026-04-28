import {
  IsOptional,
  IsString,
  IsEnum,
  IsBoolean,
  IsMongoId,
  ArrayMinSize,
  IsNotEmpty,
  IsNumber,
  Validate,
  ValidateIf,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { Types } from 'mongoose';
import { Transform, Type } from 'class-transformer';
import { GstDisplayMode, PropertyCurrentSteps, PropertyOwnerType, PropertyStatusType } from '@app/common';

@ValidatorConstraint({ name: 'IsAgreementSigned', async: false })
export class IsAgreementSigned implements ValidatorConstraintInterface {
  validate(agreedTermsAndConditions: boolean) {
    return agreedTermsAndConditions === true;
  }

  defaultMessage() {
    return 'Terms & Conditions Agreement is Mandatory';
  }
}

export class PropertyDetailDto {
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  propertySerialId?: number;

  @IsString()
  @IsMongoId()
  @IsOptional()
  propertyTypeId?: Types.ObjectId;

  @IsMongoId()
  @IsOptional()
  propertyAccommodationTypeId?: Types.ObjectId;

  @IsOptional()
  @IsEnum(PropertyOwnerType)
  propertyOwnerType?: PropertyOwnerType;

  @IsOptional()
  @IsString()
  propertyOwnerName?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  propertyOwnerEmail?: string;

  @IsString()
  @IsMongoId()
  @IsOptional()
  propertyMasterSettingsId?: Types.ObjectId;

  @IsMongoId({ each: true })
  @ArrayMinSize(0)
  @IsOptional()
  propertyAmenitiesId?: Types.ObjectId[];

  @IsMongoId({ each: true })
  @ArrayMinSize(0)
  @IsOptional()
  propertyUniqueId?: Types.ObjectId[];

  @IsOptional()
  @IsString()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  neighbourhood?: string;

  @IsString()
  @IsOptional()
  checkIn?: Date;

  @IsString()
  @IsOptional()
  checkOut?: Date;

  @IsString()
  @IsOptional()
  countryCode?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsBoolean()
  @IsOptional()
  IsDisplayPhone?: boolean;

  @IsBoolean()
  @IsOptional()
  IsSecurityCamera?: boolean;

  @IsOptional()
  @IsBoolean()
  IsInstantBooking?: boolean;

  @IsString()
  @IsOptional()
  minimumGuestAge?: string;

  @IsString()
  @IsOptional()
  checkInMethod?: string;

  @IsString()
  @IsOptional()
  checkInInstruction?: string;

  @IsString()
  @IsOptional()
  defaultPrice?: string;

  @IsString()
  @IsOptional()
  otherPropertyAmenities?: string;

  @IsNotEmpty()
  @IsEnum(PropertyCurrentSteps)
  propertyCurrentStep: PropertyCurrentSteps;

  @IsOptional()
  @IsEnum(PropertyStatusType)
  propertyStatus?: PropertyStatusType;

  @ValidateIf((o) => !o.propertySerialId)
  @Validate(IsAgreementSigned)
  @IsBoolean()
  agreedTermsAndConditions?: boolean;

  @IsMongoId({ each: true })
  @ArrayMinSize(0)
  @IsOptional()
  propertyExperienceId?: Types.ObjectId[];

  @IsString()
  @IsOptional()
  videoLink?: string;

  @IsString()
  @IsOptional()
  platefrom?: string;

  @IsBoolean()
  @IsOptional()
  gstEnabled?: boolean;

  @IsEnum(GstDisplayMode)
  @IsOptional()
  gstDisplayMode?: GstDisplayMode;

}
