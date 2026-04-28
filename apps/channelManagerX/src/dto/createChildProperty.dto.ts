import { IsUUID, IsString, IsMongoId } from 'class-validator';

export class CreateChildPropertyDto {
  @IsUUID()
  @IsString()
  channexPropertyId: string;

  @IsString()
  @IsMongoId()
  hhPropertyId: string;
}
