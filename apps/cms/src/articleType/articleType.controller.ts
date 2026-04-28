import { Controller, Post, Get, Body, UseGuards } from '@nestjs/common';

import { PasscodeAuthGuard } from '@app/common';
import { ApiTags } from '@nestjs/swagger';

import { ArticleTypeDto } from './dto/articleTypDto.dto';
import { ArticleTypeService } from './articleType.service';

@ApiTags('ArticleType')
@Controller('article-type')
export class ArticleTypeController {
  constructor(private readonly articleTypeService: ArticleTypeService) {}

  @Post()
  @UseGuards(PasscodeAuthGuard)
  async create(@Body() articleTypeDto: ArticleTypeDto) {
    return this.articleTypeService.create(articleTypeDto);
  }

  @Get()
  async get() {
    return this.articleTypeService.getAll();
  }
}
