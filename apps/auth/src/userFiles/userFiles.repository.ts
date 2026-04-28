import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, sendResponse } from '@app/common';
import { UserFileType, UserFilesDocument } from '@app/common/models/userFiles.schema';
import { DeleteUserFileDto } from './dto/deleteUserFile.dto';
import { GetUserFileDto } from './dto/getUserFiles.dto';
import { UserProfileImageDto } from '../users/dto/createUserProfileImage.dto';

@Injectable()
export class UserFilesRepository extends AbstractRepository<UserFilesDocument> {
  protected readonly logger = new Logger(UserFilesRepository.name);

  constructor(
    @InjectModel(UserFilesDocument.name)
    UserFilesModel: Model<UserFilesDocument>,
  ) {
    super(UserFilesModel);
  }

  async saveFiles(userDetails: any) {
    const saveFileUrl = await this.model.create(userDetails);
    return saveFileUrl;
  }

  async removeFiles(deleteUserFileDto: DeleteUserFileDto) {
    const { userId, type } = deleteUserFileDto;
    const deleteCondition = { user: userId, type };

    await this.model.deleteMany(deleteCondition);
  }

  async filesList(getUserFileDto: GetUserFileDto) {
    return this.model.find({ user: getUserFileDto.userId, type: getUserFileDto.type }).exec();
  }

  async userProfileImage(userId: Types.ObjectId, userProfileImageDto: UserProfileImageDto) {
    await this.model.findOneAndDelete({ user: userId, type: UserFileType.PROFILE }).exec();

    const profileImage = {
      name: userProfileImageDto?.name,
      fileUrl: userProfileImageDto?.fileUrl,
      user: userId,
      type: UserFileType.PROFILE,
      extension: userProfileImageDto?.extension,
    };

    await this.model.create(profileImage);

    return sendResponse('Profile Picture Updated Successfully');
  }

  async profileImage(user: Types.ObjectId, type: string) {
    return await this.model.findOne({ user: user, type: type }).exec();
  }
}
