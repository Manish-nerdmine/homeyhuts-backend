import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { PropertyLikeRepository } from './propertyLike.repositary';

@Injectable()
export class PropertyLikeService {
  constructor(private readonly propertyLikeRepository: PropertyLikeRepository) {}

 async addLikeProperty(userId: Types.ObjectId, status: boolean, propertyId: Types.ObjectId) {
    return await this.propertyLikeRepository.addLikeProperty(userId, status, propertyId);
  }
}
