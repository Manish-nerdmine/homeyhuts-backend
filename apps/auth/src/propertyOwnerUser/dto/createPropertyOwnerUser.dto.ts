import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreatePropertyOwnerDto {
  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  user: Types.ObjectId;
}
