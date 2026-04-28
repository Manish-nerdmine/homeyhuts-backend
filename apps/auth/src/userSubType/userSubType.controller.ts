import { Types } from 'mongoose';
import { ApiTags } from '@nestjs/swagger';
import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';

import { UserSubTypeService } from './userSubType.service';

@ApiTags('User Sub Type')
@Controller('userSubType')
export class UserSubTypeController {
  constructor(private readonly userSubTypeService: UserSubTypeService) {}

  @MessagePattern('getRole')
  async getRole(@Payload() _id: Types.ObjectId) {
    return await this.userSubTypeService.findOne(_id);
  }


  @MessagePattern('get-host-user-sub-type')
  async getHostUserRole() {
    return await this.userSubTypeService.getHostUserSubType();
  }

  @MessagePattern('get-property-owner-user-sub-type')
  async getPropertyOwnerUserRole() {
    return await this.userSubTypeService.getPropertyOwnerUserSubType();
  }

  @MessagePattern('is-property-owner')
  async isPropertyOwner(@Payload() userSubTypeId: Types.ObjectId) {
    return await this.userSubTypeService.isPropertyOwner(userSubTypeId);
  }
}
