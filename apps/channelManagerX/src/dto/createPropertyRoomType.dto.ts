import { IsString, IsUUID, IsInt, Min } from 'class-validator';

export class RoomTypeDto {
  @IsUUID()
  property_id: string;

  @IsString()
  title: string;

  @IsInt()
  @Min(1)
  count_of_rooms: number;

  @IsInt()
  @Min(0)
  occ_adults: number;

  @IsInt()
  @Min(0)
  default_occupancy: number;

  @IsInt()
  @Min(0)
  occ_children: number;

  @IsInt()
  @Min(0)
  occ_infants: number;
}

export class CreateRoomTypeDto {
  room_type: RoomTypeDto;
}
