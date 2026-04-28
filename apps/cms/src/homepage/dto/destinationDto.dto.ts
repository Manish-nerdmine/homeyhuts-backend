import { IsNotEmpty, IsString, IsArray } from 'class-validator';
class DestinationDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsNotEmpty()
  @IsString()
  imageUrl: string;

  @IsNotEmpty()
  @IsString()
  pathUrl: string;
}

export class DestinationsDto {
  @IsNotEmpty()
  @IsArray()
  destination: DestinationDto[];
}
