import { Injectable } from '@nestjs/common';
import { PropertyUniqueRepository } from './propertyUnique.repository';

@Injectable()
export class PropertyUniqueService {
  constructor(private readonly propertyUniqueRepository: PropertyUniqueRepository) {}

  async getPropertyUniqueList() {
    return await this.propertyUniqueRepository.getPropertyUniqueList();
  }

  async getPropertyUniqueListId() {
    return await this.propertyUniqueRepository.getPropertyUniqueListId();
  }
}
