import { IsNotEmpty, IsString, IsNumber } from 'class-validator';
import { Types } from 'mongoose';

export class CreateUserAddressDto {
  @IsNotEmpty()
  @IsString()
  addressOne: string;

  @IsNotEmpty()
  @IsString()
  addressTwo: string;

  @IsNotEmpty()
  @IsString()
  city: string;

  @IsNotEmpty()
  @IsString()
  state: Types.ObjectId;

  @IsNotEmpty()
  @IsString()
  country: Types.ObjectId;

  @IsNotEmpty()
  @IsNumber()
  pincode: number;
}
