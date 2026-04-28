import { IsString, IsNotEmpty, IsOptional, IsMongoId } from 'class-validator';
import { Types } from 'mongoose';
export class VideosDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  url: string;

  @IsString()
  @IsOptional()
  @IsMongoId()
  videoTutorialTypeId: Types.ObjectId;
}
