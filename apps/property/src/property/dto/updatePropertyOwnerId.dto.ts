import { Types } from 'mongoose';
import { Type } from 'class-transformer';
import { IsArray, ValidateNested } from 'class-validator';
import { IsString, IsNotEmpty, IsMongoId } from 'class-validator';

export class PropertyOwnerIdDto {
  @IsNotEmpty()
  @IsString()
  @IsMongoId()
  userId: Types.ObjectId;

  @IsNotEmpty()
  @IsString()
  role: string;
}

export class UpdatePropertyOwnerIdDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PropertyOwnerIdDto)
  @IsNotEmpty()
  users: PropertyOwnerIdDto[];
}
