import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class DeleteBookingComBookingsDto {
   @IsString()
   @IsOptional()
   sourceBookingId?: string;

   @IsString()
   @IsOptional()
   _id?: string;
}   
