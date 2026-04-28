import { Module } from '@nestjs/common';
import { PropertyExperienceController } from './propertyExperience.controller';
import { PropertyExperienceService} from './propertyExperience.service';
import {PropertyExperienceRepository } from './propertyExperience.repository'
import { DatabaseModule } from '@app/common';
import { PropertyExperienceDocument, PropertyExperienceSchema } from '@app/common';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: PropertyExperienceDocument.name, schema: PropertyExperienceSchema }]),
  ],
  controllers: [PropertyExperienceController],
  providers: [PropertyExperienceService, PropertyExperienceRepository],
  exports: [PropertyExperienceService],
})
export class PropertyExperienceModule {}
