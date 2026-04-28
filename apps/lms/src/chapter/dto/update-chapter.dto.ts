import { Type } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';

class ChapterDetail {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  link: string;

  @IsString()
  @IsNotEmpty()
  description: string;
}

export class UpdateChapterDto {
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  sessionId?: Types.ObjectId;

  @Type(() => ChapterDetail)
  @IsOptional()
  en?: ChapterDetail;

  @Type(() => ChapterDetail)
  @IsOptional()
  hi?: ChapterDetail;
}
