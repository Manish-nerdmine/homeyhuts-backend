import { Type } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class PropertyInfoForChatbotDto {
  @IsString()
  @IsNotEmpty()
  checkIn: string;

  @IsString()
  @IsNotEmpty()
  checkOut: string;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  adults?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  children?: number;
}
