import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, PipelineStage, Types } from 'mongoose';

import { AbstractRepository, UserSubTypeDocument, UserSubTypeCode } from '@app/common';


import { GetRoleListDto } from './dto/getRoleList.dto';

@Injectable()
export class UserSubTypeRespository extends AbstractRepository<UserSubTypeDocument> {
  protected readonly logger = new Logger(UserSubTypeDocument.name);
  constructor(@InjectModel(UserSubTypeDocument.name) userSubTypeModel: Model<UserSubTypeDocument>) {
    super(userSubTypeModel);
  }

  getUserSubTypes(getRoleListDto: GetRoleListDto) {
    const roleListPipeLine: PipelineStage[] = [
      {
        $lookup: {
          from: 'usertypedocuments',
          localField: 'userType',
          foreignField: '_id',
          as: 'userType',
        },
      },
      {
        $unwind: {
          path: '$userType',
          preserveNullAndEmptyArrays: true,
        },
      },
    ];

    if (getRoleListDto?.adminUserOnly) {
      roleListPipeLine.push({
        $match: {
          'userType.code': 'admin',
        },
      });
    }

    if (!getRoleListDto?.adminUserOnly) {
      roleListPipeLine.push({
        $match: {
          $or: [
            {
              'userType.code': 'host',
            },
            {
              'userType.code': 'guest',
            },
            {
              'userType.code': 'travelAgent',
            },
          ],
        },
      });
    }

    return this.model.aggregate(roleListPipeLine);
  }

  getUserSubType() {
    return this.model.findOne().populate('userType');
  }

  async getUserSubTypeByCode(code: string){
    return this.model.findOne({code}).populate('userType');
  }

  async isPropertyOwner(userSubTypeId: Types.ObjectId) {
    const userSubType = await this.model.findOne({ _id: userSubTypeId });
    if(userSubType && userSubType?.code === 'property_owner'){
      return true;
    }
    return false;
  }

}
