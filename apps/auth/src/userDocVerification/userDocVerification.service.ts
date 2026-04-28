import {
  AadharVerificationConfig,
  NOTIFICATIONS_SERVICE,
  RequestContextService,
  VerificationStatusType,
  sendResponse,
  whatsappTemplates,
} from '@app/common';
import axios from 'axios';
import { lastValueFrom } from 'rxjs';
import {
  BadRequestException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { UserFileType } from '@app/common/models/userFiles.schema';
import { ClientProxy } from '@nestjs/microservices';

import { UsersRepository } from '../users/users.repository';
import { UserFilesService } from '../userFiles/userFiles.service';

import { GetAadharDetailDto } from './dto/getAadharDetail.dto';
import { CreateAadharSubmitDto } from './dto/createAadharSubmit.dto';
import { GetVerificationInfoDto } from './dto/getVerificationInfo.dto';
import { UpdateUserVerificationDto } from './dto/updateUserVerification.dto';
import { CreateAadharVerificationDto } from './dto/createAadharVerification.dto';
import { UserDocVerificationRepository } from './userDocVerification.repository';
import { CreateUserDocVerificationFileDto } from './dto/createUserDocVerificationFiles.dto';

@Injectable()
export class UserDocVerificationService {
  constructor(
    private readonly userFilesService: UserFilesService,
    private readonly usersRepository: UsersRepository,
    private readonly userDocVerificationRepository: UserDocVerificationRepository,
    private readonly requestContextService: RequestContextService,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
  ) {
    axios.defaults.baseURL = AadharVerificationConfig.url;
    axios.defaults.headers.common['Authorization'] = `Bearer ${AadharVerificationConfig.Token}`;
  }

  //Generate OTP
  async generateOTP(createAadharVerificationDto: CreateAadharVerificationDto) {
    try {
      
      const verifyAadhar = await axios.post(`api/v1/aadhaar-v2/generate-otp`, {
        id_number: createAadharVerificationDto.aadharNumber,
      });
      return verifyAadhar?.data;
    } catch (error) {
      if (error.response.data.status_code === 422) {
        throw new BadRequestException('Incorrect aadhaar');
      }
      throw new BadRequestException('Your previous verification request didn’t complete successfully. Please wait 10 minutes and try again.');
    }
  }

  //Check OTP for Aadhar
  async submitOTP(user, createAadharSubmitDto: CreateAadharSubmitDto) {
    try {
      const userDoc = await this.usersRepository.findOne({_id: user._id, verificationStatus: VerificationStatusType.SUBMITTED})
      if(userDoc){
        throw new UnprocessableEntityException("User Details already submitted ")
      }
      const checkAadhar = await axios.post(`api/v1/aadhaar-v2/submit-otp`, {
        client_id: createAadharSubmitDto.clientId,
        otp: createAadharSubmitDto.otp,
      });

      if (!checkAadhar.data) {
        throw new UnprocessableEntityException('Aadhaar Verification Not Completed');
      }

      checkAadhar.data.data.aadhaar_number = checkAadhar.data.data.aadhaar_number.replace(
        /^(\d{8})/,
        'XXXXXXXX',
      );

      // Store the modified data in the database
      await this.userDocVerificationRepository.createAadharDetail(user._id, checkAadhar.data);

      await this.usersRepository.updateUserVerified(user._id, {
        verificationStatus: VerificationStatusType.VERIFIED,
      });
      
      const userDocumentsubmit = this.notificationService.send('triggerActivity', {
        activity: 'USER_DOCUMENT_SUBMIT',
        context: {
          toMail: user.email,
          userName: user?.firstName,
          userEmail: user?.email || '',
          userPhone: user?.phone || '',
        },
      });

      await lastValueFrom(userDocumentsubmit);
      return sendResponse('Aadhaar Verified Successfully');
    } catch (error) {
      console.log("error", error);

      if(error.response.statusCode === 422){
        throw new BadRequestException(error.response.message);
      }

      if(error.response.data.status_code === 400){
        throw new BadRequestException(error.response.data.message);
      }
      if (error.response.data.status_code === 422) {
        throw new BadRequestException('Incorrect OTP', error.response.data.message);
      }
      throw new BadRequestException(
        'Something went wrong. Please try again after a while',
        error.response.data.message,
      );
    }
  }

  //Get Aadhar Detail for Admin
  async getAadharDetail(getAadharDetailDto: GetAadharDetailDto) {
    const aadharInfo = await this.userDocVerificationRepository.getAadharDetail(getAadharDetailDto);

    const aadhaarNumber = aadharInfo?.dataCollected?.data?.aadhaar_number;

    if (aadharInfo?.dataCollected?.data?.aadhaar_number) {
      aadharInfo.dataCollected.data['aadhaar_number'] = aadhaarNumber?.substring(
        aadhaarNumber?.length - 4,
        aadhaarNumber?.length,
      );
    }

    return aadharInfo;
  }

  //Get User Verification Information
  async getVerificationInfo(getVerificationInfoDto: GetVerificationInfoDto) {
    const currentUser = this.requestContextService.getCurrentUser();

    if (!currentUser?.isAdmin && getVerificationInfoDto?.userId != currentUser?._id) {
      throw new BadRequestException('Verification info not found');
    }

    const fileList = await this.userFilesService.filesList({
      userId: getVerificationInfoDto?.userId,
      type: UserFileType?.VERIFICATION,
    });

    const userVerificationStatus = await this.usersRepository.getUserProfileById({
      _id: getVerificationInfoDto.userId,
    });

    const aadharInfo = await this.getAadharDetail({ userId: getVerificationInfoDto.userId });

    const aadhaarNumber = aadharInfo?.dataCollected?.data?.aadhaar_number;

    return {
      fileList,
      verificationStatus: userVerificationStatus?.verificationStatus,
      aadharNumber: aadhaarNumber?.substring(aadhaarNumber?.length - 4, aadhaarNumber?.length),
    };
  }

  //Admin Check and Update User Verified
  async updateUserVerification(updateUserVerificationDto: UpdateUserVerificationDto) {
    const userDetail = await this.usersRepository.getUserProfileById(
      updateUserVerificationDto?.userId,
    );

    const updateAccountVerificationPayload = {
      verificationStatus: updateUserVerificationDto.status,
      declinedReason:
        updateUserVerificationDto?.status === VerificationStatusType?.PENDING
          ? updateUserVerificationDto?.declinedReason
          : null,
    };

    await this.usersRepository.updateUserAccountVerificationInfo(
      updateUserVerificationDto?.userId,
      updateAccountVerificationPayload,
    );

    if (updateUserVerificationDto?.status === VerificationStatusType?.VERIFIED) {
      try{
      const userAccountApproved = this.notificationService.send('triggerActivity', {
        activity: 'USER_DOCUMENT_APPROVED',
        context: {
          toMail: userDetail?.email,
          userName: userDetail?.firstName,
          toGuestWANumber: userDetail?.phone,
          template: {
            name: whatsappTemplates?.account_Verification.templateName,
            language: {
              code: whatsappTemplates.language
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: userDetail?.firstName,
                  },
                ],
              },
            ],
          }
        },
      });
      await lastValueFrom(userAccountApproved);
    }catch(error){
      console.log(error)
    }
    } else if (updateUserVerificationDto?.status === VerificationStatusType?.PENDING) {
      const userAccountDecline = this.notificationService.send('triggerActivity', {
        activity: 'USER_DOCUMENT_DECLINE',
        context: {
          toMail: userDetail?.email,
          userName: userDetail?.firstName,
          reasons: updateUserVerificationDto?.declinedReason,
        },
      });
      await lastValueFrom(userAccountDecline);
    }

    return sendResponse('user account verification status updated successfully');
  }

  //Click Save Button then Save Files for Host
  async saveFiles(createUserDocVerificationFileDto: CreateUserDocVerificationFileDto) {
    const currentUser = this.requestContextService.getCurrentUser();

    const userId = currentUser?.isAdmin
      ? createUserDocVerificationFileDto?.userId
      : currentUser?._id;

    if (!userId) {
      throw new BadRequestException('User Id not Found');
    }

    const userFilesList = createUserDocVerificationFileDto?.files?.map((value) => ({
      ...value,
      user: userId,
      type: UserFileType.VERIFICATION,
    }));

    await this.userFilesService.saveFiles(userFilesList, userId, UserFileType?.VERIFICATION);

    await this.usersRepository.updateUserVerified(userId, {
      verificationStatus: VerificationStatusType.SUBMITTED,
    });

    if (!currentUser?.isAdmin && currentUser?.verificationStatus !== VerificationStatusType.SUBMITTED) {
      await lastValueFrom(
        this.notificationService.send('triggerActivity', {
          activity: 'USER_DOCUMENT_SUBMIT',
          context: {
            toMail: currentUser?.email,
            userName: currentUser?.firstName,
            userEmail: currentUser?.email || '',
            userPhone: currentUser?.phone || '',
          },
        }),
      );
    }

    return sendResponse('Files Saved SuccessFully');
  }
}
