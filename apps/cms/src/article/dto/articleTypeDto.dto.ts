import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetArticleTypeId {
  @IsString()
  @IsOptional()
  articleTypeId?: string;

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
  articleTypeCode?: string;

  @IsString()
  @IsOptional()
  slug?: string;
}
