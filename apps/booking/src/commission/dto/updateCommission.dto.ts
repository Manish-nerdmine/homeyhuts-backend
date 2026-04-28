import { IsBoolean, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class UpdateCommissionValues {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  value?: Types.Decimal128;

  @IsBoolean()
  @IsOptional()
  isPercentage?: boolean;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  commissionId: Types.ObjectId;
}
