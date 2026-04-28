import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, UserBankDetailsDocument } from '@app/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

@Injectable()
export class UserBankRepository extends AbstractRepository<UserBankDetailsDocument> {
  protected readonly logger = new Logger(UserBankRepository.name);

  constructor(
    @InjectModel(UserBankDetailsDocument.name)
    passcodeModel: Model<UserBankDetailsDocument>,
  ) {
    super(passcodeModel);
  }

  async addBankDetails(data: object){
    return await this.model.create(data)
  }

  async updateBankDetails(user: Types.ObjectId, data: object){
    return  await this.model.findOneAndUpdate({ _id: user }, { $set: data }, { new : true });
  
  }
 
}
