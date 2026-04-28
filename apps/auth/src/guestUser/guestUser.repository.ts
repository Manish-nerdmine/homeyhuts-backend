import { Injectable, Logger } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository, GuestUserDocument } from '@app/common';

@Injectable()
export class GuestUserRepository extends AbstractRepository<GuestUserDocument> {
  protected readonly logger = new Logger(GuestUserRepository.name);

  constructor(
    @InjectModel(GuestUserDocument.name)
    GuestUserModel: Model<GuestUserDocument>,
  ) {
    super(GuestUserModel);
  }

  async updateGuestUser(_id: Types.ObjectId, data: Partial<GuestUserDocument>) {
    return await this.model.updateOne({ user: _id }, { $set: data }, { lean: true });
  }
}
