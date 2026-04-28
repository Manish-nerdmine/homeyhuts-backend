import { Types } from 'mongoose';
import { IsEnum, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { QueryFrom, QueryStatus } from '@app/common/models/chatBotUserQueries.schema';

export class CreateUserQueryDto {
  @IsMongoId()
  @IsString()
  @IsNotEmpty()
  user: Types.ObjectId;

  @IsMongoId()
  @IsString()
  @IsNotEmpty()
  propertyId: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  query: string;

  @IsString()
  @IsOptional()
  answer?: string;

  @IsEnum(QueryStatus)
  @IsOptional()
  queryStatus?: QueryStatus;

  @IsMongoId()
  @IsString()
  @IsNotEmpty()
  assignedTo: Types.ObjectId;

  @IsMongoId()
  @IsOptional()
  resolvedBy?: Types.ObjectId;

  @IsEnum(QueryFrom)
  @IsOptional()
  queryFrom?: QueryFrom;
}
