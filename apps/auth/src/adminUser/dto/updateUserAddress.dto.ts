import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class UpdateUserAddressDto {
  @IsString()
  @IsNotEmpty()
  addressOne: string;

  @IsString()
  @IsOptional()
  addressTwo?: string;

  @IsString()
  @IsNotEmpty()
  country: string;

  @IsString()
  @IsNotEmpty()
  state: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsString()
  @IsNotEmpty()
  pincode: string;
}
