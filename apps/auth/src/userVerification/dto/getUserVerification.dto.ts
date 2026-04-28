import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';

export class GetUserVerificationDto {
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  _id: string;
}
