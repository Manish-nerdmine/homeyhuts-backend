import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserSubTypeDocument,  UserSubTypeModel} from '../models/userSubType.schema';

@Injectable()
export class UserSubTypeRepository {
  constructor(@InjectModel(UserSubTypeDocument.name) private userSubTypeModel: UserSubTypeModel) {}

  async findAllActive(): Promise<UserSubTypeDocument[]> {
    return await  this.userSubTypeModel.getActive();
  }
}
