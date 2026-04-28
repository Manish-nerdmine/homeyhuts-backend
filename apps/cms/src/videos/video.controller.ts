import { Controller, Post, Get, Body, Param, Put, Delete, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiParam } from '@nestjs/swagger';

import { MongodbIdDto, PasscodeAuthGuard } from '@app/common';
import { VideosDto } from './dto/videoDto.dto';
import { UpdateVideoDto } from './dto/updateVideoDto.dto';
import { GetSearchByName } from './dto/getByNameDto.dto';
import { VideosService } from './video.service';

@ApiTags('Videos')
@Controller('video')
export class VideosController {
  constructor(private readonly videosService: VideosService) {}

  @Post()
  @UseGuards(PasscodeAuthGuard)
  async create(@Body() videosDto: VideosDto) {
    return this.videosService.create(videosDto);
  }

  @ApiParam({ type: String, name: '_id' })
  @Put('/:_id')
  @UseGuards(PasscodeAuthGuard)
  async update(@Param() mongodbIdDto: MongodbIdDto, @Body() updateVideoDto: UpdateVideoDto) {
    return this.videosService.update(mongodbIdDto._id, updateVideoDto);
  }

  @ApiParam({ type: String, name: '_id' })
  @Delete('/:_id')
  @UseGuards(PasscodeAuthGuard)
  async delete(@Param() mongodbIdDto: MongodbIdDto) {
    return this.videosService.delete(mongodbIdDto._id);
  }

  @ApiParam({ type: String, name: '_id' })
  @Get('/:_id')
  async getById(@Param() mongodbIdDto: MongodbIdDto) {
    return this.videosService.getById(mongodbIdDto._id);
  }

  @Get()
  async get(@Query() getSearchByName: GetSearchByName) {
    return this.videosService.getAll(getSearchByName);
  }
}
