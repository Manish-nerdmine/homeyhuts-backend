import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';

export class PropertyParamDto {
  @ApiProperty({ description: 'Property identifier', example: '652f34a4624c4f13f085c23b' })
  @IsMongoId({ message: 'propertyId must be a valid MongoDB identifier' })
  propertyId!: string;
}

export class PropertyRatingParamDto extends PropertyParamDto {
  @ApiProperty({ description: 'Unique rating identifier', example: '652f34a4624c4f13f085c23b' })
  @IsMongoId({ message: 'ratingId must be a valid MongoDB identifier' })
  ratingId!: string;
}
