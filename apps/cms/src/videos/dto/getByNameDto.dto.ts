import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetSearchByName {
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

  @IsString()
  @IsNotEmpty()
  videoTutorialTypeId?: string;
}
