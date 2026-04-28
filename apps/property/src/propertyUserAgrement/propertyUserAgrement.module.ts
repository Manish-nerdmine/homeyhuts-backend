import { Module } from '@nestjs/common';
import { PropertyUserAgrmentService } from './propertyUserAgrement.service';
import { PropertyUserAgrementController } from './propertyUserAgrment.controller'
import { DatabaseModule, PropertyUserAgrementDocument, PropertyUserAgrementSchema } from '@app/common';
import { PropertyUserAgreementRepository } from './propertyUserAgrement.repository'

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyUserAgrementDocument.name, schema: PropertyUserAgrementSchema },
    ]),
  ],
  controllers: [PropertyUserAgrementController],
  providers: [PropertyUserAgrmentService, PropertyUserAgreementRepository],
  exports: [PropertyUserAgrmentService],
})
export class PropertyUserAgrement {}
