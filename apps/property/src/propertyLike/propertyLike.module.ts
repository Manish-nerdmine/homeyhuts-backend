import { Module } from '@nestjs/common';
import { PropertyLikeRepository } from './propertyLike.repositary';
import { DatabaseModule, PropertyLikeDocument, PropertyLikeSchema } from '@app/common';
import { PropertyLikeService } from './propertyLike.service'

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: PropertyLikeDocument.name, schema: PropertyLikeSchema }]),
  ],
  providers: [PropertyLikeRepository, PropertyLikeService],
  exports: [PropertyLikeService, PropertyLikeRepository],
})
export class PropertyLikeModule {}
