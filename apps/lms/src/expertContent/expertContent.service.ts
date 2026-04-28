import { Injectable } from '@nestjs/common';
import { ExportsContentRepository } from './expertContent.repository';

@Injectable()
export class ExpertContentService {
  constructor(private readonly exportsContentRepository: ExportsContentRepository) {}

  async getByCode(code: string) {
    return await this.exportsContentRepository.getByCode(code);
  }
}
