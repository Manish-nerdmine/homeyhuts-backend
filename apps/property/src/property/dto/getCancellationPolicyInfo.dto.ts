import { Type } from 'class-transformer';
import { IsMongoId, IsNotEmpty, IsNumber, IsString, ValidateIf } from 'class-validator';
import { Types } from 'mongoose';

export class GetCancellationPolicyDto {
  @IsNotEmpty()
  @Type(() => Date)
  checkIn: Date;

  @IsNotEmpty()
  @Type(() => Date)
  checkOut: Date;

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  @ValidateIf((o) => !o.propertyId)
  propertySerialId?: number;

  @IsMongoId()
  @IsNotEmpty()
  @ValidateIf((o) => !o.propertySerialId)
  propertyId?: Types.ObjectId;
}
