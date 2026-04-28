import { Module } from '@nestjs/common';
import { PropertyBlockHistoryRepository } from './propertyBlockHistory.repository';
import {
  DatabaseModule,
  PropertyBlockHistoryDocument,
  PropertyBlockHistorySchema,
} from '@app/common';
import { PropertyBlockHistoryService } from './propertyBlockHistory.service';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyBlockHistoryDocument.name, schema: PropertyBlockHistorySchema },
    ]),
  ],
  providers: [PropertyBlockHistoryRepository, PropertyBlockHistoryService],
  exports: [PropertyBlockHistoryService, PropertyBlockHistoryRepository],
})
export class PropertyBlockHistoryModule {}
