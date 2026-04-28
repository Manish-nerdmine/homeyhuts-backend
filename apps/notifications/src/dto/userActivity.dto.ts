import { IsEnum } from 'class-validator';

export enum MessageType {
  EMAIL = 'email',
  SMS = 'sms',
  WHATSAPP = 'whatsapp',
}

export class UserActivityResponseDto {
  @IsEnum(MessageType)
  type: string;

  code: string;
  message: string;
  status: boolean;
  error?: any;
}
