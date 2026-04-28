import { IsString, IsNotEmpty } from 'class-validator';

export class CreateCampaignEntitesDto {
  @IsNotEmpty()
  @IsString()
  campaign_id: string;

  @IsNotEmpty()
  data: { [key: string]: any };

  @IsNotEmpty()
  signature_data: { [key: string]: any };
}
