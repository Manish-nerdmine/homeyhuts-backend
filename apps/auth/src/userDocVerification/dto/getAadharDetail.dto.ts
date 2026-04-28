import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class GetAadharDetailDto {
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  userId: Types.ObjectId;
}
