import {
  DatabaseModule,
  PropertyCategoryDocument,
  PropertyCategorySchema,
} from '@app/common';
import { Module } from '@nestjs/common';
import { PropertyModule } from '../property/property.module';
import { PropertySettingsModule } from '../propertySettings/propertySettings.module';
import { PropertyCategoryController } from './propertyCategory.controller';
import { PropertyCategoryRepository } from './propertyCategory.repository';
import { PropertyCategoryService } from './propertyCategory.service';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyCategoryDocument.name, schema: PropertyCategorySchema },
    ]),
    PropertyModule,
    PropertySettingsModule,
  ],
  controllers: [PropertyCategoryController],
  providers: [PropertyCategoryService, PropertyCategoryRepository],
  exports: []
})
export class PropertyCategoryModule { }
