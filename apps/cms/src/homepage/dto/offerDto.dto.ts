import { IsString, IsOptional, IsNotEmpty, IsArray } from 'class-validator';
class OfferDto {
  @IsString()
  @IsOptional()
  link: string;

  @IsString()
  @IsOptional()
  imageUrl: string;
}

export class OffersDto {
  @IsNotEmpty()
  @IsArray()
  offer: OfferDto[];
}
