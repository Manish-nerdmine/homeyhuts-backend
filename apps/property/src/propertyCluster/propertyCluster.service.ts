import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { Types } from 'mongoose';

import { CreatePropertyClusterDto } from './dto/createPropertyCluster.dto';
import { PropertyClusterRepository } from './propertyCluster.repository';

import { UserDocument } from '@app/common';
import { PropertyService } from '../property/property.service';
import { PropertyClusterMappingService } from '../propertyClusterMapping/propertyClusterMapping.service';
import { GetPropertyClusterDto } from './dto/getPropertyCluster.dto';

@Injectable()
export class PropertyClusterService {
  constructor(
    private readonly propertyClusterRepository: PropertyClusterRepository,
    @Inject(forwardRef(() => PropertyService))
    private readonly propertyService: PropertyService,
    @Inject(forwardRef(() => PropertyClusterMappingService))
    private readonly propertyClusterMappingService: PropertyClusterMappingService,
  ) { }

  //Create Property Cluster
  async createPropertyCluster(createClusterDto: CreatePropertyClusterDto) {
    const { clusterName, propertyIds } = createClusterDto;

    // const allMappings = await this.repositories.mappingRepository.getAllProperties();

    const mappedProperties = propertyIds.map((property) => {
      // const mapping = allMappings?.find(
      //   (mapping) => mapping.PropertyId.toString() === property.hhPropertyId.toString(),
      // );

      return {
        hhPropertyId: property.hhPropertyId,
        // nextpaxPropertyId: mapping ? mapping.NextPaxPropertyId : undefined,
        isParent: property.isParent,
      };
    });

    const parentProperty = mappedProperties.find((prop) => prop.isParent);

    if (!parentProperty) {
      throw new BadRequestException('Parent property not specified');
    }

    // const parentNextpaxPropertyId = parentProperty.nextpaxPropertyId || undefined;
    const parentHHPropertyId = parentProperty.hhPropertyId;

    const clusterData = {
      clusterName,
      // parentNextpaxPropertyId,
      parentHHPropertyId,
      propertyIds: mappedProperties,
    };

    const newCluster =
      await this.propertyClusterRepository.createNextPaxPropertyCluster(clusterData);

    try {
      await this.createMappingsForCluster({
        mappedProperties,
        parentHHPropertyId,
        clusterId: newCluster._id,
      });
    } catch (error) { }

    return newCluster;
  }
  // Get Cluster and Mapping
  async getClusterOfTriggerProperty(propertyId: Types.ObjectId) {
    return await this.propertyClusterRepository.getPropertyClusterModel(propertyId?.toString());
  }

  async createMappingsForCluster({ mappedProperties, parentHHPropertyId, clusterId }) {
    await this.propertyClusterMappingService.deleteClusterMapping(clusterId);

    const mappings = [];
    const numAlphabet = {
      1: 'A',
      2: 'B',
      3: 'C',
      4: 'D',
      5: 'E',
      6: 'F',
      7: 'G',
      8: 'H',
      9: 'I',
      10: 'J',
    };

    mappedProperties
      .sort((a, b) => (a.isParent === b.isParent ? 0 : a.isParent ? -1 : 1))
      .forEach((el, i) => {
        const data = {
          clusterId: clusterId,
          mappingName: '',
          syncAvailability: true,
          syncRate: false,
          triggerProperty: {},
          affectProperty: [],
        };
        if (el.isParent) {
          data.mappingName = 'Parent to All Children';
          data.triggerProperty = { hhPropertyId: el.hhPropertyId };
          data.affectProperty = mappedProperties
            .filter((prop) => prop.hhPropertyId !== el.hhPropertyId)
            .map((prop) => ({ hhPropertyId: prop.hhPropertyId }));
        } else {
          data.mappingName = `Child ${numAlphabet[i] || i} to Parent`;
          data.triggerProperty = { hhPropertyId: el.hhPropertyId };
          data.affectProperty = [{ hhPropertyId: parentHHPropertyId }];
        }
        mappings.push(data);
      });

    await Promise.all(
      mappings?.map(async (el) => {
        return await this.propertyClusterMappingService.createClusterMapping(el);
      }),
    );
  }

