import { IsBoolean, IsNotEmpty, IsString, IsMongoId, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ToggleAutoPayDto {
    @ApiProperty()
    @IsBoolean()
    @IsNotEmpty()
    enabled: boolean;
}

export class PayDueDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    dueId: string;
}

export class CreatePaymentLinkDto {
    @ApiProperty({ required: false })
    @IsString()
    @IsOptional()
    dueId?: string;
}
