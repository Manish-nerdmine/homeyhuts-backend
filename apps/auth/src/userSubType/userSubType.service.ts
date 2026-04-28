import { Injectable } from '@nestjs/common';
import { UserSubTypeRespository } from './userSubType.respository';
import { Types } from 'mongoose';
import { UserSubTypeDocumentType, UserSubTypeCode } from '@app/common';

import { GetRoleListDto } from './dto/getRoleList.dto';

@Injectable()
export class UserSubTypeService {
  constructor(private readonly userSubTypeRespository: UserSubTypeRespository) {}

  async findAll(getRoleListDto: GetRoleListDto) {
    return await this.userSubTypeRespository.getUserSubTypes(getRoleListDto);
  }

  async findOne(userSubType: Partial<UserSubTypeDocumentType>) {
    return await this.userSubTypeRespository.findOne(userSubType);
  }

  
  async getHostUserSubType() {
    return await this.userSubTypeRespository.getUserSubTypeByCode(UserSubTypeCode.HHHOST);
  }

  async getPropertyOwnerUserSubType() {
    return await this.userSubTypeRespository.getUserSubTypeByCode( UserSubTypeCode.PROPERTY_OWNER);
  }

  async isPropertyOwner(userSubTypeId: Types.ObjectId) {
    return await this.userSubTypeRespository.isPropertyOwner(userSubTypeId);
  }
}