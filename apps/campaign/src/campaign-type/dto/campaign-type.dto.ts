import { IsString, IsOptional, IsNotEmpty } from 'class-validator';

export class CreateCampaignTypeDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  description?: string;
}
