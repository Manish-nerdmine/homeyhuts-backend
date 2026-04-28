import { Type } from 'class-transformer';
import { IsNotEmpty, IsNumber } from 'class-validator';

export class GetPropertySerialIdDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;
}
