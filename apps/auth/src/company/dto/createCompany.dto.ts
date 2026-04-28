import { IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CompanyDto {
  @IsString()
  @IsNotEmpty()
  hostUserId: Types.ObjectId;
}
