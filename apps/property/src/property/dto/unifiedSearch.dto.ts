import { IsNotEmpty, IsNumber, IsOptional, IsString, MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class UnifiedSearchDto {
  @ApiProperty({ description: 'Search query (property title, city, or location)', minLength: 2 })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  query: string;

  @ApiProperty({ description: 'Max results per category', default: 6, required: false })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  limit?: number = 6;
}
