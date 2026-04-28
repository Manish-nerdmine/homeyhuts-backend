import { Types } from 'mongoose';
import { IsString, IsNotEmpty, IsOptional, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
class Attachment {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  url?: string;
}
export class ArticleDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  short_description?: string;

  @IsNotEmpty()
  @IsString()
  thumb_nail: string;

  @IsOptional()
  @IsString()
  banner?: string;

  @IsOptional()
  @IsString()
  video_link?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Attachment)
  @IsOptional()
  attachment?: Attachment[];

  @IsNotEmpty()
  @IsString()
  articlesTypeId: Types.ObjectId;
}
