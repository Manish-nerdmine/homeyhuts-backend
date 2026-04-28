import { Module } from '@nestjs/common';
import { AdminFeesAndTaxService } from './adminFeesAndTax.service';
import { AdminFeesAndTaxController } from './adminFeesAndTax.controller';
import { DatabaseModule, FeesAndTaxDocument, FeesAndTaxSchema } from '@app/common';
import { AdminFeesAndTaxRepository } from './adminFeesAndTax.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: FeesAndTaxDocument.name, schema: FeesAndTaxSchema }]),
  ],
  controllers: [AdminFeesAndTaxController],
  providers: [AdminFeesAndTaxService, AdminFeesAndTaxRepository],
})
export class AdminFeesAndTaxModule {}
