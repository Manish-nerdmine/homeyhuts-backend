import { Injectable } from '@nestjs/common';
import { CompanyRespository } from './company.repository';
import { CompanyDto } from './dto/createCompany.dto';

@Injectable()
export class CompanyService {
  constructor(private readonly companyRespository: CompanyRespository) {}

  async createCompany(companyDto: CompanyDto) {
    return await this.companyRespository.createCompany(companyDto);
  }

  async getCompany(companyDto: CompanyDto) {
    return await this.companyRespository.getCompany(companyDto);
  }
}
