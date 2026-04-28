import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyUserAgrementDocument } from '@app/common';
import { PropertyUserAgrmentDto } from './dto/propertyUserAgrementDto.dto';
import { PropertyAgreementListDto } from './dto/propertyAgreementList.dto';

@Injectable()
export class PropertyUserAgreementRepository extends AbstractRepository<PropertyUserAgrementDocument> {
  protected readonly logger = new Logger(PropertyUserAgreementRepository.name);

  constructor(
    @InjectModel(PropertyUserAgrementDocument.name)
    propertyUserAgrment: Model<PropertyUserAgrementDocument>,
  ) {
    super(propertyUserAgrment);
  }

  async createUserAgreement(
    propertyUserAgreementDto: PropertyUserAgrmentDto,
    userId?: Types.ObjectId,
  ) {
    return await this.create({
      ...propertyUserAgreementDto,
      dateTime: new Date(),
      user: userId,
      name: propertyUserAgreementDto?.firstName + ' ' + propertyUserAgreementDto?.lastName,
    });
  }

  async propertyAgreementList(propertyAgreementListDto: PropertyAgreementListDto) {
    const { page, pageSize, search } = propertyAgreementListDto;

    const findCondition = {
      $and: [
        {
          $or: [
            {
              name: {
                $regex: search || '',
                $options: 'i',
              },
            },
            {
              propertyAddress: {
                $regex: search || '',
                $options: 'i',
              },
            },
            {
              email: {
                $regex: search || '',
                $options: 'i',
              },
            },
            {
              phone: {
                $regex: search || '',
                $options: 'i',
              },
            },
          ],
        },
        { status: true },
        {
          deleted: false,
        },
      ],
    };

    const totalCount = await this.model.countDocuments(findCondition).exec();
    const pageTotal = Math.floor((totalCount - 1) / pageSize) + 1;
    const skipCondition = (page - 1) * pageSize;

    const propertyAgreementList = await this.model
      .find(findCondition)
      .collation({ locale: 'en', numericOrdering: true })
      .skip(skipCondition)
      .sort({ _id: -1 })
      .limit(pageSize)
      .exec();

    return {
      data: propertyAgreementList,
      totalCount: totalCount,
      totalPage: +pageTotal,
      pageSize: pageSize,
    };
  }

  async checkEmailorPhone(email: string, phone: string) {
    return await this.model.findOne({
      $or: [
        { email: email },
        { phone: phone },
      ]
    });
  }
}
