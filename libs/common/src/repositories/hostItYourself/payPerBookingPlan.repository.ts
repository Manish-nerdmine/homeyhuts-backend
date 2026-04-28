import { Injectable } from '@nestjs/common';
import { PayPerBookingPlanModel, UserDocument } from '@app/common/models';

import { Types } from 'mongoose';

@Injectable()
export class PayPerBookingPlanRepository {
  constructor(private readonly payPerBookingPlan: PayPerBookingPlanModel) {}

  async getPayPerBookingPlan(id: Types.ObjectId) {
    return await this.payPerBookingPlan.findById(id);
  }

  async listPayPerBookingPlan(page: number = 1, pageSize: number = 10) {
    const requestedData = await this.payPerBookingPlan.aggregate([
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

  async createPayPerBookingPlan(user: UserDocument, data: object) {
    return this.payPerBookingPlan.create({ createdBy: user._id, ...data });
  }

  async updatePayPerBookingPlan(id: Types.ObjectId, user: UserDocument, data: object) {
    return await this.payPerBookingPlan.findByIdAndUpdate(
      id,
      { updatedBy: user._id, ...data },
      { new: true },
    );
  }

  async setDeafultPayPerBookingPlan(id: Types.ObjectId, user: UserDocument) {
    return this.payPerBookingPlan.bulkWrite([
      {
        updateOne: {
          filter: { isDefault: true },
          update: { isDefault: false, updatedBy: user._id },
        },
      },
      { updateOne: { filter: { _id: id }, update: { isDefault: true, updatedBy: user._id } } },
    ]);
  }

  async checkCodeForPayPerBookingPlan(code: string, _id?: Types.ObjectId) {
    return (await this.payPerBookingPlan.exists({ ...(_id ? { _id: { $ne: _id } } : {}), code }))
      ? true
      : false;
  }

  async statusUpdatePayPerBookingPlan(_id: Types.ObjectId, user: UserDocument) {
    return this.payPerBookingPlan.updateOne({ _id }, [
      {
        $set: {
          status: { $cond: { if: { $eq: ['$status', true] }, then: false, else: true } },
          updatedBy: new Types.ObjectId(user._id),
        },
      },
    ]);
  }

  async deletePayPerBookingPlan(id: Types.ObjectId, user: UserDocument) {
    return this.payPerBookingPlan.findByIdAndUpdate(
      id,
      { deleted: true, deletedBy: user._id, deletedAt: new Date() },
      { new: true },
    );
  }

  async listPayPerBookingPlanTenure(_id: Types.ObjectId, page: number = 1, pageSize: number = 10) {
    const requestedData = await this.payPerBookingPlan.aggregate([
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

  async getPayPerBookingPlanTenure(_id: Types.ObjectId) {
    return this.payPerBookingPlan.findOne(
      { 'tenures._id': _id },
      { tenures: { $elemMatch: { _id } } },
    );
  }

  async createPayPerBookingPlanTenure(
    id: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
    data: object,
  ) {
    return this.payPerBookingPlan.updateOne(
      { _id: id },
      { $push: { tenures: { _id, createdBy: user._id, ...data } } },
    );
  }

  async updatePayPerBookingPlanTenure(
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
    return await this.payPerBookingPlan.updateOne(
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

  async setDeafultPayPerBookingPlanTenure(
    id: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
  ) {
    return this.payPerBookingPlan.bulkWrite([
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

  async checkCodeForPayPerBookingPlanTenure(code: string, _id?: Types.ObjectId) {
    return (await this.payPerBookingPlan.exists({
      tenures: { $elemMatch: { ...(_id ? { _id: { $ne: _id } } : {}), code } },
    }))
      ? true
      : false;
  }

  async statusUpdatePayPerBookingPlanTenure(
    _id: Types.ObjectId,
    id: Types.ObjectId,
    status: boolean,
    user: UserDocument,
  ) {
    return this.payPerBookingPlan.updateOne(
      { _id, 'tenures._id': id },
      {
        $set: {
          'tenures.$.status': status,
          'tenures.$.updatedBy': new Types.ObjectId(user._id),
        },
      },
    );
  }

  async deletePayPerBookingPlanTenure(id: Types.ObjectId, _id: Types.ObjectId, user: UserDocument) {
    return this.payPerBookingPlan.updateOne(
      { _id: id, tenures: { $elemMatch: { _id } } },
      {
        'tenures.$.deleted': true,
        'tenures.$.deletedBy': user._id,
        'tenures.$.deletedAt': new Date(),
      },
      { new: true },
    );
  }

  async getPayPerBookingPlanPriceRuleForOneProperty(_id: Types.ObjectId) {
    return await this.payPerBookingPlan.findOne({
      _id,
      priceRules: { $elemMatch: { quantityFrom: 1, status: true, deleted: false } },
    });
  }

  async listPayPerBookingPlanPriceRule(
    _id: Types.ObjectId,
    page: number = 1,
    pageSize: number = 10,
  ) {
    const requestedData = await this.payPerBookingPlan.aggregate([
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

  async getPayPerBookingPlanPriceRule(_id: Types.ObjectId) {
    return this.payPerBookingPlan.findOne(
      { 'priceRules._id': _id },
      { priceRules: { $elemMatch: { _id } } },
    );
  }

  async createPayPerBookingPlanPriceRule(
    id: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
    data: object,
  ) {
    return this.payPerBookingPlan.updateOne(
      { _id: id },
      { $push: { priceRules: { _id, createdBy: user._id, ...data } } },
    );
  }

  async updatePayPerBookingPlanPriceRule(
    _id: Types.ObjectId,
    id: Types.ObjectId,
    user: UserDocument,
    data: {
      name: string;
      code: string;
      description: string;
      quantityFrom: number;
      quantityTo: number;
      isPercentage: boolean;
      value: number;
      includesTax: boolean;
      gstPercentage: number;
      gstAmount: number;
      amount: number;
      totalAmount: number;
    },
  ) {
    return await this.payPerBookingPlan.updateOne(
      { _id, 'priceRules._id': id },
      {
        $set: {
          'priceRules.$.name': data.name,
          'priceRules.$.code': data.code,
          'priceRules.$.description': data.description,
          'priceRules.$.quantityFrom': data.quantityFrom,
          'priceRules.$.quantityTo': data.quantityTo,
          'priceRules.$.isPercentage': data.isPercentage,
          'priceRules.$.value': data.value,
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

  async setDeafultPayPerBookingPlanPriceRule(
    id: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
  ) {
    return this.payPerBookingPlan.bulkWrite([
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

  async checkCodeForPayPerBookingPlanPriceRule(code: string, _id?: Types.ObjectId) {
    return (await this.payPerBookingPlan.exists({
      priceRules: { $elemMatch: { ...(_id ? { _id: { $ne: _id } } : {}), code } },
    }))
      ? true
      : false;
  }

  async statusUpdatePayPerBookingPlanPriceRule(
    _id: Types.ObjectId,
    id: Types.ObjectId,
    status: boolean,
    user: UserDocument,
  ) {
    return this.payPerBookingPlan.updateOne(
      { _id, 'priceRules._id': id },
      {
        $set: {
          'priceRules.$.status': status,
          'priceRules.$.updatedBy': new Types.ObjectId(user._id),
        },
      },
    );
  }

  async deletePayPerBookingPlanPriceRule(
    id: Types.ObjectId,
    _id: Types.ObjectId,
    user: UserDocument,
  ) {
    return this.payPerBookingPlan.updateOne(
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
    return this.payPerBookingPlan.findOne({ isDefault: true, status: true, deleted: false });
  }
}
