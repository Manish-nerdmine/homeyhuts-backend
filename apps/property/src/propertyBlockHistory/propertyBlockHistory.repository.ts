import { Model, PipelineStage, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import {
  AbstractRepository,
  BlockTransactionType,
  ClusterBlockDetailsStatus,
  NextpaxBlockDetailsStatus,
  PropertyBlockHistoryDocument,
} from '@app/common';
import { ObjectId } from 'mongodb';

@Injectable()
export class PropertyBlockHistoryRepository extends AbstractRepository<PropertyBlockHistoryDocument> {
  protected readonly logger = new Logger(PropertyBlockHistoryRepository.name);

  constructor(
    @InjectModel(PropertyBlockHistoryDocument.name)
    propertyBlockHistoryDocument: Model<PropertyBlockHistoryDocument>,
  ) {
    super(propertyBlockHistoryDocument);
  }
  async upsertBlockHistory(d: {
    id: Types.ObjectId | null;
    type?: string;
    blockDetails?: Record<string, any>;
    nextpaxBlockDetails?: Record<string, any>;
    clusterDetails?: Record<string, any>;
    bookingId?: Types.ObjectId;
    propertyId?: Types.ObjectId;
  }) {
    try {
      const bookingId = d?.bookingId ? new ObjectId(d?.bookingId?.toString()) : undefined;
      const propertyId = d?.propertyId ? new ObjectId(d?.propertyId?.toString()) : undefined;

      if (d.id === null) {
        return this.model.create({
          type: d.type,
          transactions: [
            {
              type: BlockTransactionType.BLOCK,
              blockDetails: d.blockDetails,
            },
            {
              type: BlockTransactionType.NEXTPAXBLOCK,
              nextpaxBlockDetails: {
                status: NextpaxBlockDetailsStatus.NOT_CONNECTED,
              },
            },
            {
              type: BlockTransactionType.CLUSTER,
              clusterDetails: {
                status: ClusterBlockDetailsStatus.NOT_CONNECTED,
              },
            },
          ],
          bookingId,
          propertyId,
        });
      } else {
        const existingData = await this.model
          .findOne({
            _id: d.id,
          })
          .select(['transactions'])
          .lean();

        if (d.nextpaxBlockDetails) {
          await this.model.updateOne(
            {
              _id: d.id,
            },
            {
              $set: {
                transactions: existingData?.transactions?.map((el) => {
                  if (el.type === BlockTransactionType.NEXTPAXBLOCK) {
                    return { ...el, nextpaxBlockDetails: d.nextpaxBlockDetails };
                  } else {
                    return el;
                  }
                }),
              },
            },
          );
        }

        if (d.clusterDetails) {
          await this.model.updateOne(
            {
              _id: d.id,
            },
            {
              $set: {
                transactions: existingData?.transactions?.map((el) => {
                  if (el.type === BlockTransactionType.CLUSTER) {
                    return { ...el, clusterDetails: d.clusterDetails };
                  } else {
                    return el;
                  }
                }),
              },
            },
          );
        }
      }
    } catch (e) {
      console.error(e);
    }
  }

  async listBlockHistory(d: { page: number; pageSize: number }) {
    const { page, pageSize } = d;
    const pipeline: PipelineStage[] = [];

    pipeline.push({
      $facet: {
        metaData: [
          {
            $count: 'total',
          },
        ],
        records: [
          { $skip: (page - 1) * pageSize },
          { $limit: +pageSize },
          {
            $project: {
              type: 1,
              propertyId: 1,
              createdAt: 1,
              bookingId: 1,
            },
          },
          {
            $lookup: {
              from: 'propertydocuments',
              as: 'propertyDetails',
              foreignField: '_id',
              localField: 'propertyId',
              pipeline: [
                {
                  $project: {
                    propertySerialId: 1,
                    title: 1,
                  },
                },
              ],
            },
          },
          {
            $unwind: '$propertyDetails',
          },
        ],
      },
    });

    const data = await this.aggregate(pipeline);

    const records = data?.[0]?.records || [];
    let totalCount = data?.[0]?.metaData?.[0]?.total || 0;

    if (records.length === 0) {
      totalCount = 0;
    }

    return {
      data: records,
      totalCount: totalCount,
      totalPage: +Math.floor((totalCount - 1) / pageSize) + 1 || 0,
      pageSize: +pageSize,
    };
  }

  async getBlockHistory(id: string) {
    const pipeline: PipelineStage[] = [
      {
        $match: {
          _id: new ObjectId(id),
        },
      },
      {
        $lookup: {
          from: 'propertydocuments',
          as: 'propertyDetails',
          foreignField: '_id',
          localField: 'propertyId',
          pipeline: [
            {
              $project: {
                propertySerialId: 1,
                title: 1,
              },
            },
          ],
        },
      },
      {
        $unwind: '$propertyDetails',
      },
      {
        $addFields: {
          mappingPropertyIds: '$transactions.clusterDetails.mappingDetails.propertyId',
        },
      },
      {
        $unwind: '$mappingPropertyIds',
      },
      {
        $lookup: {
          from: 'propertydocuments',
          as: 'propertyDetailsList',
          foreignField: '_id',
          localField: 'mappingPropertyIds',
          pipeline: [
            {
              $project: {
                propertySerialId: 1,
                title: 1,
              },
            },
          ],
        },
      },
      {
        $set: {
          transactions: {
            $map: {
              input: '$transactions',
              as: 'transaction',
              in: {
                $cond: {
                  if: {
                    $eq: ['$$transaction.type', 'cluster'],
                  },
                  then: {
                    $mergeObjects: [
                      '$$transaction',
                      {
                        clusterDetails: {
                          $mergeObjects: [
                            '$$transaction.clusterDetails',
                            {
                              mappingDetails: {
                                $map: {
                                  input: '$$transaction.clusterDetails.mappingDetails',
                                  as: 'mapDetail',
                                  in: {
                                    $mergeObjects: [
                                      '$$mapDetail',
                                      {
                                        propertyDetails: {
                                          $arrayElemAt: [
                                            {
                                              $filter: {
                                                input: '$propertyDetailsList',
                                                as: 'property',
                                                cond: {
                                                  $eq: ['$$property._id', '$$mapDetail.propertyId'],
                                                },
                                              },
                                            },
                                            0,
                                          ],
                                        },
                                      },
                                    ],
                                  },
                                },
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                  else: '$$transaction',
                },
              },
            },
          },
        },
      },
      {
        $unset: ['mappingPropertyIds', 'propertyDetailsList'],
      },
    ];

    return (await this.aggregate(pipeline))[0];
  }
}
