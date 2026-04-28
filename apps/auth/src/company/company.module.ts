import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import { CompanyDocument, CompanySchema } from '@app/common/models/company.schema';
import { CompanyService } from './company.service';
import { CompanyRespository } from './company.repository';
import { CompanyController } from './company.controller';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: CompanyDocument.name, schema: CompanySchema }]),
  ],
  controllers: [CompanyController],
  providers: [CompanyService, CompanyRespository],
  exports: [CompanyService, CompanyRespository],
})
export class CompanyModule {}
