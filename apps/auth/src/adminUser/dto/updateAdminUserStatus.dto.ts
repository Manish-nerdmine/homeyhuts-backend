import { IsBoolean, IsNotEmpty } from 'class-validator';

export class UpdateAdminUserStatusDto {
  @IsBoolean()
  @IsNotEmpty()
  status: boolean;
}
