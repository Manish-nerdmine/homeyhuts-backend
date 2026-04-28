import { Controller, Post, Get, Body, Param, Delete, Put, Query, UseGuards } from '@nestjs/common';
import { MongodbIdDto, PasscodeAuthGuard } from '@app/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';

import { ArticleDto } from './dto/articleDto.dto';
import { UpdateArticleDto } from './dto/updatearticleDto.dto';
import { ArticleService } from './article.service';
import { GetArticleTypeId } from './dto/articleTypeDto.dto';
import { ArticleByCode } from './dto/articleCodeDto.dto';
import { ArticleBySlug } from './dto/articleBySlug.dto';
@ApiTags('Article')
@Controller('article')
export class ArticleController {
  constructor(private readonly articleService: ArticleService) {}

  @Post()
  @UseGuards(PasscodeAuthGuard)
  async create(@Body() articleDto: ArticleDto) {
    return this.articleService.create(articleDto);
  }

  @Get('/slug')
  async articleBySlug(@Query() articleBySlug: ArticleBySlug) {
    return await this.articleService.getArticleByslug(articleBySlug);
  }

  @Get('/code')
  // @UseGuards(PasscodeAuthGuard)
  async getArticleByCode(@Query() articleByCode: ArticleByCode) {
    return this.articleService.getArticleByCode(articleByCode);
  }

  @Get('/all')
  async getAllAtricles() {
    return this.articleService.getAllAtricles();
  }

  @ApiParam({ type: String, name: '_id' })
  @Get('/:_id')
  async getById(@Param() mongodbIdDto: MongodbIdDto) {
    return this.articleService.getById(mongodbIdDto._id);
  }

  @ApiParam({ type: String, name: '_id' })
  @Delete('/:_id')
  @UseGuards(PasscodeAuthGuard)
  async delete(@Param() mongodbIdDto: MongodbIdDto) {
    return this.articleService.delete(mongodbIdDto._id);
  }

  @ApiParam({ type: String, name: '_id' })
  @Put('/:_id')
  @UseGuards(PasscodeAuthGuard)
  async update(@Param() mongodbIdDto: MongodbIdDto, @Body() updateArticleDto: UpdateArticleDto) {
    return this.articleService.updateArticle(mongodbIdDto._id, updateArticleDto);
  }

  @Get('')
  @UseGuards(PasscodeAuthGuard)
  async findByArticleId(@Query() getArticleTypeId: GetArticleTypeId) {
    return this.articleService.findByArticleId(getArticleTypeId);
  }
}
