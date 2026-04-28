import { IsNotEmpty, IsString, IsUUID } from 'class-validator';

export class GetPropertyRateInvenotryDto {
  @IsString()
  @IsNotEmpty()
  fromDate: string;

  @IsString()
  @IsNotEmpty()
  toDate: string;

  @IsString()
  @IsNotEmpty()
  @IsUUID()
  propertyId: string;
}

export class GetPropertyRestrictionsDto {
  @IsString()
  @IsNotEmpty()
  fromDate: string;

  @IsString()
  @IsNotEmpty()
  toDate: string;

  @IsString()
  @IsNotEmpty()
  @IsUUID()
  propertyId: string;
}
