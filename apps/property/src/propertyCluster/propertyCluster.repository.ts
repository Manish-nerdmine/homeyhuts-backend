import { Model, Types } from 'mongoose';
import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { PropertyCluster, UserDocument } from '@app/common/models';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { GetPropertyClusterDto } from './dto/getPropertyCluster.dto';
import { PropertyService } from '../property/property.service';

@Injectable()
export class PropertyClusterRepository extends AbstractRepository<PropertyCluster> {
  // constructor(private readonly model: PropertyClusterModel) {}

  protected readonly logger = new Logger(PropertyClusterRepository.name);

  constructor(
    @InjectModel(PropertyCluster.name)
    PropertyClusterModel: Model<PropertyCluster>,
    @Inject(forwardRef(() => PropertyService))
    private readonly propertyService: PropertyService,
  ) {
    super(PropertyClusterModel);
  }

  async createNextPaxPropertyCluster(data: any) {
    return await this.model.create(data);
  }

  async updateNextPaxPropertyCluster(_id: Types.ObjectId, data: any) {
    return await this.model.findOneAndUpdate({ _id }, { $set: data }, { new: true });
  }

  async getNextPaxPropertyClusterList(user: UserDocument) {
    const filter = { status: true, deleted: false };

    if ((user?.userType as any)?.code !== 'admin') {
      const userPropertyList = await this.propertyService.getPropertyUser(user?._id);

      filter['propertyIds'] = {
        $elemMatch: {
          hhPropertyId: { $in: userPropertyList?.map((el) => el._id.toString()) },
        },
      };
    }

    return await this.model.find(filter).lean().exec();
  }

  async getClusterListWithPagination(
    getPropertyClusterDto: GetPropertyClusterDto,
    user: UserDocument,
  ) {
    const { page, pageSize, sortId, sortBy, search } = getPropertyClusterDto;

    const filter: any = { status: true, deleted: false };
    if (search) {
      filter.clusterName = { $regex: search, $options: 'i' };
    }

    if ((user?.userType as any)?.code !== 'admin') {
      const userPropertyList = await this.propertyService.getPropertyUser(user?._id);

      filter['propertyIds'] = {
        $elemMatch: {
          hhPropertyId: { $in: userPropertyList?.map((el) => el._id.toString()) },
        },
      };
    }

    const sort: any = {};
    if (sortBy && sortId) {
      sort[sortBy] = sortId === 'asc' ? 1 : -1;
    }

    const skip = (+page - 1) * +pageSize;
    const limit = +pageSize;

    const [data, totalCount] = await Promise.all([
      this.model.find(filter).sort(sort).skip(skip).limit(limit).exec(),
      this.model.countDocuments(filter),
    ]);

    const totalPage = Math.ceil(totalCount / pageSize);

    return {
      data,
      totalPage,
      totalCount,
      pageSize: limit,
    };
  }

  async getClusterListByHHPropertyId(hhPropertyId: string) {
    return await this.model
      .find({
        status: true,
        deleted: false,
        'propertyIds.hhPropertyId': hhPropertyId,
      })
      .exec();
  }

  async getNextPaxClusterById(_id: Types.ObjectId) {
    return await this.model.findById({ _id, status: true, deleted: false }).lean();
  }

  async getNextPaxCluster(data: any) {
    return await this.model.findOne(data).exec();
  }

  async getPropertyClusterModel(hhPropertyId: string){
    return await this.model.findOne({status:true, deleted:false,'propertyIds.hhPropertyId': hhPropertyId}).lean();
  }
}
