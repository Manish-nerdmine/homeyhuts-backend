import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetArticleSlugDto {
  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  pageSize: number;

  @IsString()
  @IsOptional()
  search?: string;

  @IsString()
  @IsOptional()
  slug?: string;
}
