import { IsNotEmpty, IsString } from 'class-validator';

export class SearchPropertyDto {
  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  page_size: number;

  @IsString()
  @IsNotEmpty()
  ne_lat: string;

  @IsString()
  @IsNotEmpty()
  ne_lng: string;

  @IsString()
  @IsNotEmpty()
  sw_lat: string;

  @IsString()
  @IsNotEmpty()
  sw_lng: string;
}
