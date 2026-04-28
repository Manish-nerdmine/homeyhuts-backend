import { Types } from 'mongoose';
import { IsOptional, IsNotEmpty, IsNumber } from 'class-validator';

export class CreateAdminFeesAndTaxDto {
  @IsNumber()
  @IsNotEmpty()
  serviceFeesPercentage: number;

  @IsNumber()
  @IsNotEmpty()
  amount: Types.Decimal128;

  @IsNumber()
  @IsNotEmpty()
  lesserGst: number;

  @IsNumber()
  @IsOptional()
  greaterGst?: number;
}
