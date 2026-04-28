import {  IsOptional, IsString, IsNotEmpty } from 'class-validator';
export class PropertyOwnerListDto {

  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  pageSize: number;

  @IsString()
  @IsOptional()
  search?: string;
}
