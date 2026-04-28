import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateIf } from 'class-validator';
import { Types } from 'mongoose';

export enum CancellationPolicyType {
  DEFAULT = 'default',
  CUSTOM = 'custom',
}

export class CreateCancellationDto {
  @IsString()
  @IsNotEmpty()
  cancellationType: string;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsEnum(CancellationPolicyType)
  @IsNotEmpty()
  cancellationPolicy: string;

  @ValidateIf((o) => o.cancellationPolicy == CancellationPolicyType?.CUSTOM)
  @IsNumber()
  @IsNotEmpty()
  customRefundAmount: Types.Decimal128;

  @IsString()
  @IsNotEmpty()
  bookingId: Types.ObjectId;
}
