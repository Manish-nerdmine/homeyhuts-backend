import { IsString, IsEnum, IsNotEmpty, IsNumber, IsMongoId, IsOptional } from 'class-validator';
import { Types } from 'mongoose';

export class PropertyCalenderSyncDto {
  @IsNumber()
  @IsNotEmpty()
  propertySerialId: number;

  @IsString()
  @IsNotEmpty()
  url: string;

  @IsNotEmpty()
  @IsString()
  platform: string;

  @IsMongoId()
  @IsOptional()
  ota?: Types.ObjectId;
}
