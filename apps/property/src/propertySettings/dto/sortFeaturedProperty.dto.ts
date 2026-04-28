import { IsNotEmpty, IsNumber, IsString } from 'class-validator';

export class SortFeaturedPropertyDto {
  @IsString()
  @IsNotEmpty()
  propertyId: string;

  @IsNumber()
  @IsNotEmpty()
  newSortOrder: number;
}
