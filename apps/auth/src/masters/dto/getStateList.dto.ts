import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';

export class GetStateListDto {
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  countryId: string;
}
