import { Injectable } from '@nestjs/common';
import { ChannelManagerPlanModel, UserDocument } from '@app/common/models';

import { Types } from 'mongoose';

@Injectable()
export class ChannelManagerPlanRepository {
  constructor(private readonly channelManagerPlan: ChannelManagerPlanModel) {}

  async getChannelManagerPlan(id: Types.ObjectId) {
    return await this.channelManagerPlan.findById(id);
  }

  async listChannelManagerPlan(page: number = 1, pageSize: number = 10) {
    const requestedData = await this.channelManagerPlan.aggregate([
      { $match: {
          status: true,
          deleted: false,
        }
      },
      { $project: {
          _id: 0,
          id: '$_id',
          name: 1,
          code: 1,
          isDefault: 1,
          description: 1,
          createdAt: 1,
          updatedAt: 1,
        }
      },
      { $facet: {
          metadata: [{ $count: 'totalCount' }],
          data: [
            { $skip: (page - 1) * pageSize },
            { $limit: pageSize },
          ],
        },
      },
    ]);
    return {
      totalCount: requestedData[0].metadata[0]?.totalCount ?? 0,
      page,
      pageSize,
      data: requestedData[0].data,
    };
  }

  async createChannelManagerPlan(user: UserDocument, data: Object) {
    return this.channelManagerPlan.create({ createdBy: user._id, ...data});
  }

  async updateChannelManagerPlan(id: Types.ObjectId, user: UserDocument, data: Object) {
    return await this.channelManagerPlan.findByIdAndUpdate(id, { updatedBy: user._id, ...data }, { new: true });
  }

  async setDeafultChannelManagerPlan(id: Types.ObjectId, user: UserDocument) {
    return this.channelManagerPlan.bulkWrite([
      { updateOne: { filter: { isDefault: true }, update: { isDefault: false, updatedBy: user._id } } },
      { updateOne: { filter: { _id: id }, update: { isDefault: true, updatedBy: user._id } } }
    ]);
  }

  async checkCodeForChannelManagerPlan(code: string, _id?: Types.ObjectId) {
    return await this.channelManagerPlan.exists({ ...(_id ? { _id: { $ne: _id } } : {}), code }) ? true : false
  }

  async statusUpdateChannelManagerPlan(_id: Types.ObjectId, user: UserDocument) {
    return this.channelManagerPlan.updateOne({ _id }, [
      {
        $set: {
          status: { $cond: { if: { $eq: ["$status", true] }, then: false, else: true } },
          updatedBy: new Types.ObjectId(user._id)
        }
      }
    ]);
  }

  async deleteChannelManagerPlan(id: Types.ObjectId, user: UserDocument) {
    return this.channelManagerPlan.findByIdAndUpdate(id, { deleted: true, deletedBy: user._id, deletedAt: new Date() }, { new: true });
  }

  async listChannelManagerPlanTenure(_id: Types.ObjectId, page: number = 1, pageSize: number = 10) {
    const requestedData = await this.channelManagerPlan.aggregate([
      { $match: { _id: new Types.ObjectId(_id) } },
      {
        $project: {
          tenures: {
            $filter: {
              input: "$tenures",
              as: "tenure",
              cond: {
                $and: [
                  { $eq: ["$$tenure.status", true] },
                  { $eq: ["$$tenure.deleted", false] }
                ]
              }
            }
          }
        }
      },
      {
        $project: {
          tenures: { $slice: ["$tenures", (page - 1) * pageSize, pageSize] },
          totalCount: { $size: "$tenures" }
        }
      }
    ]);
    return {
      totalCount: requestedData[0]?.totalCount ?? 0,
      page,
      pageSize,
      data: requestedData[0]?.tenures ? requestedData[0].tenures : [],
    };
  }

  async getChannelManagerPlanTenure(_id: Types.ObjectId) {
    return this.channelManagerPlan.findOne({ "tenures._id": _id }, { tenures: { $elemMatch: { _id } } });
  }

  async createChannelManagerPlanTenure(id: Types.ObjectId, _id: Types.ObjectId, user: UserDocument, data: Object) {
    return this.channelManagerPlan.updateOne({ _id: id }, { $push: { tenures: { _id, createdBy: user._id, ...data} } });
  }

