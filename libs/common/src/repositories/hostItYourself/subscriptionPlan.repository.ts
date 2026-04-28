import { Injectable } from '@nestjs/common';
import { SubscriptionPlanModel, UserDocument } from '@app/common/models';

import { Types } from 'mongoose';

@Injectable()
export class SubscriptionPlanRepository {
  constructor(private readonly subscriptionPlan: SubscriptionPlanModel) {}

  async getSubscriptionPlan(id: Types.ObjectId) {
    return await this.subscriptionPlan.findOne({_id: id})

  }

  async getSubscriptionPlanByHost(_id: Types.ObjectId) {
    return await this.subscriptionPlan.aggregate([
      {
        $lookup: {
          from: 'subscriptionasplans',
          localField: '_id',
          foreignField: 'subscriptionPlan',
          as: 'subscriptionAsPlans',
        },
      },
      {
        $unwind: {
          path: '$subscriptionAsPlans',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          'subscriptionAsPlans._id': new Types.ObjectId(_id),
        },
      },
      {
        $project: {
          _id: 1,
          name: 1,
          code: 1,
          description: 1,
          subscriptionAsPlans: 1,
          createdAt: 1,
          priceRules: 1,
          tenures: 1,
          status: 1,
        },
      },
    ])
  }

  

  async getSubscriptionPlanAll() {
    return await this.subscriptionPlan.find({});
  }

