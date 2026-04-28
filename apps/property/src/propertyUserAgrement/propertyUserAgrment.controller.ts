import {
  Controller,
  Post,
  Body,
  Res,
  UnprocessableEntityException,
  UseGuards,
  Get,
  Query,
} from '@nestjs/common';
import { PropertyUserAgrmentService } from './propertyUserAgrement.service';
import { ApiTags } from '@nestjs/swagger';
import { PropertyUserAgrmentDto } from './dto/propertyUserAgrementDto.dto';
import { MongodbIdDto, PasscodeAuthGuard } from '@app/common';
import { PropertyAgreementListDto } from './dto/propertyAgreementList.dto';

@ApiTags('Property Agreement')
@Controller('property-user-agreement')
export class PropertyUserAgrementController {
  constructor(private readonly propertyUserAgrmentService: PropertyUserAgrmentService) {}

  @Post()
  async createUserAgreement(@Body() propertyUserAgreementDto: PropertyUserAgrmentDto) {
    return await this.propertyUserAgrmentService.createUserAgreement(propertyUserAgreementDto);
  }

  @Post('/generate-property-agreement')
  async generatePropertyAgreementPdf(
    @Body() _id: MongodbIdDto,
    @Res() res: Response,
  ): Promise<any> {
    try {
      await this.propertyUserAgrmentService.generatePdf(_id, res);
    } catch (error) {
      throw new UnprocessableEntityException('Failed to generate PDF');
    }
  }

  @UseGuards(PasscodeAuthGuard)
  @Get('/list')
  async propertyAgreementList(@Query() propertyAgreementListDto: PropertyAgreementListDto) {
    return await this.propertyUserAgrmentService.propertyAgreementList(propertyAgreementListDto);
  }
}
