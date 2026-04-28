import { ArrayNotEmpty, IsArray, IsNotEmpty, IsNumber, IsString } from 'class-validator';

export class UpdateManagePriceRatesDto {
  @IsString()
  @IsNotEmpty()
  hhPropertyId: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  dates: string[];

  @IsNumber()
  price: number;
}

