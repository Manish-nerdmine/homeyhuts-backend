import { Type } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class GetPropertyBlockDateDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;
}

export class GetPropertyBlockHistoryDto {
  @IsString()
  @IsNotEmpty()
  @Type(() => String)
  propertyId: string;
}

export class GetPropertyBlockDateQueryDto {
  @IsString()
  @IsOptional()
  @Type(() => String)
  year?: string;
}
