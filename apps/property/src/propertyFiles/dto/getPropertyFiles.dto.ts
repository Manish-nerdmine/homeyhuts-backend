import { Type } from 'class-transformer';
import { IsNotEmpty, IsNumber } from 'class-validator';

export class GetPropertyFilesDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;
}
