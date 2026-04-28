import { Controller, Get, Post, Body, Req, Headers } from '@nestjs/common';
import { RecentSearchService, CreateRecentSearchDto } from './recentSearch.service';
import { RecentSearch } from '@app/common/models/recentSearch.schema';

@Controller('recent-searches')
export class RecentSearchController {
  constructor(private readonly recentSearchService: RecentSearchService) {}

  @Get()
  async getRecentSearches(
    @Req() req: any,
    @Headers('x-session-id') sessionId?: string,
  ): Promise<RecentSearch[]> {
    // Extract user ID from the request if the user is authenticated.
    // Usually injected by an AuthGuard in `req.user`
    const userId = req.user?.id || req.user?._id;
    return this.recentSearchService.getRecentSearches(userId, sessionId);
  }

  @Post()
  async upsertRecentSearch(
    @Req() req: any,
    @Body() dto: CreateRecentSearchDto,
  ): Promise<{ success: boolean }> {
    const userId = req.user?.id || req.user?._id;
    const saveDto = { ...dto, userId };

    // Fallback requirement for anonymous parsing
    if (!saveDto.userId && !saveDto.sessionId) {
      return { success: false };
    }

    const result = await this.recentSearchService.upsertRecentSearch(saveDto);
    return { success: result };
  }

  @Post('merge')
  async mergeSearches(
    @Req() req: any,
    @Body() data: { searches: CreateRecentSearchDto[] },
  ): Promise<{ success: boolean }> {
    const userId = req.user?.id || req.user?._id;

    // Merging requires authentication
    if (!userId) {
      return { success: false };
    }

    const result = await this.recentSearchService.mergeAnonymousToUser(data.searches, userId);
    return { success: result };
  }
}
