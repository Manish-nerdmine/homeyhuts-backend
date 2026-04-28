import { Type } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

class SessionDetail {
  @IsString()
  @IsNotEmpty()
  title: string;
}

export class UpdateSessionDto {
  @Type(() => SessionDetail)
  @IsOptional()
  en?: SessionDetail;

  @Type(() => SessionDetail)
  @IsOptional()
  hi?: SessionDetail;
}
