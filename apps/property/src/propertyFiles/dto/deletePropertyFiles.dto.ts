import { IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class DeletePropertyFileDto {
  @IsString()
  @IsNotEmpty()
  propertyId: Types.ObjectId;
}
