import { forwardRef, Module } from '@nestjs/common';
import { PropertyClusterMappingService } from './propertyClusterMapping.service';
import { PropertyClusterMappingController } from './propertyClusterMapping.controller';
import { DatabaseModule, PropertyClusterMapping, PropertyClusterMappingSchema } from '@app/common';
import { PropertyClusterMappingRepository } from './propertyClusterMapping.repository';
import { PropertyClusterModule } from '../propertyCluster/propertyCluster.module';
import { PropertyModule } from '../property/property.module';
import { PropertyService } from '../property/property.service';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyClusterMapping.name, schema: PropertyClusterMappingSchema },
    ]),
    forwardRef(() => PropertyClusterModule),
    forwardRef(() => PropertyModule),
  ],
  controllers: [PropertyClusterMappingController],
  providers: [
    PropertyClusterMappingService,
    PropertyClusterMappingRepository,
    // PropertyService,
    // PropertyClusterService,
  ],
  exports: [PropertyClusterMappingService, PropertyClusterMappingRepository],
})
export class PropertyClusterMappingModule {}
