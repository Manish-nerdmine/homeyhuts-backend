import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class MongodbIdDto {
  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  _id: Types.ObjectId;
}
