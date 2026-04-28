import { IsNotEmpty, IsOptional, IsString, IsBoolean } from 'class-validator';
import { IsMongoId } from 'class-validator';
import { Types } from 'mongoose';
export class GetPropertyListDto {
  @IsString()
  @IsNotEmpty()
  page?: number;

  @IsString()
  @IsNotEmpty()
  pageSize?: number;

  @IsString()
  @IsOptional()
  sortId?: string;

  @IsString()
  @IsOptional()
  sortBy?: string;

  @IsString()
  @IsOptional()
  search?: string;

  @IsString()
  @IsOptional()
  status?: string;
}

export class GetAdminPropertyManageListDto {
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  hostUserId: Types.ObjectId;
}

export class UpdatePropertyBookingStatusDto {
  @IsString()
  @IsNotEmpty()
  id: Types.ObjectId;

  @IsBoolean()
  @IsNotEmpty()
  bookingStatus: boolean;
}