  async updateChannelManagerPlanTenure(_id: Types.ObjectId, id: Types.ObjectId, user: UserDocument, data: { name: string, code: string, description: string, quantity: number, tensureType: string }) {
    return await this.channelManagerPlan.updateOne(
      { _id, "tenures._id": id },
      { $set: {
        "tenures.$.name": data.name,
        "tenures.$.code": data.code,
        "tenures.$.description": data.description,
        "tenures.$.quantity": data.quantity,
        "tenures.$.tensureType": data.tensureType,
        "tenures.$.updatedBy": user._id
      }});
  }

  async setDeafultChannelManagerPlanTenure(id: Types.ObjectId, _id: Types.ObjectId, user: UserDocument) {
    return this.channelManagerPlan.bulkWrite([
      { updateOne: { filter: { _id: id, tenures: { $elemMatch: { isDefault: true } } }, update: { "tenures.$.isDefault": false, "tenures.$.updatedBy": user._id } } },
      { updateOne: { filter: { _id: id, tenures: { $elemMatch: { _id: _id } } }, update: { "tenures.$.isDefault": true, "tenures.$.updatedBy": user._id } } }
    ]);
  }

  async checkCodeForChannelManagerPlanTenure(code: string, _id?: Types.ObjectId) {
    return await this.channelManagerPlan.exists({ tenures: { $elemMatch: { ...(_id ? {_id: { $ne: _id }} : {}), code } } }) ? true : false
  }

  async statusUpdateChannelManagerPlanTenure(_id: Types.ObjectId, id: Types.ObjectId, status: boolean, user: UserDocument) {
    return this.channelManagerPlan.updateOne(
      { _id, "tenures._id": id },
      {
        $set: {
          "tenures.$.status": status,
          "tenures.$.updatedBy": new Types.ObjectId(user._id)
        }
      }
    );
  }

  async deleteChannelManagerPlanTenure(id: Types.ObjectId, _id: Types.ObjectId, user: UserDocument) {
    return this.channelManagerPlan.updateOne({ _id: id, tenures: { $elemMatch: { _id } } }, { "tenures.$.deleted": true, "tenures.$.deletedBy": user._id, "tenures.$.deletedAt": new Date() }, { new: true });
  }


  async getChannelManagerPlanPriceRuleForOneProperty(id: Types.ObjectId) {
    return await this.channelManagerPlan.findOne({ _id: new Types.ObjectId(id), priceRules: { $elemMatch: { quantityFrom: 1, status: true, deleted: false } } });
  }

  async listChannelManagerPlanPriceRule(_id: Types.ObjectId, page: number = 1, pageSize: number = 10) {
    const requestedData = await this.channelManagerPlan.aggregate([
      { $match: { _id: new Types.ObjectId(_id) } },
      {
        $project: {
          priceRules: {
            $filter: {
              input: "$priceRules",
              as: "priceRule",
              cond: {
                $and: [
                  { $eq: ["$$priceRule.status", true] },
                  { $eq: ["$$priceRule.deleted", false] }
                ]
              }
            }
          }
        }
      },
      {
        $project: {
          priceRules: { $slice: ["$priceRules", (page - 1) * pageSize, pageSize] },
          totalCount: { $size: "$priceRules" }
        }
      }
    ]);
    return {
      totalCount: requestedData[0]?.totalCount ?? 0,
      page,
      pageSize,
      data: requestedData[0]?.priceRules ? requestedData[0].priceRules : [],
    };
  }

  async getChannelManagerPlanPriceRule(_id: Types.ObjectId) {
    return this.channelManagerPlan.findOne({ "priceRules._id": _id }, { priceRules: { $elemMatch: { _id } } });
  }

  async createChannelManagerPlanPriceRule(id: Types.ObjectId, _id: Types.ObjectId, user: UserDocument, data: Object) {
    return this.channelManagerPlan.updateOne({ _id: id }, { $push: { priceRules: { _id, createdBy: user._id, ...data} } });
  }

