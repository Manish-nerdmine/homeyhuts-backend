import { forwardRef, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { Types } from 'mongoose';
import { PropertyService } from '../property/property.service';
import { PropertyClusterService } from '../propertyCluster/propertyCluster.service';
import { PropertyClusterMappingDTO } from './dto/propertyClusterMapping.dto';
import { PropertyClusterMappingRepository } from './propertyClusterMapping.repository';

@Injectable()
export class PropertyClusterMappingService {
  constructor(
    private readonly propertyClusterMappingRepository: PropertyClusterMappingRepository,
    @Inject(forwardRef(() => PropertyClusterService))
    private readonly propertyClusterService: PropertyClusterService,
    @Inject(forwardRef(() => PropertyService))
    private readonly propertyService: PropertyService,
  ) { }

  private mapNextPaxIdOptional(hhPropertyId: Types.ObjectId) {
    // const mapping = allMappings?.find(
    //   (item) => item.PropertyId.toString() === hhPropertyId.toString(),
    // );

    return {
      hhPropertyId,
      // nextpaxPropertyId: mapping ? mapping.NextPaxPropertyId : undefined, // Optional NextPax ID
    };
  }

  // Create Cluster Mapping
  async createClusterMapping(data: PropertyClusterMappingDTO) {
    const { clusterId, mappingName, triggerProperty, affectProperty } = data;

    // const allMappings = await this.repositories.mappingRepository.getAllProperties();

    const triggerMapped = this.mapNextPaxIdOptional(triggerProperty.hhPropertyId);

    const affectMapped = affectProperty.map((property) =>
      this.mapNextPaxIdOptional(property.hhPropertyId),
    );

    const clusterMapping = await this.propertyClusterMappingRepository.createNextPaxClusterMapping({
      mappingName,
      clusterId,
      triggerProperty: {
        hhPropertyId: triggerMapped?.hhPropertyId,
        // nextpaxPropertyId: triggerMapped?.nextpaxPropertyId,
      },
      affectProperty: affectMapped.map((property) => ({
        hhPropertyId: property?.hhPropertyId,
        // nextpaxPropertyId: property?.nextpaxPropertyId,
      })),
    });

    return clusterMapping;
  }

  // Update Cluster Mapping
  async updateClusterMapping(
    _id: Types.ObjectId,
    updateClusterMappingDto: PropertyClusterMappingDTO,
  ) {
    const { mappingName, triggerProperty, affectProperty } = updateClusterMappingDto;

    const existingMapping = await this.propertyClusterMappingRepository.getClusterMappingById(_id);
    if (!existingMapping) {
      throw new NotFoundException(`Cluster mapping with ID ${_id} not found`);
    }

    // const allMappings = await this.repositories.mappingRepository.getAllProperties();

    let updatedTriggerProperty = existingMapping?.triggerProperty;
    if (triggerProperty) {
      updatedTriggerProperty = this.mapNextPaxIdOptional(triggerProperty?.hhPropertyId);
    }

    let updatedAffectProperty = existingMapping?.affectProperty;
    if (affectProperty) {
      updatedAffectProperty = affectProperty?.map((property) =>
        this.mapNextPaxIdOptional(property?.hhPropertyId),
      );
    }

    const updatedData = {
      mappingName: mappingName || existingMapping?.mappingName,
      triggerProperty: {
        hhPropertyId: updatedTriggerProperty?.hhPropertyId,
        // nextpaxPropertyId: updatedTriggerProperty?.nextpaxPropertyId,
      },
      affectProperty: updatedAffectProperty.map((property) => ({
        hhPropertyId: property?.hhPropertyId,
        // nextpaxPropertyId: property?.nextpaxPropertyId,
      })),
    };

    const updatedClusterMapping =
      await this.propertyClusterMappingRepository.updateNextPaxClusterMapping(_id, updatedData);

    return updatedClusterMapping;
  }

  // Get Cluster Mapping
  async getClusterMappingList(clusterId: Types.ObjectId) {
    const clusterMappingList =
      await this.propertyClusterMappingRepository.getNextPaxClusterMappingById(clusterId);

    const propertyIds = [];
    clusterMappingList?.forEach((el) => {
      el.affectProperty.forEach((el) => {
        propertyIds.push(el.hhPropertyId);
      });

      propertyIds.push(el.triggerProperty.hhPropertyId);
    });

    const uniquePropertyIds = [...new Set(propertyIds)]?.map((el) => new ObjectId(String(el)));

    const propertyDetail = await this.propertyService.getPropertyBasicDetails(uniquePropertyIds);

    const propertyDetailsMap = new Map();
    propertyDetail.forEach((property) => {
      propertyDetailsMap.set(property?._id.toString(), {
        propertySerialId: property?.propertySerialId || null,
        title: property?.title || null,
      });
    });

    const enhancedClusterMappingList = clusterMappingList?.map((el) => {
      const enhancedAffectProperty = el.affectProperty.map((property) => {
        const propertyDetailsForId = propertyDetailsMap.get(property.hhPropertyId.toString());
        return {
          ...property,
          propertySerialId: propertyDetailsForId?.propertySerialId || null,
          title: propertyDetailsForId?.title || null,
        };
      });

      const enhancedTriggerProperty = {
        ...el.triggerProperty,
        propertySerialId:
          propertyDetailsMap.get(el.triggerProperty.hhPropertyId.toString())?.propertySerialId ||
          null,
        title: propertyDetailsMap.get(el.triggerProperty.hhPropertyId.toString())?.title || null,
      };

      return {
        ...el,
        affectProperty: enhancedAffectProperty,
        triggerProperty: enhancedTriggerProperty,
      };
    });

    return enhancedClusterMappingList;
  }

  //Get Cluster Mapping By Id
  async getClusterMappingById(_id: Types.ObjectId) {
    return await this.propertyClusterMappingRepository.getClusterMappingById(_id);
  }

 

  // async getClusterAndMapping(propertyId: Types.ObjectId) {
  //   const getPropertyCluster = await this.propertyClusterService.getNextPaxCluster({
  //     'propertyIds.hhPropertyId': propertyId.toString(),
  //     status: true,
  //     deleted: false,
  //   });

  //   if (getPropertyCluster) {
  //     // Get Mapping
  //     const getPropertyMapping =
  //       await this.propertyClusterMappingRepository.getNextPaxClusterMappingById(
  //         getPropertyCluster?._id,
  //       );

  //     if (!getPropertyMapping || getPropertyMapping.length === 0) {
  //       return true;
  //     }

  //     // Find the mapping where triggerProperty matches
  //     const relevantMapping = getPropertyMapping.find(
  //       (mapping) => mapping.triggerProperty?.hhPropertyId.toString() === propertyId.toString(),
  //     );

  //     if (!relevantMapping) {
  //       return true;
  //     }

  //     return relevantMapping;
  //   }

  //   return true;
  // }

  // Get Cluster and Mapping For Delete BlockDate
  // async getClusterMappingForDeleteDate(propertyId: Types.ObjectId) {
  //   const getPropertyCluster = await this.propertyClusterService.getNextPaxCluster({
  //     'propertyIds.hhPropertyId': propertyId.toString(),
  //     status: true,
  //     deleted: false,
  //   });

  //   if (!getPropertyCluster) {
  //     return false;
  //   }

  //   const parentProperty = getPropertyCluster.propertyIds.find((p) => p.isParent);

  //   // If the requested property is the parent, return all child properties + parent itself
  //   if (parentProperty?.hhPropertyId.toString() === propertyId.toString()) {
  //     return getPropertyCluster.propertyIds.map((p) => p.hhPropertyId);
  //   }

  //   // Get Property Mapping
  //   const getPropertyMapping =
  //     await this.propertyClusterMappingRepository.getNextPaxClusterMappingById(
  //       getPropertyCluster?._id,
  //     );

  //   if (!getPropertyMapping || getPropertyMapping.length === 0) {
  //     return false;
  //   }

  //   // Find relevant mapping where triggerProperty matches
  //   const relevantMapping = getPropertyMapping.find(
  //     (mapping) => mapping.triggerProperty?.hhPropertyId.toString() === propertyId.toString(),
  //   );
  //   console.log(relevantMapping, 'relevantMapping');

  //   if (!relevantMapping) {
  //     return false;
  //   }

  //   console.log(
  //     getPropertyCluster?.propertyIds.map((p) => p.hhPropertyId),
  //     'getPropertyCluster?.propertyIds.map((p) => p.hhPropertyId)',
  //   );

  //   return getPropertyCluster?.propertyIds
  //     .map((p) => p.hhPropertyId)
  //     .filter(
  //       (hhPropertyId) =>
  //         hhPropertyId.toString() !== propertyId.toString() &&
  //         hhPropertyId.toString() !== parentProperty?.hhPropertyId.toString(),
  //     );
  // }

    async getClusterAndMapping(propertyId: Types.ObjectId | string | undefined | null) {
    // 1. SAFEGUARD: Prevent TypeError if propertyId is missing
    if (!propertyId) {
      return true; 
    }

    try {
      const getPropertyCluster = await this.propertyClusterService.getNextPaxCluster({
        'propertyIds.hhPropertyId': propertyId.toString(),
        status: true,
        deleted: false,
      });

      if (getPropertyCluster) {
        // Get Mapping
        const getPropertyMapping = await this.propertyClusterMappingRepository.getNextPaxClusterMappingById(
            getPropertyCluster?._id,
          );

        if (!getPropertyMapping || getPropertyMapping.length === 0) {
          return true;
        }

        // Find the mapping where triggerProperty matches
        const relevantMapping = getPropertyMapping.find(
          // 2. SAFEGUARD: Optional chaining here too just in case
          (mapping) => mapping?.triggerProperty?.hhPropertyId?.toString() === propertyId.toString(),
        );

        if (!relevantMapping) {
          return true;
        }

        return relevantMapping;
      }

      return true;
    } catch (error) {
       // 3. SAFEGUARD: Catch Mongo/DB errors so we don't crash the TCP socket
       console.error(`Error in getClusterAndMapping for property ${propertyId}:`, error);
       return true; 
    }
  }


  async getClusterMappingForDeleteDate(propertyId: Types.ObjectId) {
    const getPropertyCluster = await this.propertyClusterService.getNextPaxCluster({
      'propertyIds.hhPropertyId': propertyId.toString(),
      status: true,
      deleted: false,
    });

    if (!getPropertyCluster) {
      return false;
    }

    // Find the parent property
    const parentProperty = getPropertyCluster.propertyIds.find((p) => p.isParent);

    // If the propertyId is the parent, return all child properties + parent itself
    if (parentProperty?.hhPropertyId.toString() === propertyId.toString()) {
      return getPropertyCluster.propertyIds.map((p) => p.hhPropertyId);
    }

    // Get Property Mapping
    // const getPropertyMapping =
    //   await this.propertyClusterMappingRepository.getNextPaxClusterMappingById(
    //     getPropertyCluster?._id,
    //   );

    // if (!getPropertyMapping || getPropertyMapping.length === 0) {
    //   return false;
    // }

    // // Find relevant mapping where triggerProperty matches propertyId
    // const relevantMapping = getPropertyMapping.find(
    //   (mapping) => mapping.triggerProperty?.hhPropertyId.toString() === propertyId.toString(),
    // );

    // if (!relevantMapping) {
    //   return false;
    // }

    // get the affected due to this property
    const affectedProperties = await this.propertyClusterMappingRepository.getPropertiesByTriggerProperty(
      propertyId.toString(),
    );
    if (!affectedProperties) {
      return false;
    }

    return getPropertyCluster?.propertyIds
      .map((p) => p.hhPropertyId)
      .filter(
        (hhPropertyId) =>
          hhPropertyId !== propertyId && hhPropertyId !== parentProperty?.hhPropertyId,
      );
  }

  async getClusterMappingsList(propertyId: string) {
    const getPropertyMappingList =
      await this.propertyClusterMappingRepository.getClusterMappingList(propertyId);

    const propertyIds = getPropertyMappingList
      ?.map((cluster) => cluster.affectProperty.map((el) => el.hhPropertyId))
      .flat();

    // const propertyDetail = await lastValueFrom(
    //   this.propertyClient.send('getPropertyBasicDetails', propertyIds),
    // );

    const propertyDetail = await this.propertyService.getPropertyBasicDetails(propertyIds);

    const propertyDetailsMap = new Map();
    propertyDetail.forEach((property) => {
      propertyDetailsMap.set(property?._id.toString(), {
        propertySerialId: property?.propertySerialId || null,
        title: property?.title || null,
      });
    });

    const enhancedPropertyMappings = getPropertyMappingList.map((mapping) => {
      const enhancedAffectProperty = mapping.affectProperty.map((property) => {
        const propertyDetailsForId = propertyDetailsMap.get(property.hhPropertyId.toString());
        return {
          hhPropertyId: property.hhPropertyId.toString(),
          propertySerialId: propertyDetailsForId?.propertySerialId || null,
          title: propertyDetailsForId?.title || null,
        };
      });

      return {
        ...mapping.toObject(),
        affectProperty: enhancedAffectProperty,
      };
    });

    return enhancedPropertyMappings;
  }

  async deleteClusterMapping(clusterId: Types.ObjectId) {
    return await this.propertyClusterMappingRepository.deleteClusterMapping(clusterId);
  }
}