  async listSubscriptionPlan(page: number = 1, pageSize: number = 10) {
    const requestedData = await this.subscriptionPlan.aggregate([
      {
        $match: {
          status: true,
          deleted: false,
        },
      },
      {
        $project: {
          _id: 0,
          id: '$_id',
          name: 1,
          code: 1,
          isDefault: 1,
          description: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
      {
        $facet: {
          metadata: [{ $count: 'totalCount' }],
          data: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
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

  async createSubscriptionPlan(user: UserDocument, data: Object) {
    return this.subscriptionPlan.create({ createdBy: user._id, ...data });
  }

  async updateSubscriptionPlan(id: Types.ObjectId, user: UserDocument, data: Object) {
    return await this.subscriptionPlan.findByIdAndUpdate(
      id,
      { updatedBy: user._id, ...data },
      { new: true },
    );
  }

  async setDeafultSubscriptionPlan(id: Types.ObjectId, user: UserDocument) {
    return this.subscriptionPlan.bulkWrite([
      {
        updateOne: {
          filter: { isDefault: true },
          update: { isDefault: false, updatedBy: user._id },
        },
      },
      { updateOne: { filter: { _id: id }, update: { isDefault: true, updatedBy: user._id } } },
    ]);
  }

  async checkCodeForSubscriptionPlan(code: string, _id?: Types.ObjectId) {
    return (await this.subscriptionPlan.exists({ ...(_id ? { _id: { $ne: _id } } : {}), code }))
      ? true
      : false;
  }

  async statusUpdateSubscriptionPlan(_id: Types.ObjectId, user: UserDocument) {
    return this.subscriptionPlan.updateOne({ _id }, [
      {
        $set: {
          status: { $cond: { if: { $eq: ['$status', true] }, then: false, else: true } },
          updatedBy: new Types.ObjectId(user._id),
        },
      },
    ]);
  }

  async deleteSubscriptionPlan(id: Types.ObjectId, user: UserDocument) {
    return this.subscriptionPlan.findByIdAndUpdate(
      id,
      { deleted: true, deletedBy: user._id, deletedAt: new Date() },
      { new: true },
    );
  }

  async listSubscriptionPlanTenure(_id: Types.ObjectId, page: number = 1, pageSize: number = 10) {
    const requestedData = await this.subscriptionPlan.aggregate([
      { $match: { _id: new Types.ObjectId(_id) } },
      {
        $project: {
          tenures: {
            $filter: {
              input: '$tenures',
              as: 'tenure',
              cond: {
                $and: [{ $eq: ['$$tenure.status', true] }, { $eq: ['$$tenure.deleted', false] }],
              },
            },
          },
        },
      },
      {
        $project: {
          tenures: { $slice: ['$tenures', (page - 1) * pageSize, pageSize] },
          totalCount: { $size: '$tenures' },
        },
      },
    ]);
    return {
      totalCount: requestedData[0]?.totalCount ?? 0,
      page,
      pageSize,
      data: requestedData[0]?.tenures ? requestedData[0].tenures : [],
    };
  }

  async getSubscriptionPlanTenure(_id: Types.ObjectId) {
    return this.subscriptionPlan.findOne(
      { 'tenures._id': _id },
      { tenures: { $elemMatch: { _id } } },
    );
  }

  async createSubscriptionPlanTenure(
    id: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
    data: Object,
  ) {
    return this.subscriptionPlan.updateOne(
      { _id: id },
      { $push: { tenures: { _id, createdBy: user._id, ...data } } },
    );
  }

  async updateSubscriptionPlanTenure(
    _id: Types.ObjectId,
    id: Types.ObjectId,
    user: UserDocument,
    data: {
      name: string;
      code: string;
      description: string;
      quantity: number;
      tensureType: string;
    },
  ) {
    return await this.subscriptionPlan.updateOne(
      { _id, 'tenures._id': id },
      {
        $set: {
          'tenures.$.name': data.name,
          'tenures.$.code': data.code,
          'tenures.$.description': data.description,
          'tenures.$.quantity': data.quantity,
          'tenures.$.tensureType': data.tensureType,
          'tenures.$.updatedBy': user._id,
        },
      },
    );
  }

  async setDeafultSubscriptionPlanTenure(
    id: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
  ) {
    return this.subscriptionPlan.bulkWrite([
      {
        updateOne: {
          filter: { _id: id, tenures: { $elemMatch: { isDefault: true } } },
          update: { 'tenures.$.isDefault': false, 'tenures.$.updatedBy': user._id },
        },
      },
      {
        updateOne: {
          filter: { _id: id, tenures: { $elemMatch: { _id: _id } } },
          update: { 'tenures.$.isDefault': true, 'tenures.$.updatedBy': user._id },
        },
      },
    ]);
  }

  async checkCodeForSubscriptionPlanTenure(code: string, _id?: Types.ObjectId) {
    return (await this.subscriptionPlan.exists({
      tenures: { $elemMatch: { ...(_id ? { _id: { $ne: _id } } : {}), code } },
    }))
      ? true
      : false;
  }

  async statusUpdateSubscriptionPlanTenure(
    _id: Types.ObjectId,
    id: Types.ObjectId,
    status: boolean,
    user: UserDocument,
  ) {
    return this.subscriptionPlan.updateOne(
      { _id, 'tenures._id': id },
      {
        $set: {
          'tenures.$.status': status,
          'tenures.$.updatedBy': new Types.ObjectId(user._id),
        },
      },
    );
  }

  async deleteSubscriptionPlanTenure(id: Types.ObjectId, _id: Types.ObjectId, user: UserDocument) {
    return this.subscriptionPlan.updateOne(
      { _id: id, tenures: { $elemMatch: { _id } } },
      {
        'tenures.$.deleted': true,
        'tenures.$.deletedBy': user._id,
        'tenures.$.deletedAt': new Date(),
      },
      { new: true },
    );
  }

  async getSubscriptionPlanPriceRuleForOneProperty(_id: Types.ObjectId) {
    return await this.subscriptionPlan.findOne({
      _id,
      priceRules: { $elemMatch: { quantityFrom: 1, status: true, deleted: false } },
    });
  }

  async listSubscriptionPlanPriceRule(
    _id: Types.ObjectId,
    page: number = 1,
    pageSize: number = 10,
  ) {
    const requestedData = await this.subscriptionPlan.aggregate([
      { $match: { _id: new Types.ObjectId(_id) } },
      {
        $project: {
          priceRules: {
            $filter: {
              input: '$priceRules',
              as: 'priceRule',
              cond: {
                $and: [
                  { $eq: ['$$priceRule.status', true] },
                  { $eq: ['$$priceRule.deleted', false] },
                ],
              },
            },
          },
        },
      },
      {
        $project: {
          priceRules: { $slice: ['$priceRules', (page - 1) * pageSize, pageSize] },
          totalCount: { $size: '$priceRules' },
        },
      },
    ]);
    return {
      totalCount: requestedData[0]?.totalCount ?? 0,
      page,
      pageSize,
      data: requestedData[0]?.priceRules ? requestedData[0].priceRules : [],
    };
  }

  async getSubscriptionPlanPriceRule(_id: Types.ObjectId) {
    return this.subscriptionPlan.findOne(
      { 'priceRules._id': _id },
      { priceRules: { $elemMatch: { _id } } },
    );
  }

  async createSubscriptionPlanPriceRule(
    id: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
    data: Object,
  ) {
    return this.subscriptionPlan.updateOne(
      { _id: id },
      { $push: { priceRules: { _id, createdBy: user._id, ...data } } },
    );
  }

  async updateSubscriptionPlanPriceRule(
    _id: Types.ObjectId,
    id: Types.ObjectId,
    user: UserDocument,
    data: {
      name: string;
      code: string;
      description: string;
      quantityFrom: number;
      quantityTo: number;
      perDayIncludesTax: boolean;
      perDayGstPercentage: number;
      perDayGstAmount: number;
      perDayAmount: number;
      perDayTotalAmount: number;
      includesTax: boolean;
      gstPercentage: number;
      gstAmount: number;
      amount: number;
      totalAmount: number;
    },
  ) {
    return await this.subscriptionPlan.updateOne(
      { _id, 'priceRules._id': id },
      {
        $set: {
          'priceRules.$.name': data.name,
          'priceRules.$.code': data.code,
          'priceRules.$.description': data.description,
          'priceRules.$.quantityFrom': data.quantityFrom,
          'priceRules.$.quantityTo': data.quantityTo,
          'priceRules.$.perDayIncludesTax': data.perDayIncludesTax,
          'priceRules.$.perDayGstPercentage': data.perDayGstPercentage,
          'priceRules.$.perDayGstAmount': data.perDayGstAmount,
          'priceRules.$.perDayAmount': data.perDayAmount,
          'priceRules.$.perDayTotalAmount': data.perDayTotalAmount,
          'priceRules.$.includesTax': data.includesTax,
          'priceRules.$.gstPercentage': data.gstPercentage,
          'priceRules.$.gstAmount': data.gstAmount,
          'priceRules.$.amount': data.amount,
          'priceRules.$.totalAmount': data.totalAmount,
          'priceRules.$.updatedBy': user._id,
        },
      },
    );
  }

  async setDeafultSubscriptionPlanPriceRule(
    id: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
  ) {
    return this.subscriptionPlan.bulkWrite([
      {
        updateOne: {
          filter: { _id: id, priceRules: { $elemMatch: { isDefault: true } } },
          update: { 'priceRules.$.isDefault': false, 'priceRules.$.updatedBy': user._id },
        },
      },
      {
        updateOne: {
          filter: { _id: id, priceRules: { $elemMatch: { _id: _id } } },
          update: { 'priceRules.$.isDefault': true, 'priceRules.$.updatedBy': user._id },
        },
      },
    ]);
  }

  async checkCodeForSubscriptionPlanPriceRule(code: string, _id?: Types.ObjectId) {
    return (await this.subscriptionPlan.exists({
      priceRules: { $elemMatch: { ...(_id ? { _id: { $ne: _id } } : {}), code } },
    }))
      ? true
      : false;
  }

  async statusUpdateSubscriptionPlanPriceRule(
    _id: Types.ObjectId,
    id: Types.ObjectId,
    status: boolean,
    user: UserDocument,
  ) {
    return this.subscriptionPlan.updateOne(
      { _id, 'priceRules._id': id },
      {
        $set: {
          'priceRules.$.status': status,
          'priceRules.$.updatedBy': new Types.ObjectId(user._id),
        },
      },
    );
  }

  async deleteSubscriptionPlanPriceRule(
    id: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
  ) {
    return this.subscriptionPlan.updateOne(
      { _id: id, priceRules: { $elemMatch: { _id } } },
      {
        'priceRules.$.deleted': true,
        'priceRules.$.deletedBy': user._id,
        'priceRules.$.deletedAt': new Date(),
      },
      { new: true },
    );
  }

  async getDefaultPlan() {
    return this.subscriptionPlan.findOne({ isDefault: true, status: true, deleted: false });
  }
  async getDefaultPlanByCode(code: string) {
    return this.subscriptionPlan.findOne({ code: code, status: true, deleted: false });
  }
}
