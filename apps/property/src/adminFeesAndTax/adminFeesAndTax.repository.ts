import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, FeesAndTaxDocument } from '@app/common';
import { CreateAdminFeesAndTaxDto } from './dto/createAdminFeesAndTax.dto';

@Injectable()
export class AdminFeesAndTaxRepository extends AbstractRepository<FeesAndTaxDocument> {
  protected readonly logger = new Logger(AdminFeesAndTaxRepository.name);

  constructor(
    @InjectModel(FeesAndTaxDocument.name)
    FeesAndTaxModel: Model<FeesAndTaxDocument>,
  ) {
    super(FeesAndTaxModel);
  }

  async createAdminFeesAndTax(createAdminFeesAndTaxDto: CreateAdminFeesAndTaxDto) {
    await this.model.updateMany({}, { $set: { status: false } }).exec();
    return await this.model.create({
      serviceFeesPercentage: createAdminFeesAndTaxDto?.serviceFeesPercentage,
      amount: createAdminFeesAndTaxDto?.amount,
      lesserGst: createAdminFeesAndTaxDto?.lesserGst,
      greaterGst: createAdminFeesAndTaxDto?.greaterGst,
    });
  }

  async getAdminFeesAndTax() {
    const findCondition = {
      status: true,
    };

    const documents = await this.model.findOne(findCondition).exec();

    const formattedDocuments = {
      ...documents?.toObject(),
      amount: documents?.amount ? parseFloat(documents.amount.toString()).toFixed(2) : 0,
    };

    return formattedDocuments;
  }
}
