import { IsString, IsNotEmpty } from 'class-validator';

export class ArticleByCode {
  @IsNotEmpty()
  @IsString()
  code: string;
}
