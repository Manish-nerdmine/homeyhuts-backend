import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Types } from 'mongoose';

// CLuster Mapping
class PropertiesDTO {
  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  hhPropertyId: Types.ObjectId;
}

export class PropertyClusterMappingDTO {
  @IsNotEmpty()
  clusterId?: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  mappingName: string;

  @IsBoolean()
  @IsOptional()
  syncAvailability?: boolean;

  @IsBoolean()
  @IsOptional()
  syncRate?: boolean;

  @ValidateNested()
  @Type(() => PropertiesDTO)
  triggerProperty: PropertiesDTO;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PropertiesDTO)
  affectProperty: PropertiesDTO[];
}
