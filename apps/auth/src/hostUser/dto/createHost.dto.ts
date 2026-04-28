import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreateHostDto {
  @IsString()
  @IsNotEmpty()
  userType: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  userSubType: Types.ObjectId;

  @IsString()
  @IsOptional()
  agreementCode: string;
}
