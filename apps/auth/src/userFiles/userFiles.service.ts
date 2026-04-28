import { Injectable } from '@nestjs/common';
import { CreateUserFileDto } from './dto/createUserFile.dto';
import { UserFilesRepository } from './userFiles.repository';
import { DeleteUserFileDto } from './dto/deleteUserFile.dto';
import { GetUserFileDto } from './dto/getUserFiles.dto';
import { UserProfileImageDto } from '../users/dto/createUserProfileImage.dto';
import { Types } from 'mongoose';

@Injectable()
export class UserFilesService {
  constructor(private readonly userFilesRepository: UserFilesRepository) {}

  async saveFiles(createUserFileDto: CreateUserFileDto[], userId, fileType) {
    await this.removeFiles({ userId: userId, type: fileType });

    return await this.userFilesRepository.saveFiles(createUserFileDto);
  }

  async removeFiles(deleteUserFileDto: DeleteUserFileDto) {
    return await this.userFilesRepository.removeFiles(deleteUserFileDto);
  }

  async filesList(getUserFileDto: GetUserFileDto) {
    return await this.userFilesRepository.filesList(getUserFileDto);
  }

  async userProfileImage(userId, userProfileImageDto: UserProfileImageDto) {
    return await this.userFilesRepository.userProfileImage(userId, userProfileImageDto);
  }

  async getProfileImage(user: Types.ObjectId, type: string) {
    return await this.userFilesRepository.profileImage(user, type);
  }
}
