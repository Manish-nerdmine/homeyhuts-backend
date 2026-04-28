import { TokenType } from '@app/common';
import { IsEnum, IsNotEmpty, IsString, IsUUID } from 'class-validator';
import { Types } from 'mongoose';

export class VerifyToken {
  @IsString()
  @IsNotEmpty()
  user?: Types.ObjectId;

  @IsEnum(TokenType)
  @IsNotEmpty()
  tokenType: TokenType;

  @IsUUID()
  @IsNotEmpty()
  token: string;
}
