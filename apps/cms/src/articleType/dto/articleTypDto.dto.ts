import { IsString, IsNotEmpty } from 'class-validator';

export class ArticleTypeDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  code: string;
}
