import { IsBoolean, IsNotEmpty, IsString } from 'class-validator';

export class UpdateUserStatusDto {
  @IsBoolean()
  @IsNotEmpty()
  status: boolean;

  @IsString()
  @IsNotEmpty()
  deactivateReason: string;
}
