import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetPropertyWithHostDto {
  @IsArray()
  @IsNotEmpty()
  @Type(() => String)
  propertyIds: string[];

  @IsString()
  @IsOptional()
  selectedAttributes?: string;

  @IsBoolean()
  @IsOptional()
  @Type(() => Boolean)
  needHostDetails?: boolean;
}
