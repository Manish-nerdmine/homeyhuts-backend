import { IsNotEmpty, IsNumber, IsString } from 'class-validator';

export class ChatBotUserQueryDto {
  @IsNumber()
  @IsNotEmpty()
  propertySerialId: number;

  @IsString()
  @IsNotEmpty()
  content: string;
}
