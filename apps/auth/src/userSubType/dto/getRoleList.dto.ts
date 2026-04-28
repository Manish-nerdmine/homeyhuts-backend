import { ToBoolean } from '@app/common';
import { IsOptional } from 'class-validator';

export class GetRoleListDto {
  @IsOptional()
  @ToBoolean()
  adminUserOnly?: boolean;
}
