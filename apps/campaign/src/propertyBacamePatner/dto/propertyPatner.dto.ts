import {
  IsString,
  ArrayMinSize,
  IsOptional,
  ValidateNested,
  IsNotEmpty,
  IsMongoId,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Types } from 'mongoose';

class ReferenceDTO {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  phone?: string;
}

class PropertyManagementDTO {
  @IsString()
  yearsOfExperience: string;

  @IsString({ each: true })
  platforms: string[];

  @IsString()
  computerSkill: string;

  @IsOptional()
  @IsString()
  preferredService?: string;

  @IsOptional()
  @IsString()
  otherSkill?: string;

  @IsOptional()
  @IsString()
  additionalInfo?: string;
}

export class PropertyPartnerListDTO {
  @IsString()
  name: string;

  @IsString()
  email: string;

  @IsString()
  phone: string;

  @IsString()
  address: string;

  @IsString()
  city: string;

  @IsString()
  @IsNotEmpty()
  state: string;

  @IsOptional()
  @IsString()
  companyName?: string;

  @ValidateNested()
  @Type(() => PropertyManagementDTO)
  propertyManagement: PropertyManagementDTO;

  @ValidateNested({ each: true })
  @Type(() => ReferenceDTO)
  @ArrayMinSize(1)
  references: ReferenceDTO[];
}
