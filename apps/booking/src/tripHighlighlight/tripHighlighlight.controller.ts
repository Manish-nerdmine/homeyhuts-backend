import { Body, Controller, Get, Post } from '@nestjs/common';

import { TripHighlightService } from './tripHighlighlight.service';
import { ApiTags } from '@nestjs/swagger';
import { createTripHighlight } from '../dto/createTripHighlight.dto';
import { MessagePattern } from '@nestjs/microservices';

@ApiTags('Trip Highlight')
@Controller('trip-highlight')
export class RatingController {
  constructor(private readonly tripHighlightService: TripHighlightService) {}

  @MessagePattern('getAllTripHighlights')
  @Get()
  async getAllTripHighlights() {
    return await this.tripHighlightService.getAllTripHighlights();
  }

  @Post()
  async createHighlight(@Body() createTripHighlight: createTripHighlight) {
    return await this.tripHighlightService.createHighlight(createTripHighlight);
  }
}
