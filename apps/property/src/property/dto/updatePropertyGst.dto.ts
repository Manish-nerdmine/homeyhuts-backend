import { IsBoolean, IsEnum, IsNotEmpty, IsNumber, ValidateIf } from 'class-validator';
import { Type } from 'class-transformer';
import { GstDisplayMode } from '@app/common';

export class UpdatePropertyGstDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsBoolean()
  @IsNotEmpty()
  gstEnabled: boolean;

  @ValidateIf((o) => o.gstEnabled === true)
  @IsEnum(GstDisplayMode)
  @IsNotEmpty()
  gstDisplayMode?: GstDisplayMode;
}
