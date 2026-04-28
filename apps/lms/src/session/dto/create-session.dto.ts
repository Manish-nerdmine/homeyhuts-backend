import { Type } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

class SessionDetail {
  @IsString()
  @IsNotEmpty()
  title: string;
}

export class CreateSessionDto {
  @Type(() => SessionDetail)
  en: SessionDetail;

  @Type(() => SessionDetail)
  hi: SessionDetail;
}
