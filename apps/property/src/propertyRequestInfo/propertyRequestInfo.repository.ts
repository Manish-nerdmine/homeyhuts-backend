import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { Injectable, Logger, Inject, BadRequestException } from '@nestjs/common';
import {
  AbstractRepository,
  AUTH_SERVICE,
  NOTIFICATIONS_SERVICE,
  emailTemplates,
} from '@app/common';
//prettier-ignore
import { 
  PropertyVerificationRequestDocument
 } from '@app/common/models/propertyVerificationRequest.schema';
import { PropertyVerificationReasonDto } from './dto/createPropertyRequestInfo.dto';
import { PropertyRepository } from '../property/property.repository';
import { MessageToHostDto } from './dto/createMessageToHost.dto';

@Injectable()
export class PropertyRequestInfoRepository extends AbstractRepository<PropertyVerificationRequestDocument> {
  protected readonly logger = new Logger(PropertyRequestInfoRepository.name);

  constructor(
    @InjectModel(PropertyVerificationRequestDocument.name)
    PropertyRequestVerificationModel: Model<PropertyVerificationRequestDocument>,
    private readonly propertyRepository: PropertyRepository,
    @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
  ) {
    super(PropertyRequestVerificationModel);
  }

  async propertyVerificationReason(propertyVerificationReasonDto: PropertyVerificationReasonDto) {
    const { propertySerialId, propertyCurrentStep, reason } = propertyVerificationReasonDto;

    const getpropertyDetail = await this.propertyRepository.getPropertyBySerialId({
      propertySerialId,
    });

    if (getpropertyDetail) {
      const context = this.authClient.send('getUserList', getpropertyDetail?.hostUserId);
      const hostUserList = await lastValueFrom(context);

      const conditions = {
        $and: [
          { propertyId: { $eq: getpropertyDetail?._id } },
          { propertyCurrentStep: { $eq: propertyCurrentStep } },
        ],
      };

      const update = {
        $set: {
          status: false,
        },
      };

      const options = {
        new: true,
      };

      await this.model.findOneAndUpdate(conditions, update, options);

      const propertyRequestInfo = await this.model.create({
        propertyId: getpropertyDetail?._id,
        propertyCurrentStep: propertyCurrentStep,
        reason: reason,
      });

      this.notificationService.emit('notify_email', {
        email: hostUserList[0].email,
        data: {
          username: hostUserList[0]?.middleName
            ? `${hostUserList[0]?.firstName} ${hostUserList[0]?.middleName} ${hostUserList[0]?.lastName}`
            : `${hostUserList[0]?.firstName} ${hostUserList[0]?.lastName}`,
          propertySerialId: propertySerialId,
          message: reason,
        },
        templateName: emailTemplates.requestAddtionalInfo.name,
        subject: emailTemplates.requestAddtionalInfo.subject,
      });

      return propertyRequestInfo;
    }
    throw new BadRequestException('Property not found value not updated');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars

  async messageToHost(messageToHostDto: MessageToHostDto, userEmail: string) {
    const { propertySerialId, reason } = messageToHostDto;

    const getpropertyDetail = await this.propertyRepository.getPropertyBySerialId({
      propertySerialId,
    });



    if (getpropertyDetail) {
      const hostDetails = await this.authClient.send(
        'getUserById',
        getpropertyDetail?.users[0].userId,
      );
      const hostUser = await lastValueFrom(hostDetails);

      const context = {
        toHostMail: hostUser.email,
        hostName: hostUser.firstName,
        message: reason,
      };

      const contextNotification = this.notificationService.send('triggerActivity', {
        activity: 'ADMIN_MESSAGE_TO_HOST',
        context: context,
      });
      await lastValueFrom(contextNotification);

    }
  }

  async getVerificationRequestInfo(propertyId: Types.ObjectId) {
    const conditions = {
      $and: [{ propertyId: { $eq: propertyId } }, { status: { $eq: true } }],
    };

    return await this.model.find(conditions).exec();
  }
}
