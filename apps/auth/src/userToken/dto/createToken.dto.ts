import { TokenType } from '@app/common';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreateTokenDto {
  @IsString()
  @IsNotEmpty()
  user: Types.ObjectId;

  @IsEnum(TokenType)
  @IsNotEmpty()
  tokenType: TokenType;
}
