import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AbstractRepository } from '@app/common';
import { CompanyDocument } from '@app/common/models/company.schema';
import { CompanyDto } from './dto/createCompany.dto';

@Injectable()
export class CompanyRespository extends AbstractRepository<CompanyDocument> {
  protected readonly logger = new Logger(CompanyRespository.name);

  constructor(@InjectModel(CompanyDocument.name) CompanyModel: Model<CompanyDocument>) {
    super(CompanyModel);
  }

  async createCompany(companyDto: CompanyDto) {
    return await this.model.create({ hostUserId: companyDto?.hostUserId });
  }

  async getCompany(companyDto: CompanyDto) {
    return await this.model.findOne({ hostUserId: companyDto?.hostUserId }).exec();
  }
}
