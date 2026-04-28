import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsMongoId,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Types } from 'mongoose';

// Create Property Cluster DTO
class PropertysDto {
  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  hhPropertyId: Types.ObjectId;

  @IsBoolean()
  isParent: boolean;
}

export class CreatePropertyClusterDto {
  @IsString()
  clusterName: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PropertysDto)
  propertyIds: PropertysDto[];
}
