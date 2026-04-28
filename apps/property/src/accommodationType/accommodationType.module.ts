import { Module } from '@nestjs/common';
import { PropertyAccommodationTypeService } from './accommodationType.service';
import { PropertyAccommodationTypeController } from './accommodationType.controller';
import { AccommodationTypeDocument, AccommodationTypeSchema, DatabaseModule } from '@app/common';
import { PropertyAccommodationTypeRepository } from './accommodationType.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: AccommodationTypeDocument.name, schema: AccommodationTypeSchema },
    ]),
  ],
  controllers: [PropertyAccommodationTypeController],
  providers: [PropertyAccommodationTypeService, PropertyAccommodationTypeRepository],
  exports: [PropertyAccommodationTypeService, PropertyAccommodationTypeRepository],
})
export class PropertyAccommodationTypeModule {}
