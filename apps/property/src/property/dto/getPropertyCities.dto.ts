import { IsString, IsMongoId, IsOptional } from 'class-validator';
import { Types } from 'mongoose';

export class GetPropertyCityDto {
  @IsOptional()
  @IsString()
  @IsMongoId()
  companyId?: Types.ObjectId;
}
