import { Types } from 'mongoose';
import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';

export class DeleteBookedBlockDateDto {
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  propertyId: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  checkInDate: Date;

  @IsString()
  @IsNotEmpty()
  checkOutDate: Date;
}
