import { Injectable } from '@nestjs/common';
import { PropertyCopyRepository } from './propertyCopy.repository';

@Injectable()
export class PropertyCopyService {
  constructor(private readonly propertyCopyRepository: PropertyCopyRepository, 
  ) {}

  async copyExitingProperty(user: any, propertySerialId: number, title?: string,) {
    return await this.propertyCopyRepository.copyExitingProperty(user, propertySerialId, title);
  }
 
}
