import { Injectable } from '@nestjs/common';
import { PayPerBookingHostPlanSettingModel  } from '@app/common/models';

import { Types } from 'mongoose';

@Injectable()
export class PayPerBookingHostPlanRepository {
    constructor(private readonly payPerBookingHostPlan: PayPerBookingHostPlanSettingModel) {}

   async createPayPerBookingHostPlan(
    hostId: Types.ObjectId,
    hostRequestForm: Types.ObjectId | null,
    startDate: Date,
    payPerBookingPlanId: Types.ObjectId,
    rezeypayUserAccountId?: Types.ObjectId,
   ) {
    return await this.payPerBookingHostPlan.create({
        host: hostId,
        hostRequestForm: hostRequestForm,
        startDate: startDate,
        rezeypayUserAccountId: rezeypayUserAccountId,
        payPerBookingPlanId: payPerBookingPlanId,
    })
   }

   async findPayPerBookingHostPlanById(_id: Types.ObjectId) {
    return await this.payPerBookingHostPlan.findById(_id);
   }

   async findPayPerBookingHostPlanByHost(hostId: Types.ObjectId) {
    return await this.payPerBookingHostPlan.findOne({ host: hostId, status: true, deleted: false });
   }

   async findPayPerBookingHostPlanByHostRequestForm(hostRequestForm: Types.ObjectId) {
    return await this.payPerBookingHostPlan.findOne({ hostRequestForm: hostRequestForm, status: true, deleted: false }).populate('hostRequestForm');
   }

   async updatePricePlanPayPerBooking(host: Types.ObjectId, payPerBookingPlanId: Types.ObjectId){
    return await this.payPerBookingHostPlan.findOneAndUpdate({host: host}, {$set: {payPerBookingPlanId: payPerBookingPlanId}})

   }

   async getPlanListPayPerBooking(page: number, pageSize: number, search: string) {
    const query: any = { status: true, deleted: false };
    const pipeline: any[] = [
      { $match: query },
      {
        $lookup: {
          from: 'hostrequestforms',
          localField: 'hostRequestForm',
          foreignField: '_id',
          as: 'hostDetails',
        },
      },
    ];

    if (search) {
      const searchQuery = { $regex: search, $options: 'i' };
      pipeline.push({
        $match: {
          $or: [
            { 'hostDetails.formData.fullName': searchQuery },
            { 'hostDetails.formData.mobile': searchQuery },
            { 'hostDetails.formData.email': searchQuery },
          ],
        },
      });
    }

    pipeline.push(
      {
        $project: {
          _id: 0,
          id: '$_id',
          host: 1,
          startDate: 1,
          payPerBookingPlanId: 1,
          status: 1,
          hostRequestForm: {
            id: { $arrayElemAt: ['$hostDetails._id', 0] },
            formData: { $arrayElemAt: ['$hostDetails.formData', 0] },
            planType: { $arrayElemAt: ['$hostDetails.planType', 0] },
          }
        }
      },
      {
        $sort: { startDate: -1 }
      },
      {
        $facet: {
          metadata: [{ $count: 'totalCount' }],
          data: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }]
        }
      }
    );

    const requestedData = await this.payPerBookingHostPlan.aggregate(pipeline);

    return {
      totalCount: requestedData[0]?.metadata[0]?.totalCount ?? 0,
      page,
      pageSize,
      data: requestedData[0]?.data ?? [],
    };
   }

}