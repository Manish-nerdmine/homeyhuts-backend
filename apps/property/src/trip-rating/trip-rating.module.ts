import { Module, forwardRef } from '@nestjs/common';
import { DatabaseModule, PropertyRatingDocument, PropertyRatingSchema } from '@app/common';

import { TripRatingService } from './trip-rating.service';
import { TripRatingController } from './trip-rating.controller';
import { TripRatingRepository } from './trip-rating.repository';
import { PropertyModule } from '../property/property.module';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyRatingDocument.name, schema: PropertyRatingSchema },
    ]),
    forwardRef(() => PropertyModule),
  ],
  controllers: [TripRatingController],
  providers: [TripRatingService, TripRatingRepository],
  exports: [TripRatingService, TripRatingRepository],
})
export class TripRatingModule {}
