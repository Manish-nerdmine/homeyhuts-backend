import { Module } from '@nestjs/common';
import { PropertyRequestInfoService } from './propertyRequestInfo.service';
import { PropertyRequestInfoController } from './propertyRequestInfo.controller';
import { PropertyRequestInfoRepository } from './propertyRequestInfo.repository';
import { PropertyModule } from '../property/property.module';
import { DatabaseModule } from '@app/common';
import {
  PropertyVerificationRequestDocument,
  PropertyVerificationRequestSchema,
} from '@app/common/models/propertyVerificationRequest.schema';

@Module({
  imports: [
    PropertyModule,
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyVerificationRequestDocument.name, schema: PropertyVerificationRequestSchema },
    ]),
  ],
  controllers: [PropertyRequestInfoController],
  providers: [PropertyRequestInfoService, PropertyRequestInfoRepository],
})
export class PropertyRequestInfoModule {}
