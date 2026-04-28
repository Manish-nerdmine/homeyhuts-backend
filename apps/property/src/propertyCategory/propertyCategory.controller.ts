import {
  CurrentUser,
  PasscodeAuthGuard,
  UserDocument,
} from '@app/common';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { AddCategoryDto } from './dto/addCategory.dto';
import { PropertyCategoryService } from './propertyCategory.service';

@ApiTags('Property Category')
@Controller('property-category')
export class PropertyCategoryController {
  constructor(private readonly propertyCategoryService: PropertyCategoryService) { }

  @Get('')
  async getCategory() {
    return await this.propertyCategoryService.getCategory();
  }

  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: AddCategoryDto })
  @ApiParam({ type: String, name: 'propertyId' })
  @Patch('/:propertyId')
  addCategory(
    @CurrentUser() user: UserDocument,
    @Param('propertyId') propertyId: Types.ObjectId,
    @Body() addCategoryDto: AddCategoryDto
  ) {
    console.log(addCategoryDto);
    console.log('user', user);
    if (!user.isAdmin) {
      throw new BadRequestException('Only admin can add category');
    }
    return this.propertyCategoryService.addCategory(propertyId, addCategoryDto)
  }



}
