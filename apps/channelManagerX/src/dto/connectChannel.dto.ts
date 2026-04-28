import { IsOptional, IsString, IsUUID, IsNotEmpty } from 'class-validator';

export class ConnectChannelDto {
  @IsUUID()
  property_id: string;

  @IsString()
  redirect_to: string;

  @IsString()
  @IsOptional()
  channel_code?: string;
}

export class AddFullSyncLogsDto {
  @IsString()
  @IsOptional()
  channelId?: string;

  @IsString()
  @IsOptional()
  hhPropertyId?: string;

  @IsString()
  @IsOptional()
  channelName?: string;
  
}
