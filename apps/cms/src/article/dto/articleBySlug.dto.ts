import { IsString, IsNotEmpty } from 'class-validator';

export class ArticleBySlug {
  @IsNotEmpty()
  @IsString()
  slug: string;
}
