import { Types } from 'mongoose';
import { BadRequestException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { HostUserDocument, RequestContextService, getRandomCharacter } from '@app/common';

import { GetHostUserListDto } from './dto/getHostUserList.dto';
import { AddBankDetailsDto } from './dto/addBankDto.dto';
import { PropertyOwnerListDto } from './dto/propertyOwnerList.dto';
import { HostUserRepository } from './hostUser.repository';
import { UserBankService } from '../userBank/userBank.service';
import { CompanyService } from '../company/company.service';
@Injectable()
export class HostUserService {
  constructor(
    private readonly hostUserRepository: HostUserRepository,
    private readonly requestContextService: RequestContextService,
    private readonly userBankService: UserBankService,
    private readonly companyService: CompanyService,
  ) {}

  getHostUserList(getHostUserList: GetHostUserListDto) {
    return this.hostUserRepository.getHostUserList(getHostUserList);
  }
  // Host Created ;
  async createHost(user: Types.ObjectId, isServiceProvider?: boolean, planType?: string) {
    const hostUser = await this.hostUserRepository.findOne({ user: user });
    if (!hostUser) {
      await this.hostUserRepository.create({
        user: user,
        isServiceProvider: isServiceProvider,
        planType: planType,
        hostReferralCode: getRandomCharacter(6),
      });
      // const companyDto = { hostUserId: hostUser?._id };
      // const getCompany = await this.companyService.getCompany(companyDto);

      // if (!getCompany) {
      //    await this.companyService.createCompany({
      //     hostUserId: hostUser?._id,
      //   });
      // }
    }
    return hostUser;
  }

  async addHostBankDetail(addBankDetailsDto: AddBankDetailsDto, hostId: Types.ObjectId) {
    const getCurrentUser = this.requestContextService.getCurrentUser();

    if (!getCurrentUser?.isAdmin && getCurrentUser?._id != hostId) {
      throw new BadRequestException('User not found');
    }

    const userHost = await this.hostUserRepository.findOne({ user: hostId });

    if (!userHost) {
      throw new BadRequestException('HostUser not found');
    }

    if (addBankDetailsDto.accountNumber !== addBankDetailsDto.confirmAccountNumber) {
      throw new UnprocessableEntityException('account Number and confirm account number not match');
    }

    const userBankDetails = await this.userBankService.getBankDetails(hostId);

    const bankDetails = {
      userId: hostId,
      userTypeId: getCurrentUser?.userType?._id,
      userSubTypeId: getCurrentUser?.userSubType?._id,
      bankName: addBankDetailsDto.bankName,
      beneficiary: addBankDetailsDto.beneficiary,
      accountNumber: addBankDetailsDto.accountNumber,
      accountType: addBankDetailsDto.accountType,
      ifscCode: addBankDetailsDto.ifscCode,
      gstNumber: addBankDetailsDto.gstNumber,
      panCard: addBankDetailsDto.panCard,
      address1: addBankDetailsDto.address1,
      address2: addBankDetailsDto.address2,
      city: addBankDetailsDto.city,
      state: addBankDetailsDto.state,
      businessName: addBankDetailsDto.businessName,
      pincode: addBankDetailsDto.pincode,
      country: addBankDetailsDto.country,
      upiId: addBankDetailsDto.upiId,
    };

    if (userBankDetails) {
      return await this.userBankService.updateBankDetails(userBankDetails._id, bankDetails);
    }
    return await this.userBankService.addBankDetails(bankDetails);
  }

  async getHostByUserId(user: Types.ObjectId) {
    const userId = (user as any).user || user;
    return await this.hostUserRepository.findOne({ user: userId });
  }

  async getHostDetail(user: Types.ObjectId) {
    const getCurrentUser = this.requestContextService.getCurrentUser();

    if (!getCurrentUser?.isAdmin && getCurrentUser?._id != user) {
      throw new BadRequestException('Bank detail not found');
    }

    return await this.userBankService.getBankDetails(user);
  }

  async getHostandPropertyOwnerList(propertyOwnerListDto: PropertyOwnerListDto) {
    return await this.hostUserRepository.getHostandPropertyOwnerList(propertyOwnerListDto);
  }

  async updateHostUser(_id: Types.ObjectId, data: Partial<HostUserDocument>) {
    return await this.hostUserRepository.updateHostUser(_id, data);
  }

  async getHostUserDetails(hostId: Types.ObjectId) {
    const hostUser = await this.hostUserRepository.getUserWithHostDetails(hostId);
    return hostUser;
  }

  async getUserWithHostId(hostId: Types.ObjectId) {
    console.log('hostId', hostId);
    const hostUser = await this.hostUserRepository.getUserWithHostId(hostId);
    return hostUser;
  }

  async getUserWithBank(_id: Types.ObjectId) {
    const hostUser = await this.hostUserRepository.getUserBank(_id);
    if (hostUser) {
      const bankDetails = await this.userBankService.getBankDetails(hostUser.user as any);
      return {
        ...hostUser.toObject(),
        bankDetails,
      };
    }
    return hostUser;
  }

  async updateHostSubscriptionStatus(hostId: Types.ObjectId, subscriptionStatus: string) {
    try {
      const hostUser = await this.hostUserRepository.findOne({ _id: hostId });
      if (!hostUser) {
        throw new BadRequestException('Host user not found');
      }

      await this.hostUserRepository.findOneAndUpdate(
        { _id: hostId },
        { subscriptionStatus: subscriptionStatus },
      );

      return {
        success: true,
        message: `Host subscription status updated to ${subscriptionStatus}`,
      };
    } catch (error) {
      console.error('Error updating host subscription status:', error);
      throw error;
    }
  }

  async findHostUserBankDetails(payload: {
    hostUserIds: Types.ObjectId[];
    selectedAttributes: string;
  }) {
    const [hostUser, bankDetails] = await Promise.all([
      this.hostUserRepository.find(
        { user: { $in: payload?.hostUserIds } },
        payload.selectedAttributes,
        {
          path: 'user',
          select: '_id firstName lastName countryCode phone email',
        },
      ),
      this.userBankService.getUserBankDetails(payload?.hostUserIds, 'userId gstNumber'),
    ]);
    const bankMap = new Map(bankDetails.map((bank) => [bank.userId.toString(), bank]));

    hostUser.forEach((host) => {
      host.bankDetails = bankMap.get(host.user._id.toString()) || null;
    });

    return hostUser;
  }
}
