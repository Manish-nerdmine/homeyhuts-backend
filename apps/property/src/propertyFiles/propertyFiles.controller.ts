import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { PropertyFilesService } from './propertyFiles.service';
import { CreatePropertyFileArrayDto } from './dto/createPropertyFiles.dto';
import { GetPropertyFilesDto } from './dto/getPropertyFiles.dto';

@ApiTags('Property Files')
@Controller('property-files')
export class PropertyFilesController {
  constructor(private readonly propertyFilesService: PropertyFilesService) {}

  @ApiBody({ type: CreatePropertyFileArrayDto })
  @Post('create-property-files')
  async propertyFilesCreate(@Body() createPropertyFileArrayDto: CreatePropertyFileArrayDto) {
    return await this.propertyFilesService.createPropertyFiles(createPropertyFileArrayDto);
  }

  @ApiBody({ type: CreatePropertyFileArrayDto })
  @Post('create-property-verification-files')
  async propertyVerificationFilesCreate(
    @Body() createPropertyFileArrayDto: CreatePropertyFileArrayDto,
  ) {
    return await this.propertyFilesService.createPropertyVerificationFiles(
      createPropertyFileArrayDto,
    );
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('property-image/:propertySerialId')
  async getPropertyFiles(@Param() getPropertyFilesDto: GetPropertyFilesDto) {
    return await this.propertyFilesService.getPropertyFiles(getPropertyFilesDto);
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('property-verification-image/:propertySerialId')
  async getPropertyVerificationFiles(@Param() getPropertyFilesDto: GetPropertyFilesDto) {
    return await this.propertyFilesService.getPropertyVerificationFiles(getPropertyFilesDto);
  }
}
