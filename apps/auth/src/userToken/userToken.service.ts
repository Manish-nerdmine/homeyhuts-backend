import { Injectable } from '@nestjs/common';
import { UserTokenRespository } from './userToken.respository';
import { v4 as uuidv4 } from 'uuid';
import { CreateTokenDto } from './dto/createToken.dto';
import { DeleteTokenDto } from './dto/deleteToken.dto';
import { VerifyToken } from './dto/verifyToken.dto';

@Injectable()
export class UserTokenService {
  constructor(private readonly userTokenRespository: UserTokenRespository) {}

  async create(data: CreateTokenDto) {
    await this.deleteToken({ user: data.user, tokenType: data.tokenType });
    const createdToken = await this.userTokenRespository.create({
      user: data.user,
      token: uuidv4(),
      tokenType: data?.tokenType,
    });

    return createdToken;
  }

  async findOne(verifyOtpDto: VerifyToken) {
    return await this.userTokenRespository.findOne({ ...verifyOtpDto });
  }

  async deleteToken(deleteTokenDto: DeleteTokenDto) {
    await this.userTokenRespository.removeExistingToken(deleteTokenDto);
  }

  async checkToken(token: string) {
    return await this.userTokenRespository.findOne({ token: token });
  }
}
