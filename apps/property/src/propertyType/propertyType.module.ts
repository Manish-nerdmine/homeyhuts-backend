import { Module } from '@nestjs/common';
import { PropertyTypeService } from './propertyType.service';
import { PropertyTypeController } from './propertyType.controller';
import { PropertyTypeRepository } from './propertyType.repository';
import { DatabaseModule } from '@app/common';
import { PropertyTypeDocument, PropertyTypeSchema } from '@app/common/models/propertyType.schema';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: PropertyTypeDocument.name, schema: PropertyTypeSchema }]),
  ],
  controllers: [PropertyTypeController],
  providers: [PropertyTypeService, PropertyTypeRepository],
  exports: [PropertyTypeService],
})
export class PropertyTypeModule {}
