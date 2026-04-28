import { Injectable } from '@nestjs/common';
import { TripHighlighlightRepository } from './tripHighlighlight.repository';
import { createTripHighlight } from '../dto/createTripHighlight.dto';

@Injectable()
export class TripHighlightService {
  constructor(private readonly tripHighlighlightRepository: TripHighlighlightRepository) {}
  async getAllTripHighlights() {
    return await this.tripHighlighlightRepository.find({});
  }

  async createHighlight(createTripHighlight: createTripHighlight) {
    return await this.tripHighlighlightRepository.create(createTripHighlight);
  }
}
