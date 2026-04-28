import { IsEmail } from 'class-validator';

export class NotifyEmailDto {
  @IsEmail()
  email: string;

  data?: any;

  templateName?: string;

  subject: string;

  text?: string;

  attachment?: string;
}
