import { BadRequestException, Injectable, Inject, forwardRef  } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';

import { OtpRespository } from './otp.repository';
import { CreateOtpDto, DeleteOtpDto, VerifyOtpDto } from './dto';
import {
  sendResponse,
  NOTIFICATIONS_SERVICE,
  OtpType,
  emailTemplates,
  generateRandoneOtp,
  mobileTestingEmail,
  whatsappTemplates,
} from '@app/common';
import { UsersService } from '../users/users.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class OtpService {
  constructor(
    @Inject(forwardRef(() => UsersService))
    private readonly userService: UsersService,
    private readonly otpRespository: OtpRespository,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    private readonly configService: ConfigService,
  ) {}

  async create(data: CreateOtpDto) {
    if (data?.type === OtpType.Signup || data?.type === OtpType.Verification) {
      if (data?.phone) {
        if (await this.userService.checkUserPhoneExist(data?.phone, data?.countryCode)) {
          throw new BadRequestException('Phone already exists, try login with OTP!');
        }
      }
      if (data?.email) {
        if (await this.userService.checkUserEmailExist(data?.email)) {
          throw new BadRequestException('Email ID already exist, try login with email');
        }
      }
    }

    let getPreviousOtpIfNotExpired = await this.otpRespository.findOne({
      phone: data.phone,
      type: data.type,
      email: data?.email,
    });

    if (getPreviousOtpIfNotExpired?.valiteTill > new Date(Date.now())) {
      throw new BadRequestException('OTP has already been send, kindly wait!');
    } else {
      if (getPreviousOtpIfNotExpired) {
        await this.otpRespository.findOneAndDelete(getPreviousOtpIfNotExpired._id);
      }
      getPreviousOtpIfNotExpired = null;
    }

    let otp;
    if (this.configService.get('ENV') === 'development') {
      otp = this.configService.get('DEFAULT_OTP');
    }

    if (
      data?.email === mobileTestingEmail.email &&
      this.configService.get('ENV') === 'production'
    ) {
      otp = this.configService.get('DEFAULT_OTP');
    }

    if (this.configService.get('ENV') === 'uat') otp = this.configService.get('DEFAULT_OTP');

    if (!otp) {
      otp = getPreviousOtpIfNotExpired?.otp || generateRandoneOtp();
    }

    if (!getPreviousOtpIfNotExpired) {
      await this.otpRespository.create({
        ...data,
        otp,
        valiteTill: new Date(Date.now() + 120000),
      });
    }

    try {
      if (this.configService.get('ENV') === 'development' || this.configService.get('ENV') === 'uat') {
        return sendResponse('Otp Sent Successfully');
      }
      switch (data?.type) {
        case OtpType.Signup:
          if (data?.phone && data?.isEmailOrPhone) {
            // Otp Notification
            this.notificationService.emit('notify_sms', {
              phone: data.phone,
              otp: otp,
              type: data.type,
            });
            try{
              console.log("data.phone", data.phone)
              const notifications =  this.notificationService.send('triggerActivity', {
                activity: 'OTP_SEND_USER',
                context: {
                  toGuestWANumber: data.phone,
                  template: {
                    name: whatsappTemplates.otp_send_user.templateName,
                    language: {
                      code: whatsappTemplates.language,
                    },
                    components: [
                      {
                        type: 'body',
                        parameters: [
                          {
                            type: 'text',
                            text: otp.toString(),
                          },
                        ],
                      },
                      {
                        "type": "button",
                        "sub_type": "url",
                        "index": "0",
                        "parameters": [
                          {
                            "type": "text",
                            "text": otp.toString()
                          }
                        ]
                      }
                    ],
                  },
                },
              });
              await lastValueFrom(notifications);
            }catch(error){
              console.log("error", error)
            }
            
          } else if (data?.email && !data?.isEmailOrPhone) {
            const context = this.notificationService.send('triggerActivity', {
              activity: 'USER_SIGNUP_WITH_EMAIL',
              context: {
                toMail: data?.email,
                otp: otp,
              },
            });
            await lastValueFrom(context);
          }
          break;
        case OtpType.Login:
          if (data?.phone) {
           // Otp Notification
            this.notificationService.emit('notify_sms', {
              phone: data.phone,
              otp: otp,
              type: data.type,
            });
            try{
              console.log("data.phone", data.phone)
              const notifications =  this.notificationService.send('triggerActivity', {
                activity: 'OTP_SEND_USER',
                context: {
                  toGuestWANumber: data.phone,
                  template: {
                    name: whatsappTemplates.otp_send_user.templateName,
                    language: {
                      code: whatsappTemplates.language,
                    },
                    components: [
                      {
                        type: 'body',
                        parameters: [
                          {
                            type: 'text',
                            text: otp.toString(),
                          },
                        ],
                      },
                      {
                        "type": "button",
                        "sub_type": "url",
                        "index": "0",
                        "parameters": [
                          {
                            "type": "text",
                            "text": otp.toString()
                          }
                        ]
                      }
                    ],
                  },
                },
              });
              await lastValueFrom(notifications);
            }catch(error){
              console.log("error", error)
            }
            
          } else if (data?.email) {
            this.notificationService.emit('notify_email', {
              email: data.email,
              data: {
                otp: otp,
              },
              templateName: emailTemplates.loginOtpEmail.name,
              subject: emailTemplates.loginOtpEmail.subject,
            });
          }
          break;
        case OtpType.Verification:
          if (data?.phone) {
            this.notificationService.emit('notify_sms', {
              phone: data.phone,
              otp: otp,
              type: data.type,
            });
            try{
              console.log("data.phone", data.phone)
              const notifications =  this.notificationService.send('triggerActivity', {
                activity: 'OTP_SEND_USER',
                context: {
                  toGuestWANumber: data.phone,
                  template: {
                    name: whatsappTemplates.otp_send_user.templateName,
                    language: {
                      code: whatsappTemplates.language,
                    },
                    components: [
                      {
                        type: 'body',
                        parameters: [
                          {
                            type: 'text',
                            text: otp.toString(),
                          },
                        ],
                      },
                      {
                        "type": "button",
                        "sub_type": "url",
                        "index": "0",
                        "parameters": [
                          {
                            "type": "text",
                            "text": otp.toString()
                          }
                        ]
                      }
                    ],
                  },
                },
              });
              await lastValueFrom(notifications);
            }catch(error){
              console.log("error", error)
            }
          } else if (data?.email) {
            this.notificationService.emit('notify_email', {
              email: data.email,
              data: {
                otp: otp,
              },
              templateName: emailTemplates.loginOtpEmail.name,
              subject: emailTemplates.loginOtpEmail.subject,
            });
          }
          break;
        case OtpType.BookingCancelled:
          if (data?.email) {
            this.notificationService.emit('notify_email', {
              email: data.email,
              data: {
                // userName:,
                otp: otp,
              },
              templateName: emailTemplates.bookingCancelOtp.name,
              subject: emailTemplates.bookingCancelOtp.subject,
            });
          }
          break;
      }
      return sendResponse('Otp Sent Successfully');
    } catch (error) {
      throw new BadRequestException('Otp Not Send');
    }
  }

  async findOne(verifyOtpDto: VerifyOtpDto) {
    return await this.otpRespository.findOne({ ...verifyOtpDto });
  }

  async deleteOtp(deletedOtpDto: DeleteOtpDto) {
    await this.otpRespository.removeExistingOtp(deletedOtpDto);
  }

  async verifyOtp(verifyOtpDto: VerifyOtpDto) {
    const otp = await this.otpRespository.findOne({ ...verifyOtpDto });

    if (!otp) {
      throw new BadRequestException('Invalid OTP');
    }

    return sendResponse('Otp Verified Successfully');
  }
}
