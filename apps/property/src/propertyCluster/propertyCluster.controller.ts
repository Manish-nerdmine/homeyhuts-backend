import { Controller, Get, Post, Body, Patch, Param, Query, UseGuards } from '@nestjs/common';
import { PropertyClusterService } from './propertyCluster.service';
import { CreatePropertyClusterDto } from './dto/createPropertyCluster.dto';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { MessagePattern } from '@nestjs/microservices';
import { GetPropertyClusterDto } from './dto/getPropertyCluster.dto';
import { CurrentUser } from '@app/common/decorators/current-user.decorator';
import { UserDocument } from '@app/common/models/user.schema';
import { PasscodeAuthGuard } from '@app/common';

@ApiTags('Property Cluster')
@Controller('')
export class PropertyClusterController {
  constructor(private readonly propertyClusterService: PropertyClusterService) {}

  //Create Property Cluster
  @Post(`/create-property-cluster`)
  async createPropertyCluster(@Body() createClusterDto: CreatePropertyClusterDto) {
    return await this.propertyClusterService.createPropertyCluster(createClusterDto);
  }

  @Patch(`/update-property-cluster/:_id`)
  @ApiParam({ type: String, name: '_id' })
  async updateCluster(
    @Param('_id') _id: Types.ObjectId,
    @Body() updateClusterDto: CreatePropertyClusterDto,
  ) {
    return await this.propertyClusterService.updatePropertyCluster(_id, updateClusterDto);
  }

  //Get Property CLuster By ID
  @ApiParam({ type: String, name: '_id' })
  @Get(`/get-property-cluster-info/:_id`)
  async GetPropertyClusterById(@Param('_id') _id: Types.ObjectId) {
    return await this.propertyClusterService.getPropertyClusterById(_id);
  }

  //Get Property CLuster By HHPropertyID
  @ApiParam({ type: String, name: 'hhPropertyId' })
  @Get(`/get-cluster-list/:hhPropertyId`)
  async GetClusterByHHPropertyId(@Param('hhPropertyId') hhPropertyId: string) {
    return await this.propertyClusterService.getClusterByHHPropertyId(hhPropertyId);
  }

  //Get Property Cluster List
  @Get(`/get-property-cluster`)
  @UseGuards(PasscodeAuthGuard)
  async GetPropertyCluster(
    @Query() getPropertyClusterDto: GetPropertyClusterDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertyClusterService.getPropertyClusterList(getPropertyClusterDto, user);
  }

  @MessagePattern('getPropertyCluster')
  async findPropertyCluster(@Body() body:{propertyId:string}){
    return await this.propertyClusterService.getNextPaxCluster({
      status: true,
      deleted: false,
      'propertyIds.hhPropertyId': body.propertyId
    });
  }
}