  //Update Property Cluster
  async updatePropertyCluster(_id: Types.ObjectId, updateClusterDto: CreatePropertyClusterDto) {
    const { clusterName, propertyIds } = updateClusterDto;

    const existingCluster = await this.propertyClusterRepository.getNextPaxClusterById(_id);
    if (!existingCluster) {
      throw new NotFoundException(`Property cluster with ID ${_id} not found`);
    }

    // const allMappings = await this.repositories.mappingRepository.getAllProperties();

    const updatedProperties = propertyIds.map((property) => {
      // const mapping = allMappings?.find(
      //   (mapping) => mapping.PropertyId.toString() === property.hhPropertyId.toString(),
      // );

      return {
        hhPropertyId: property.hhPropertyId,
        // nextpaxPropertyId: mapping ? mapping.NextPaxPropertyId : undefined,
        isParent: property.isParent,
      };
    });

    const parentProperty = updatedProperties.find((prop) => prop.isParent);
    if (!parentProperty) {
      throw new BadRequestException('Parent property not specified');
    }

    // const clusterMappings = await this.propertyClusterMappingService.getClusterMappingList(_id);

    // if (clusterMappings && clusterMappings.length > 0) {
    //   const mappedHHPropertyIds = new Set<string>();

    //   clusterMappings.forEach((mapping) => {
    //     mappedHHPropertyIds.add(mapping.triggerProperty.hhPropertyId.toString());
    //     mapping.affectProperty.forEach((property) => {
    //       mappedHHPropertyIds.add(property.hhPropertyId.toString());
    //     });
    //   });

    //   const providedHHPropertyIds = new Set(
    //     propertyIds.map((property) => property.hhPropertyId.toString()),
    //   );

    //   const missingProperties = Array.from(mappedHHPropertyIds).filter(
    //     (hhPropertyId) => !providedHHPropertyIds.has(hhPropertyId),
    //   );

    //   if (missingProperties.length > 0) {
    //     throw new BadRequestException(
    //       'Properties cannot be removed from the cluster if a mapping has already been created for them.',
    //     );
    //   }
    // }

    const updatedClusterData = {
      clusterName: clusterName || existingCluster.clusterName,
      // parentNextpaxPropertyId: parentProperty.nextpaxPropertyId || undefined,
      parentHHPropertyId: parentProperty.hhPropertyId,
      propertyIds: updatedProperties,
    };

    const updatedCluster = await this.propertyClusterRepository.updateNextPaxPropertyCluster(
      _id,
      updatedClusterData,
    );

    try {
      await this.createMappingsForCluster({
        mappedProperties: updatedProperties,
        parentHHPropertyId: parentProperty.hhPropertyId,
        clusterId: _id,
      });
    } catch (error) { }

    return updatedCluster;
  }

  //Get Property Cluster
  async getPropertyClusterList(getPropertyClusterDto: GetPropertyClusterDto, user: UserDocument) {
    const getPropertyClusters = await this.propertyClusterRepository.getClusterListWithPagination(
      getPropertyClusterDto,
      user,
    );

    const propertyIds = getPropertyClusters?.data
      ?.map((cluster) => cluster.propertyIds.map((el) => new ObjectId(el.hhPropertyId)))
      .flat();

    const propertyDetail = await this.propertyService.getPropertyBasicDetails(propertyIds);

    const propertyDetailsMap = new Map();
    propertyDetail.forEach((property) => {
      propertyDetailsMap.set(property?._id.toString(), {
        propertySerialId: property.propertySerialId || null,
        title: property.title || null,
      });
    });

    const enhancedPropertyClusters = getPropertyClusters?.data?.map((cluster) => {
      const clusterData = cluster.toObject();

      const enhancedPropertyIds = clusterData.propertyIds.map((property) => {
        const propertyDetailsForId = propertyDetailsMap.get(property.hhPropertyId);

        return {
          ...property,
          propertySerialId: propertyDetailsForId?.propertySerialId || null,
          title: propertyDetailsForId?.title || null,
        };
      });

      return {
        ...clusterData,
        propertyIds: enhancedPropertyIds,
      };
    });

    return {
      data: enhancedPropertyClusters,
      totalPage: getPropertyClusters?.totalPage,
      totalCount: getPropertyClusters?.totalCount,
      pageSize: getPropertyClusters?.pageSize,
    };
  }

