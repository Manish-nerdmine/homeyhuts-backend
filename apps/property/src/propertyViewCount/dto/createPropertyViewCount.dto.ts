import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreatePropertyViewCountDto {
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  propertyId: Types.ObjectId;
}
