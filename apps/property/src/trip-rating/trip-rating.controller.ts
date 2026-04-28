import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';

import { AdminAuthGuard, CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';

import { TripRatingService } from './trip-rating.service';
import { CreateTripRatingDto } from './dto/create-trip-rating.dto';
import { UpdateTripRatingDto } from './dto/update-trip-rating.dto';
import { GetTripRatingsQueryDto } from './dto/get-trip-ratings.dto';
import { PropertyParamDto, PropertyRatingParamDto } from './dto/params.dto';

@ApiTags('Trip Rating')
@Controller('trip-rating')
export class TripRatingController {
  constructor(private readonly tripRatingService: TripRatingService) {}

  @ApiBearerAuth()
  //@UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Post('bulk-import')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  bulkImportReviews(
    @CurrentUser() user: UserDocument,
    @UploadedFile() file: any,
  ) {
    return this.tripRatingService.bulkImportReviewsFromExcel(file, user);
  }

  @ApiBearerAuth()
  @UseGuards(PasscodeAuthGuard)
  @Post('properties/:propertyId')
  createRating(
    @Param() { propertyId }: PropertyParamDto,
    @CurrentUser() user: UserDocument,
    @Body() dto: CreateTripRatingDto,
  ) {
    return this.tripRatingService.createRating(propertyId, user, dto);
  }

  @Get('properties/:propertyId')
  getRatings(
    @Param() { propertyId }: PropertyParamDto,
    @Query() query: GetTripRatingsQueryDto,
  ) {
    return this.tripRatingService.getRatings(propertyId, query);
  }

  @ApiBearerAuth()
  @UseGuards(PasscodeAuthGuard)
  @Patch('properties/:propertyId/:ratingId')
  updateRating(
    @Param() params: PropertyRatingParamDto,
    @CurrentUser() user: UserDocument,
    @Body() dto: UpdateTripRatingDto,
  ) {
    return this.tripRatingService.updateRating(params.propertyId, params.ratingId, user, dto);
  }

  @ApiBearerAuth()
  @UseGuards(PasscodeAuthGuard)
  @Delete('properties/:propertyId/:ratingId')
  softDeleteRating(
    @Param() params: PropertyRatingParamDto,
    @CurrentUser() user: UserDocument,
  ) {
    return this.tripRatingService.softDeleteRating(params.propertyId, params.ratingId, user);
  }
}