  //Get Property Cluster By Id
  async getPropertyClusterById(_id: Types.ObjectId) {
    const clusterData = await this.propertyClusterRepository.getNextPaxClusterById(_id);

    const propertyIds = [...new Set(clusterData?.propertyIds.map((el) => el.hhPropertyId))].map(
      (el) => new ObjectId(el),
    );

    const propertyDetail = await this.propertyService.getPropertyBasicDetails(propertyIds);

    const propertyDetailsMap = new Map();
    propertyDetail.forEach((property) => {
      propertyDetailsMap.set(property?._id.toString(), {
        propertySerialId: property.propertySerialId || null,
        title: property.title || null,
      });
    });

    const enhancedPropertyIds = clusterData.propertyIds.map((property) => {
      const propertyDetailsForId = propertyDetailsMap.get(property.hhPropertyId);

      return {
        ...property,
        propertySerialId: propertyDetailsForId?.propertySerialId || null,
        title: propertyDetailsForId?.title || null,
      };
    });

    return {
      ...clusterData,
      propertyIds: enhancedPropertyIds,
    };
  }

  //Get Property Cluster List By HHPropertyId
  async getClusterByHHPropertyId(hhPropertyId: string) {
    const getPropertyClusterList =
      await this.propertyClusterRepository.getClusterListByHHPropertyId(hhPropertyId);
    

    const propertyIds = getPropertyClusterList
      ?.map((cluster) => cluster?.propertyIds.map((el) => el.hhPropertyId))
      .flat();

    // const getChannelSync =
    //   await this.repositories.channelSyncRepository.getPropertySync(propertyIds);

    // const contextDatas = this.propertyClient.send('getPropertyBasicDetails', propertyIds);
    // const propertyDetail = await lastValueFrom(contextDatas);
   
    const propertyDetail = await this.propertyService.getDetailOfProperties(
      propertyIds.map((el) => new Types.ObjectId(el)),
    );
   

    const propertyDetailsMap = new Map();
    propertyDetail.forEach((property) => {
      propertyDetailsMap.set(property?._id, {
        propertySerialId: property?.propertySerialId || null,
        title: property?.title || null,
      });
    });

    // const channelSyncMap = new Map();
    // getChannelSync.forEach((sync) => {
    //   channelSyncMap.set(sync.hhPropertyId, sync.channels);
    // });

    const enhancedPropertyClusters = getPropertyClusterList.map((cluster) => {
      const clusterData = cluster.toObject();

      const enhancedPropertyIds = clusterData.propertyIds.map((property) => {
        const propertyDetailsForId = propertyDetailsMap.get(property.hhPropertyId);
        // const channelSyncForId = channelSyncMap.get(property.hhPropertyId);

        return {
          ...property,
          propertySerialId: propertyDetailsForId?.propertySerialId || null,
          title: propertyDetailsForId?.title || null,
          // channels: channelSyncForId || null,
        };
      });

      return {
        ...clusterData,
        propertyIds: enhancedPropertyIds,
      };
    });

    return enhancedPropertyClusters;
  }

  async getNextPaxCluster(data: any) {
    return await this.propertyClusterRepository.getNextPaxCluster(data);
  }

  async getPropertiesListForCluster(user: UserDocument) {
    const clusterDatas = await this.propertyClusterRepository.getNextPaxPropertyClusterList(user);

    const uniqueHHPropertyIds = [
      ...new Set(
        clusterDatas
          ?.flatMap((cluster) => cluster?.propertyIds.map((property) => property.hhPropertyId))
          .filter(Boolean),
      ),
    ];

    return uniqueHHPropertyIds;
  }

  /**
   * Returns raw cluster documents for the given user.
   * For non-admin users only clusters containing their properties are returned.
   * For admin users all active clusters are returned.
   */
  async getClusterListForUser(user: UserDocument) {
    return await this.propertyClusterRepository.getNextPaxPropertyClusterList(user);
  }
}
