import { IsString, IsOptional } from 'class-validator';

export class UpdateVideoDto {
  @IsString()
  @IsOptional()
  name: string;

  @IsString()
  @IsOptional()
  url: string;
}
