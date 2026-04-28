import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RecentSearch, RecentSearchSchema } from '@app/common/models/recentSearch.schema';
import { RecentSearchController } from './recentSearch.controller';
import { RecentSearchService } from './recentSearch.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: RecentSearch.name, schema: RecentSearchSchema },
    ]),
  ],
  controllers: [RecentSearchController],
  providers: [RecentSearchService],
  exports: [RecentSearchService],
})
export class RecentSearchModule {}
