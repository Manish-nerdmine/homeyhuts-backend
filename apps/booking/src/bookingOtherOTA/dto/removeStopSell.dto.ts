import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class RemoveStopSellDto {
    @IsString()
    @IsOptional()
    sourceBookingId: string;

    @IsString()
    @IsOptional()
    _id?: string; // Booking document ID - to fetch dates for reopening inventory.
    
    // Booking.com booking ID - will extract dates from booking
}
