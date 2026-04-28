import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsEmpty, IsBoolean, IsOptional } from 'class-validator';
import { Types } from 'mongoose'

export class uploadFilesDto {
  @ApiProperty({ type: 'array', items: { type: 'string', format: 'binary' } })
  @IsNotEmpty()
  files: any[];
}

export class uploadFilesWithSizeDto {
  @IsOptional()
  @IsString()
  propertyId?: Types.ObjectId;

  @IsOptional()
  @IsString()
  itsPropertyImage?: string;
}
