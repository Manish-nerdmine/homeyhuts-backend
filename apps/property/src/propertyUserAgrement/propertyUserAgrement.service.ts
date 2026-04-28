import { BadRequestException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom } from 'rxjs';
import dayjs from 'dayjs';
import { PropertyUserAgreementRepository } from './propertyUserAgrement.repository';
import {
  NOTIFICATIONS_SERVICE,
  AUTH_SERVICE,
  MongodbIdDto,
  pdfTemplate,
  PropertyUserAgrmentType,
} from '@app/common';
import { PropertyUserAgrmentDto } from './dto/propertyUserAgrementDto.dto';
import { Inject } from '@nestjs/common';
import { pdfGenerator } from 'apps/booking/src/utils';
import * as handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';
import { PropertyAgreementListDto } from './dto/propertyAgreementList.dto';
@Injectable()
export class PropertyUserAgrmentService {
  constructor(
    private readonly propertyUserAgreementRepository: PropertyUserAgreementRepository,
    @Inject(NOTIFICATIONS_SERVICE)
    private readonly notificationService: ClientProxy,
    private readonly configService: ConfigService,
    @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
  ) {}

  private loadTemplate(templateName: string): Handlebars.TemplateDelegate {
    const templatesFolderPath = path.resolve(__dirname, './templates');
    const templatePath = path.join(templatesFolderPath, templateName);
    const templateSource = fs.readFileSync(templatePath, 'utf8');

    return handlebars.compile(templateSource);
  }

  async createUserAgreement(propertyUserAgreementDto: PropertyUserAgrmentDto) {
    try {
      const data = {
        phone: propertyUserAgreementDto?.phone,
        email: propertyUserAgreementDto?.email,
      };

      const alreadyExist = await this.propertyUserAgreementRepository.checkEmailorPhone(data.email, data.phone);
      if(alreadyExist) {
       return alreadyExist;
      }

      const userData = await lastValueFrom(this.authClient.send('checkEmailorPhone', data));

      let userId = null;

      if (!userData) {
        const createUserData = {
          firstName: propertyUserAgreementDto?.firstName,
          lastName: propertyUserAgreementDto?.lastName,
          phone: propertyUserAgreementDto?.phone,
          countryCode: propertyUserAgreementDto?.countryCode,
          email: propertyUserAgreementDto?.email,
        };

        const createdUser = await lastValueFrom(
          this.authClient.send('createGuestUserAgreements', createUserData),
        );

        userId = createdUser?._id;
      } else {
        userId = userData?._id;
      }

      const propertyUserAgrement = await this.propertyUserAgreementRepository.createUserAgreement(
        propertyUserAgreementDto,
        userId,
      );

      const convertTimeToUTC = dayjs(propertyUserAgrement?.dateTime).utc();
      const formattedDateTime = convertTimeToUTC.tz('Asia/Kolkata').format('DD MMMM YYYY hh:mm A');
      const pageurl = `${this.configService.get('FRONTEND_URL')}managed-by-homeyhuts${propertyUserAgrement?.type === PropertyUserAgrmentType.OTHERSTATE ? '' : '-goa'}/download?id=${propertyUserAgrement?._id}`;

      const propertyUserAgrementMAil = this.notificationService.send('triggerActivity', {
        activity: 'PROPERTY_USER_AGREMENT_MAIL_ADMIN',
        context: {
          toMail: propertyUserAgreementDto.email,
          userAgrementLink: pageurl,
          toAdminMail: this.configService.get('ADMIN_EMAIL'),
          email: propertyUserAgreementDto.email,
          date: formattedDateTime,
          phone: propertyUserAgreementDto.phone,
          address: propertyUserAgreementDto.propertyAddress,
          name: propertyUserAgreementDto.firstName,
          serviceType: propertyUserAgreementDto.serviceType,
        },
      });
      lastValueFrom(propertyUserAgrementMAil);
      return propertyUserAgrement;
    } catch (err) {
      console.log(err, 'Tcp Error');
    }
  }

  async generatePdf({ _id }: MongodbIdDto, res?: any): Promise<void> {
    let htmlContent;
    let getTemplate;

    const propertyAgreementInfo = await this.propertyUserAgreementRepository.findOne({ _id });

    if (!propertyAgreementInfo) {
      throw new BadRequestException('Property agreement not found');
    }

    getTemplate = this.loadTemplate(
      propertyAgreementInfo?.type === PropertyUserAgrmentType.OTHERSTATE
        ? pdfTemplate.propertyUserAgreementReceipt
        : pdfTemplate.propertyUserAgreementGOA,
    );

    const convertTimeToUTC = dayjs(propertyAgreementInfo?.dateTime).utc();
    const formattedDateTime = convertTimeToUTC.tz('Asia/Kolkata').format('DD MMMM YYYY hh:mm A');

    htmlContent = getTemplate({
      name: propertyAgreementInfo?.name,
      email: propertyAgreementInfo?.email,
      phone: propertyAgreementInfo?.phone,
      address: propertyAgreementInfo?.propertyAddress,
      dateTime: formattedDateTime,
      propertyName: propertyAgreementInfo?.propertyName,
    });

    if (res) {
      await pdfGenerator(htmlContent, res);
    } else {
      throw new UnprocessableEntityException('Unable to generate PDF');
    }
  }

  async propertyAgreementList(propertyAgreementListDto: PropertyAgreementListDto) {
    return await this.propertyUserAgreementRepository.propertyAgreementList(
      propertyAgreementListDto,
    );
  }
}
