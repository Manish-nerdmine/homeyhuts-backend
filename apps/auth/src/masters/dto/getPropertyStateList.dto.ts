import { IsNotEmpty, IsString } from 'class-validator';

export class GetPropertyStateListDto {
  @IsString()
  @IsNotEmpty()
  stateName: string;
}
