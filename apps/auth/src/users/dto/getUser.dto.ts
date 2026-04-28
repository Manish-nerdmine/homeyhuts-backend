import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class GetUserByIdDto {
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  _id: Types.ObjectId;
}
