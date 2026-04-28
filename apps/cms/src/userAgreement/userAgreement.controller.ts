import { Controller, Post, Get, Body, Param, Delete, Put, Query, UseGuards } from '@nestjs/common';
import { MongodbIdDto, PasscodeAuthGuard } from '@app/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';

import { UserAgreementDto } from './dto/userAgreementDto.dto';
import { UpdateUserAgreementDto } from './dto/updateUserAgreementDto.dto';
import { GetSearchByTitle } from './dto/getUserAgreementDto.dto';
import { UserAgreementService } from './userAgreement.service';

@ApiTags('UserAgreement')
@Controller('Useragreement')
export class UserAgreementController {
  constructor(private readonly userAgreementService: UserAgreementService) {}

  @Post()
  @UseGuards(PasscodeAuthGuard)
  async create(@Body() userAgreementDto: UserAgreementDto) {
    return this.userAgreementService.create(userAgreementDto);
  }

  @ApiParam({ type: String, name: '_id' })
  @Put('/:_id')
  @UseGuards(PasscodeAuthGuard)
  async update(
    @Param() mongodbIdDto: MongodbIdDto,
    @Body() updateUserAgreementDto: UpdateUserAgreementDto,
  ) {
    return this.userAgreementService.updateuserAgreement(mongodbIdDto._id, updateUserAgreementDto);
  }
  @ApiParam({ type: String, name: '_id' })
  @Delete('/:_id')
  @UseGuards(PasscodeAuthGuard)
  async delete(@Param() mongodbIdDto: MongodbIdDto) {
    return this.userAgreementService.delete(mongodbIdDto._id);
  }

  @Get('/filter')
  @UseGuards(PasscodeAuthGuard)
  async getByTitle(@Query() getSearchByTitle: GetSearchByTitle) {
    return this.userAgreementService.getByTitle(getSearchByTitle);
  }

  @ApiParam({ type: String, name: '_id' })
  @Get('/:_id')
  async getById(@Param() mongodbIdDto: MongodbIdDto) {
    return this.userAgreementService.getById(mongodbIdDto._id);
  }

  @ApiParam({ type: String, name: 'code' })
  @Get('/:code')
  async getArtcileBySlug(@Param() code: string) {
    return this.userAgreementService.getByCode(code);
  }

  @Get()
  async getArticles(@Query() getSearchByTitle: GetSearchByTitle) {
    return this.userAgreementService.getAll(getSearchByTitle);
  }
}
