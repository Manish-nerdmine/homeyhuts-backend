import { IsString, IsOptional } from 'class-validator';

export class UpdateUserAgreementDto {
  @IsOptional()
  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  content: string;
}
