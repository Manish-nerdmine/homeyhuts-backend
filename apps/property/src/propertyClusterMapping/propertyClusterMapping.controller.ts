import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { PropertyClusterMappingDTO } from './dto/propertyClusterMapping.dto';
import { PropertyClusterMappingService } from './propertyClusterMapping.service';

@ApiTags('Property Cluster Mapping')
@Controller('')
export class PropertyClusterMappingController {
  constructor(private readonly propertyClusterMappingService: PropertyClusterMappingService) { }

  //Create Property Cluster Mapping
  @Post(`/create-property-mapping`)
  async createPropertyMapping(@Body() data: PropertyClusterMappingDTO) {
    return await this.propertyClusterMappingService.createClusterMapping(data);
  }

  // Update Property Cluster Mapping
  @Patch(`/update-property-mapping/:_id`)
  @ApiParam({ type: String, name: '_id' })
  async updateClusterMapping(
    @Param('_id') _id: Types.ObjectId,
    @Body() updateClusterMappingDto: PropertyClusterMappingDTO,
  ) {
    return await this.propertyClusterMappingService.updateClusterMapping(
      _id,
      updateClusterMappingDto,
    );
  }

  //Get Property Cluster Mapping List
  @ApiParam({ type: String, name: 'clusterId' })
  @Get(`/get-cluster-mapping/:clusterId`)
  async GetClusterMappingList(@Param('clusterId') clusterId: Types.ObjectId) {
    return await this.propertyClusterMappingService.getClusterMappingList(clusterId);
  }

  //Get Property CLuster By ID
  @ApiParam({ type: String, name: '_id' })
  @Get(`/get-cluster-mapping-info/:_id`)
  async GetClusterMappingById(@Param('_id') _id: Types.ObjectId) {
    return await this.propertyClusterMappingService.getClusterMappingById(_id);
  }

  @Get(`/mapping-properties/:propertyId`)
  async GetAllMappingProperties(@Param('propertyId') propertyId: string) {
    return await this.propertyClusterMappingService.getClusterMappingsList(propertyId);
  }

  //Get Cluster Using PropertyId
  @MessagePattern('getClusterAndMappings')
  async getClusterUsingPropertyId(propertyId: Types.ObjectId) {
    return await this.propertyClusterMappingService.getClusterAndMapping(propertyId);
  }

  //Get Cluster Using PropertyId
  @MessagePattern('getClusterAndMappingsForBlockDate')
  async getClusterMappingforBlockDate(propertyId: Types.ObjectId) {
    return await this.propertyClusterMappingService.getClusterMappingForDeleteDate(propertyId);
  }
}
