// PropertyBecomePartnerDocumentDTO.ts
import { IsString, IsNumber, ArrayMinSize, ValidateNested, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';
import { Types } from 'mongoose';

export class PropertyInformationDTO {
  @IsString()
  @IsOptional()
  propertyType: string;

  @IsString()
  @IsOptional()
  address: string;

  @IsString()
  @IsOptional()
  state: string;

  @IsString()
  @IsOptional()
  city: string;

  @IsString()
  @IsOptional()
  propertyOwner: string;

  @IsString()
  @IsOptional()
  business: string;

  @IsString()
  @IsOptional()
  propertyPlatform: string;

  @IsString()
  @IsOptional()
  link: string;
}

export class PropertyBecomePartnerDocumentDTO {
  @IsString()
  @IsOptional()
  firstName: string;

  @IsString()
  @IsOptional()
  lastName: string

  @IsString()
  @IsOptional()
  phone: string;

  @IsString()
  @IsOptional()
  email: string;

  @IsString()
  @IsOptional()
  countryCode: string;

  @IsString()
  @IsOptional()
  propertyService: string;

  @IsString()
  @IsOptional()
  otp?: string;

  @IsNumber()
  @IsOptional()
  propertyManage: number;

  @IsString()
  @IsOptional()
  serviceProvider: string;

  @IsString()
  @IsOptional()
  propertyCampaignId: Types.ObjectId;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => PropertyInformationDTO)
  @ArrayMinSize(0)
  propertyInformation?: PropertyInformationDTO[];
}
