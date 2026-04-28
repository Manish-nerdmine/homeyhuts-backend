import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';

import { TripHighlightService } from './tripHighlighlight.service';
import { RatingController } from './tripHighlighlight.controller';
import { TripHighlighlightRepository } from './tripHighlighlight.repository';
import { TripHighlightDocument, TripHighlightsSchema } from '../models';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: TripHighlightDocument.name, schema: TripHighlightsSchema }]),
  ],
  controllers: [RatingController],
  providers: [TripHighlightService, TripHighlighlightRepository],
  exports: [TripHighlightService, TripHighlighlightRepository],
})
export class RatingModule {}
