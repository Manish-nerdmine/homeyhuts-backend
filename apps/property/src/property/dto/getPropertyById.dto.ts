import { IsString, IsNotEmpty, IsMongoId } from 'class-validator';
import { Types } from 'mongoose';

export class GetPropertyIdDto {
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  _id: Types.ObjectId;
}
