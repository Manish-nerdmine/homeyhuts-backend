import { Type } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';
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

export class CreateChapterDto {
  @IsString()
  @IsNotEmpty()
  sessionId: Types.ObjectId;

  @Type(() => ChapterDetail)
  en: ChapterDetail;

  @Type(() => ChapterDetail)
  hi: ChapterDetail;
}