  async updateChannelManagerPlanPriceRule(_id: Types.ObjectId, id: Types.ObjectId, user: UserDocument,
      data: {
        name: string,
        code: string,
        description: string,
        quantityFrom: number,
        quantityTo: number,
        perDayIncludesTax: boolean,
        perDayGstPercentage: number,
        perDayGstAmount: number,
        perDayAmount: number,
        perDayTotalAmount: number,
        includesTax: boolean,
        gstPercentage: number,
        gstAmount: number,
        amount: number,
        totalAmount: number
    }) {
    return await this.channelManagerPlan.updateOne(
      { _id, "priceRules._id": id },
      { $set: {
        "priceRules.$.name": data.name,
        "priceRules.$.code": data.code,
        "priceRules.$.description": data.description,
        "priceRules.$.quantityFrom": data.quantityFrom,
        "priceRules.$.quantityTo": data.quantityTo,
        "priceRules.$.perDayIncludesTax": data.perDayIncludesTax,
        "priceRules.$.perDayGstPercentage": data.perDayGstPercentage,
        "priceRules.$.perDayGstAmount": data.perDayGstAmount,
        "priceRules.$.perDayAmount": data.perDayAmount,
        "priceRules.$.perDayTotalAmount": data.perDayTotalAmount,
        "priceRules.$.includesTax": data.includesTax,
        "priceRules.$.gstPercentage": data.gstPercentage,
        "priceRules.$.gstAmount": data.gstAmount,
        "priceRules.$.amount": data.amount,
        "priceRules.$.totalAmount": data.totalAmount,
        "priceRules.$.updatedBy": user._id
      }});
  }

  async setDeafultChannelManagerPlanPriceRule(id: Types.ObjectId, _id: Types.ObjectId, user: UserDocument) {
    return this.channelManagerPlan.bulkWrite([
      { updateOne: { filter: { _id: id, priceRules: { $elemMatch: { isDefault: true } } }, update: { "priceRules.$.isDefault": false, "priceRules.$.updatedBy": user._id } } },
      { updateOne: { filter: { _id: id, priceRules: { $elemMatch: { _id: _id } } }, update: { "priceRules.$.isDefault": true, "priceRules.$.updatedBy": user._id } } }
    ]);
  }

  async checkCodeForChannelManagerPlanPriceRule(code: string, _id?: Types.ObjectId) {
    return await this.channelManagerPlan.exists({ priceRules: { $elemMatch: { ...(_id ? {_id: { $ne: _id }} : {}), code } } }) ? true : false
  }

  async statusUpdateChannelManagerPlanPriceRule(_id: Types.ObjectId, id: Types.ObjectId, status: boolean, user: UserDocument) {
    return this.channelManagerPlan.updateOne(
      { _id, "priceRules._id": id },
      {
        $set: {
          "priceRules.$.status": status,
          "priceRules.$.updatedBy": new Types.ObjectId(user._id)
        }
      }
    );
  }

  async deleteChannelManagerPlanPriceRule(id: Types.ObjectId, _id: Types.ObjectId, user: UserDocument) {
    return this.channelManagerPlan.updateOne({ _id: id, priceRules: { $elemMatch: { _id } } }, { "priceRules.$.deleted": true, "priceRules.$.deletedBy": user._id, "priceRules.$.deletedAt": new Date() }, { new: true });
  }

  async getChannelManagerPlanByHost(_id: Types.ObjectId) {
    const result = await this.channelManagerPlan.aggregate([
      {
        $lookup: {
          from: 'channelmanagerasplans',
          localField: '_id',
          foreignField: 'channelManagerPlan',
          as: 'channelManagerAsPlans',
        },
      },
      {
        $unwind: {
          path: '$channelManagerAsPlans',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'channelManagerAsPlans._id': _id,
        }
      },
      {
        $addFields: {
          tenures: {
            $filter: {
              input: "$tenures",
              as: "tenure",
              cond: { $eq: ["$$tenure._id", "$channelManagerAsPlans.channelManagerTenure"] }
            }
          }
        }
      },
      {
        $project: {
          _id: 1,
          name: 1,
          code: 1,
          description: 1,
          tenures: 1,
        },
      },
    ]);
    return result;
  }

  async getDefaultPlan() {
    return this.channelManagerPlan.findOne({ isDefault: true, status: true, deleted: false });
  }

  async getPlanByCode(code: string) {
    return this.channelManagerPlan.findOne({ code, status: true, deleted: false });

  }

  async getDefaultPlanByCode(code: string) {
    return this.channelManagerPlan.findOne({ code, isDefault: true, status: true, deleted: false });
  }

  // i wall pass property count and get the plan from price value and return the plan
  async getPlanFromPropertyCount(propertyCount: number) {
    return this.channelManagerPlan.findOne({ priceRules: { $elemMatch: { quantityFrom: { $lte: propertyCount }, quantityTo: { $gte: propertyCount } } } });
  }
}
