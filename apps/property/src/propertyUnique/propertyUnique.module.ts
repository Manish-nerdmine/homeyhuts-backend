import { Module } from '@nestjs/common';
import { PropertyUniqueService } from './propertyUnique.service';
import { PropertyUniqueController } from './propertyUnique.controller';
import { DatabaseModule, PropertyUniqueDocument, PropertyUniqueSchema } from '@app/common';
import { PropertyUniqueRepository } from './propertyUnique.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyUniqueDocument.name, schema: PropertyUniqueSchema },
    ]),
  ],
  controllers: [PropertyUniqueController],
  providers: [PropertyUniqueService, PropertyUniqueRepository],
  exports: [PropertyUniqueService],
})
export class PropertyUniqueModule {}
