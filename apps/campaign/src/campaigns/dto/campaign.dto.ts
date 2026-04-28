import {
  IsString,
  IsBoolean,
  IsOptional,
  IsNumberString,
  IsMongoId,
  IsArray,
  IsEnum,
} from 'class-validator';
import { Types } from 'mongoose';
import { EnumValues } from '../../models';
import { Transform } from 'class-transformer';
export class CampaignDto {
  @IsString()
  fullName: string;

  @IsString()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email: string;

  @IsString()
  ageGroup: string;

  @IsString()
  countryCode: string;

  @IsString()
  contactNumber: string;

  @IsOptional()
  @IsNumberString()
  numberOfPropertiesManaged?: string;

  @IsString()
  managementService: string;

  @IsOptional()
  @IsArray()
  propertyType?: string[];

  @IsOptional()
  @IsArray()
  states?: string[];

  @IsOptional()
  @IsArray()
  cities?: string[];

  @IsOptional()
  @IsBoolean()
  isPropertyOwner?: boolean;

  @IsOptional()
  @IsString()
  propertyManagementName?: string;

  @IsOptional()
  @IsString()
  currentPropertyHostingPlatform?: string;

  @IsOptional()
  @IsEnum(EnumValues)
  serviceProvider?: string;

  @IsOptional()
  @IsEnum(EnumValues)
  needsHelpWithInteriorDesign?: string;

  @IsOptional()
  @IsEnum(EnumValues)
  needsHelpWithProfessionalPhotography?: string;

  @IsBoolean()
  @IsOptional()
  agreement?: boolean;

  @IsString()
  @IsMongoId()
  @IsOptional()
  campaignId?: Types.ObjectId;
}
