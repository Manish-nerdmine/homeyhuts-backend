import { ApiTags } from '@nestjs/swagger';
import { Controller } from '@nestjs/common';
import { CompanyService } from './company.service';
import { MessagePattern } from '@nestjs/microservices';
import { CompanyDto } from './dto/createCompany.dto';

@ApiTags('Host Company')
@Controller()
export class CompanyController {
  constructor(private readonly companyService: CompanyService) {}

  @MessagePattern('getHostCompanyId')
  async getPropertyUserId(companyDto: CompanyDto) {
    return await this.companyService.getCompany(companyDto);
  }
}
