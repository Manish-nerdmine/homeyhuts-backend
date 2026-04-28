import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional, IsString, IsArray, MaxLength, IsBoolean } from 'class-validator';

export class GenerateSeoDto {
  @ApiProperty({ description: 'Property Serial ID' })
  propertySerialId: number;
}

export class GenerateBulkSeoDto {
  @ApiPropertyOptional({ description: 'Limit number of properties to process (for testing)', default: 0 })
  @IsOptional()
  limit?: number;
}

export class UpdateSeoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(70)
  seoTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  metaDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  keywords?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  slug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  canonicalUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  ogTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  ogDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  h1Tag?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  breadcrumb?: string;
}
