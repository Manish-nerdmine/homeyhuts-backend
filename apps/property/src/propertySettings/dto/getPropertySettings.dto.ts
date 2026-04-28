import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class GetPropertySettingsDto {
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  propertyId: Types.ObjectId;
}
