// generate-pdf.dto.ts
import { IsMongoId, IsIn, IsNotEmpty } from 'class-validator';
import { Types } from 'mongoose';

export class GeneratePdfDto {
  @IsNotEmpty()
  @IsMongoId()
  dueId: Types.ObjectId;

  @IsNotEmpty()
  @IsIn(['invoice', 'receipt'])
  type: 'invoice' | 'receipt';
}
