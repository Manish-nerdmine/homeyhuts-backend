import { Controller, Post, UseInterceptors, UploadedFiles, Body } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { FilesInterceptor } from '@nestjs/platform-express';
import 'multer';

import { FilesService } from './files.service';
import { uploadFilesDto, uploadFilesWithSizeDto } from './dto/uploadFiles.dto';

@ApiTags('Files')
@Controller('')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post('upload-files')
  @UseInterceptors(FilesInterceptor('files'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'List of Files',
    type: uploadFilesDto,
  })
  async uploadFiles(@UploadedFiles() files: Array<Express.Multer.File>) {
    return this.filesService.uploadFiles(files);
  }

  @Post('upload-files-with-size-formatter')
  @UseInterceptors(FilesInterceptor('files'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'List of Files with Size Formatter',
    type: uploadFilesDto,
  })
  async uploadFilesWithCustomSize(@UploadedFiles() files: Array<Express.Multer.File>, @Body() data: uploadFilesWithSizeDto) {
    const sizes = [
      {width: 424, height: 259},
      {width: 386, height: 233},

      {width: 656, height: 450},
      {width: 324, height: 221},

      {width: 428, height: 305},
      {width: 424, height: 283},
      {width: 396, height: 250},
      {width: 126, height: 95},
    ]
    return await this.filesService.uploadFilesWithCustomSize(files, sizes, data);
  }
}
