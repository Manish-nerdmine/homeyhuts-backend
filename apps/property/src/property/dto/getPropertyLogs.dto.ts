import { PropertyActivityEventType } from '@app/common';
import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional } from 'class-validator';

export class GetPropertyLogsDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsDateString()
    fromDate?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsDateString()
    toDate?: string;

    @ApiProperty({ required: false, enum: PropertyActivityEventType })
    @IsOptional()
    @IsEnum(PropertyActivityEventType)
    eventType?: PropertyActivityEventType;
}
