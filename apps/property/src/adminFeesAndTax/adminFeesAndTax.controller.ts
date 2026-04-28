import { Controller, Get, Post, Body } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { AdminFeesAndTaxService } from './adminFeesAndTax.service';
import { CreateAdminFeesAndTaxDto } from './dto/createAdminFeesAndTax.dto';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Admin Fees and Tax')
@Controller('admin-fees-and-tax')
export class AdminFeesAndTaxController {
  constructor(private readonly adminFeesAndTaxService: AdminFeesAndTaxService) {}

  @Post()
  createAdminFeesAndTax(@Body() createAdminFeesAndTaxDto: CreateAdminFeesAndTaxDto) {
    return this.adminFeesAndTaxService.createAdminFeesAndTax(createAdminFeesAndTaxDto);
  }

  @Get()
  getAdminFeesAndTax() {
    return this.adminFeesAndTaxService.getAdminFeesAndTax();
  }

  @MessagePattern('get_fees_and_tax')
  getAdminFeesAndTaxMessage() {
    return this.adminFeesAndTaxService.getAdminFeesAndTax();
  }
}
