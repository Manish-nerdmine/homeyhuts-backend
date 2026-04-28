import { Module } from '@nestjs/common';
import { PropertyCopyService } from './propertyCopy.service'
import { DatabaseModule,PropertyDocument, PropertySchema } from '@app/common';
import {  PropertyCopyRepository } from './propertyCopy.repository';
import { PropertyFilesModule} from '../propertyFiles/propertyFiles.module';
@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: PropertyDocument.name, schema: PropertySchema }]),
    PropertyFilesModule
  ],
  providers: [PropertyCopyRepository, PropertyCopyService],
  exports: [PropertyCopyService, PropertyCopyRepository],
})
export class PropertyCopyModule {}
