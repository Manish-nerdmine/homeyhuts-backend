import { Injectable } from '@nestjs/common';
import { HostDueModel, DueStatus, HostInvoiceAndReceiptCounterModel } from '@app/common';

import { Types } from 'mongoose';

@Injectable()
export class HostDueRepository {
  constructor(
    private readonly hostDue: HostDueModel,
    private readonly hostInvoiceAndReceiptCounter: HostInvoiceAndReceiptCounterModel
  ) { }

  async getHostDue(hostPlanSetting: Types.ObjectId) {
    return await this.hostDue.findOne({ hostPlanSetting, status: true, deleted: false });
  }

  async getHostDueByPlanSettingId(hostPlanSetting: Types.ObjectId, dueType: string) {
    return await this.hostDue.findOne({ hostPlanSetting, status: true, deleted: false });
  }

  async getHostDueByHost(host: Types.ObjectId) {
    return await this.hostDue.findOne({ host, status: true, deleted: false });
  }

  async getHostDueList(
    page: number,
    pageSize: number,
    startDate: Date,
    endDate: Date,
    host: Types.ObjectId,
    dueType: string,
    dueStatus: string,
    dueFromDate: Date,
    dueToDate: Date,
    dueDate: Date,
    billDate: Date,
    paymentId: string,
    paymentStatus: string,
    search?: string,
    hostIds?: Types.ObjectId[],
    hostPlanSettingIds?: Types.ObjectId[],
  ) {
    const query = { status: true, deleted: false };

    if (host) {
      query['host'] = host;
    }

    if (hostIds !== undefined) {
      query['host'] = { $in: hostIds };
    }

    if (hostPlanSettingIds !== undefined) {
      query['hostPlanSetting'] = { $in: hostPlanSettingIds };
    }

    if (dueType) {
      query['dueType'] = dueType;
    }

    if (startDate && endDate) {
      query['createdAt'] = { $gte: startDate, $lte: endDate };
    }




    if (dueStatus) {
      if (dueStatus === DueStatus.OVERDUE) {
        // Query for both:
        // 1. Records already marked as OVERDUE in DB (from old cron job)
        // 2. PENDING/CREATED dues with past due dates (computed as OVERDUE)
        query['$or'] = [
          { dueStatus: DueStatus.OVERDUE },
          {
            dueStatus: { $in: [DueStatus.PENDING, DueStatus.CREATED] },
            dueDate: { $lt: new Date() }
          }
        ];
      } else if (dueStatus === DueStatus.PENDING || dueStatus === DueStatus.CREATED) {
        // Query for PENDING/CREATED dues that are NOT overdue
        query['dueStatus'] = { $in: [DueStatus.PENDING, DueStatus.CREATED] };
        // Exclude overdue items (dueDate < now)
        query['dueDate'] = { $gte: new Date() };
      } else {
        query['dueStatus'] = dueStatus;
      }
    }

    if (dueFromDate && dueToDate) {
      query['dueFromDate'] = { $gte: dueFromDate, $lte: dueToDate };
    }

    if (billDate) {
      // Normalize to date-only comparison (ignore time)
      const startOfDay = new Date(billDate);
      startOfDay.setHours(0, 0, 0, 0);

      const endOfDay = new Date(billDate);
      endOfDay.setHours(23, 59, 59, 999);

      query['billDate'] = {
        $gte: startOfDay,
        $lte: endOfDay
      };
    }

    if (paymentId) {
      query['paymentId'] = paymentId;
    }

    if (paymentStatus) {
      query['paymentStatus'] = paymentStatus;
    }

    // Handle search - need to be careful if $or is already set for OVERDUE status
    if (search) {
      const searchCondition = {
        $or: [
          { 'hostName': { $regex: search, $options: 'i' } },
          { 'hostEmail': { $regex: search, $options: 'i' } },
          { 'hostPhone': { $regex: search, $options: 'i' } },
          { 'hostAddress': { $regex: search, $options: 'i' } },
        ]
      };

      // If $or already exists (from OVERDUE status), combine with $and
      if (query['$or']) {
        const existingOr = query['$or'];
        delete query['$or'];
        query['$and'] = [
          { $or: existingOr },
          searchCondition
        ];
      } else {
        Object.assign(query, searchCondition);
      }
    }



    const [countResult, items] = await Promise.all([
      this.hostDue.countDocuments(query),
      this.hostDue.aggregate([
        { $match: query },
        { $sort: { createdAt: -1 } },
        { $skip: (page - 1) * pageSize },
        { $limit: +pageSize },
        {
          $lookup: {
            from: 'hostplansettings',
            localField: 'hostPlanSetting',
            foreignField: '_id',
            as: 'hostPlanSettingData'
          }
        },
        {
          $unwind: {
            path: '$hostPlanSettingData',
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $addFields: {
            isPaid: { $ifNull: ['$hostPlanSettingData.IsPaidHost', true] }
          }
        },
        // Look up the earliest paid paymentDate for this host across all dues
        {
          $lookup: {
            from: 'hostdues',
            let: { hostId: '$host' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$host', '$$hostId'] },
                      { $eq: ['$dueStatus', 'PAID'] },
                      { $ne: ['$paymentDate', null] },
                    ]
                  }
                }
              },
              { $sort: { paymentDate: 1 } },
              { $limit: 1 },
              { $project: { _id: 0, paymentDate: 1 } }
            ],
            as: 'firstPaidDue'
          }
        },
        {
          $addFields: {
            firstPaymentDate: {
              $ifNull: [{ $arrayElemAt: ['$firstPaidDue.paymentDate', 0] }, null]
            }
          }
        }
      ])
    ]);

    const totalCount = countResult;

    const data = items.map((item) => {
      // Dynamically compute the actual status for the frontend
      // Logic: If PENDING/CREATED and due date passed -> OVERDUE
      let computedStatus = item.dueStatus;
      if (
        (item.dueStatus === DueStatus.PENDING || item.dueStatus === DueStatus.CREATED) &&
        new Date(item.dueDate) < new Date()
      ) {
        computedStatus = DueStatus.OVERDUE;
      }

      return {
        id: item._id,
        host: item.host,
        hostName: item.hostName,
        hostEmail: item.hostEmail,
        hostPhone: item.hostPhone,
        hostAddress: item.hostAddress,
        invoiceId: item.invoiceId,
        receiptId: item.receiptId,
        hostPlanSetting: item.hostPlanSetting,
        propertiesUnderSubscription: item.propertiesUnderSubscription,
        dueType: item.dueType,
        dueStatus: computedStatus,
        dueFromDate: item.dueFromDate,
        dueToDate: item.dueToDate,
        dueDate: item.dueDate,
        billDate: item.billDate,
        amount: item.amount,
        tax: item.tax,
        totalAmount: item.totalAmount,
        paymentId: item.paymentId,
        paymentDate: item.paymentDate,
        paymentData: item.paymentData,
        paymentStatus: item.paymentStatus,
        paymentTimeline: item.paymentTimeline,
        propertyListCount: item.propertyListCount,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        sortPriority: 0, // No longer used for sorting, but kept ensuring API compatibility if needed
        paymentLink: item.paymentLink,
        isPaidHost: item.isPaid,
        firstPaymentDate: item.firstPaymentDate ?? null,
      };
    });

    return {
      totalCount,
      page,
      pageSize,
      data,
    };
  }

  async getHostSpecificDueList(
    page: number,
    pageSize: number,
    startDate: Date,
    endDate: Date,
    host: Types.ObjectId,
    dueStatus: string,
    dueFromDate: Date,
    dueToDate: Date,
    billDate: Date,
    paymentId: string,
    paymentStatus: string,
  ) {
    const query = { status: true, deleted: false };

    if (host) {
      query['host'] = new Types.ObjectId(host);
    }

    if (startDate && endDate) {
      query['dueDate'] = { $gte: startDate, $lte: endDate };
    }

    if (dueStatus) {
      query['dueStatus'] = dueStatus;
    }

    if (dueFromDate && dueToDate) {
      query['dueFromDate'] = { $gte: dueFromDate, $lte: dueToDate };
    }

    if (billDate) {
      // Normalize to date-only comparison (ignore time)
      const startOfDay = new Date(billDate);
      startOfDay.setHours(0, 0, 0, 0);

      const endOfDay = new Date(billDate);
      endOfDay.setHours(23, 59, 59, 999);

      query['billDate'] = {
        $gte: startOfDay,
        $lte: endOfDay
      };
    }

    if (paymentId) {
      query['paymentId'] = paymentId;
    }

    if (paymentStatus) {
      query['paymentStatus'] = paymentStatus;
    }

    const requestedData = await this.hostDue.aggregate([
      {
        $match: query,
      },
      {
        $sort: { createdAt: 1 }
      },
      {
        $group: {
          _id: "$host",
          firstRecord: { $first: "$$ROOT" },
          otherRecords: { $push: "$$ROOT" }
        }
      },
      {
        $project: {
          _id: 0,
          records: {
            $concatArrays: [
              [{
                $mergeObjects: [
                  "$firstRecord",
                  {
                    dueDate: "$firstRecord.billDate",
                    amount: {
                      $divide: [
                        { $toDouble: "$firstRecord.amount" },
                        100
                      ]
                    },
                    // totalAmount: { 
                    //   $divide: [
                    //     { $toDouble: "$firstRecord.totalAmount" },
                    //     100
                    //   ]
                    // }
                  }
                ]
              }],
              {
                $filter: {
                  input: "$otherRecords",
                  as: "record",
                  cond: { $ne: ["$$record._id", "$firstRecord._id"] }
                }
              }
            ]
          }
        }
      },
      {
        $unwind: "$records"
      },
      {
        $replaceRoot: { newRoot: "$records" }
      },
      {
        $lookup: {
          from: 'hostplansettings',
          localField: 'hostPlanSetting',
          foreignField: '_id',
          as: 'hostPlanSetting'
        }
      },
      {
        $unwind: {
          path: '$hostPlanSetting',
          preserveNullAndEmptyArrays: true
        }
      },
      // {
      //   $addFields: {
      //     amount: { 
      //       $divide: [
      //         { $toDouble: "$amount" },
      //         100
      //       ]
      //     },
      //     totalAmount: { 
      //       $divide: [
      //         { $toDouble: "$totalAmount" },
      //         100
      //       ]
      //     }
      //   }
      // },
      {
        $project: {
          _id: 0,
          id: '$_id',
          host: 1,
          hostName: 1,
          hostEmail: 1,
          hostPhone: 1,
          hostAddress: 1,
          invoiceId: 1,
          receiptId: 1,
          hostPlanSetting: '$hostPlanSetting._id',
          isTrialPeriod: '$hostPlanSetting.isTrialPeriod',
          trialStartDate: '$hostPlanSetting.trialStartDate',
          trialEndDate: '$hostPlanSetting.trialEndDate',
          razorpaySubscriptionStatus: '$hostPlanSetting.razorpaySubscriptionStatus',
          razorpaySubscriptionURL: '$hostPlanSetting.razorpaySubscriptionURL',
          razorpaySubscriptionData: '$hostPlanSetting.razorpaySubscriptionData',
          razorpaySubscriptionTimelines: '$hostPlanSetting.razorpaySubscriptionTimelines',
          razorpaySubscriptionId: '$hostPlanSetting.razorpaySubscriptionId',
          IsPaidHost: { $ifNull: ['$hostPlanSetting.IsPaidHost', true] },
          propertiesUnderSubscription: 1,
          notes: { $ifNull: ['$hostPlanSetting.notes', []] },
          dueType: 1,
          dueStatus: 1,
          dueFromDate: 1,
          dueToDate: 1,
          dueDate: 1,
          billDate: 1,
          amount: 1,
          tax: 1,
          totalAmount: 1,
          paymentId: 1,
          paymentDate: 1,
          paymentData: 1,
          paymentStatus: 1,
          paymentTimeline: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
      {
        $facet: {
          metadata: [{ $count: 'totalCount' }],
          data: [{ $skip: (page - 1) * pageSize }, { $limit: +pageSize }],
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

  async createHostDue(
    host: Types.ObjectId | null,
    hostName: string,
    hostEmail: string,
    hostPhone: string,
    dueStatus: string,
    hostAddress: string,
    invoiceId: string,
    hostPlanSetting: Types.ObjectId,
    dueType: string,
    dueToDate: Date,
    dueDate: Date,
    dueFromDate: Date,
    billDate: Date,
    amount: number,
    tax: number,
    totalAmount: number,
    receiptId: string,
    channelManagerAmount: number,
    channelManagerTax: number,
    propertyListCount: number,
    propertiesUnderChannelManagerSubscription?: any,
    paymentLink?: string,
    razorpayPaymentLinkId?: string,
  ) {
    return await this.hostDue.create({
      host,
      hostName,
      hostEmail,
      hostPhone,
      hostAddress,
      invoiceId,
      hostPlanSetting,
      dueType,
      dueStatus: dueStatus,
      dueToDate,
      dueFromDate,
      dueDate,
      billDate,
      amount,
      tax,
      totalAmount,
      paymentStatus: 'created',
      receiptId,
      channelManagerAmount,
      channelManagerTax,
      propertyListCount: propertyListCount || 0,
      propertiesUnderChannelManagerSubscription,
      paymentLink,
      razorpayPaymentLinkId,
    });
  }

  async updateHostDue(
    _id: Types.ObjectId,
    dueStatus: string,
    paymentId: string,
    paymentDate: Date,
    paymentData: object,
    paymentStatus: string,
    paymentLink?: string,
    razorpayPaymentLinkId?: string,
  ) {
    return await this.hostDue.updateOne(
      { _id },
      {
        $set: {
          dueStatus,
          paymentId,
          paymentDate,
          paymentData,
          paymentStatus,
          paymentTimeline: [paymentData],
          paymentLink,
          razorpayPaymentLinkId,
        },
      },
    );
  }

  async markOverdueDues() {
    return await this.hostDue.updateMany(
      {
        dueStatus: { $in: [DueStatus.PENDING, DueStatus.CREATED] },
        dueDate: { $lt: new Date() },
        status: true,
        deleted: false,
      },
      {
        $set: { dueStatus: DueStatus.OVERDUE },
      },
    );
  }

  async getLatestHostDue(hostPlanSetting: Types.ObjectId) {
    return await this.hostDue.aggregate([
      {
        $match: {
          hostPlanSetting,
          status: true,
          deleted: false,
        },
      },
      {
        $addFields: {
          yearMonth: {
            $dateToString: {
              format: '%Y-%m',
              date: '$createdAt',
            },
          },
        },
      },
      {
        $sort: { createdAt: -1 },
      },
      {
        $group: {
          _id: '$yearMonth',
          latestDue: { $first: '$$ROOT' },
        },
      },
      {
        $replaceRoot: { newRoot: '$latestDue' },
      },
      {
        $sort: { createdAt: -1 },
      },
    ]);
  }


  async getLatestHostDueByRazorpaySubscriptionId(razorpaySubscriptionId: string) {
    return await this.hostDue
      .findOne({ razorpaySubscriptionId: razorpaySubscriptionId, status: true, deleted: false })
      .sort({ createdAt: -1 });
  }

  async getHostDueById(dueId: Types.ObjectId) {
    return await this.hostDue.findOne({ _id: dueId, status: true, deleted: false });
  }

  async updateHostId(razorpaySubscriptionId: string, host: Types.ObjectId) {
    return await this.hostDue.findOneAndUpdate({ hostPlanSetting: new Types.ObjectId(razorpaySubscriptionId), status: true, deleted: false }, { $set: { host: host } }, { new: true });
  }

  async updateTrialDueDates(
    dueId: Types.ObjectId,
    billDate: Date,
    dueFromDate: Date,
    dueToDate: Date,
  ) {
    return await this.hostDue.findOneAndUpdate(
      { _id: dueId, dueStatus: DueStatus.FREE_TRIAL, status: true, deleted: false },
      { $set: { billDate, dueFromDate, dueToDate, updatedAt: new Date() } },
      { new: true },
    );
  }

  async markDueAsPaid(dueId: Types.ObjectId) {
    const receiptId = await this.hostInvoiceAndReceiptCounter.generateReceiptNumber();
    return await this.hostDue.updateOne(
      { _id: dueId },
      {
        $set: {
          paymentStatus: 'PAID',
          updatedAt: new Date(),
          dueStatus: DueStatus.PAID,
          receiptId: receiptId
        }
      }
    );
  }


  async getHostDuesByBillDate(billDate: Date, page: number = 1, pageSize: number = 10) {

    // Create start and end of the day for the given bill date
    const startOfDay = new Date(billDate);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(billDate);
    endOfDay.setHours(23, 59, 59, 999);

    const query = {
      status: true,
      deleted: false,
      billDate: {
        $gte: startOfDay,
        $lte: endOfDay
      }
    };


    const requestedData = await this.hostDue.aggregate([
      {
        $match: query
      },
      {
        $project: {
          _id: 0,
          id: '$_id',
          host: 1,
          hostName: 1,
          hostEmail: 1,
          hostPhone: 1,
          hostAddress: 1,
          invoiceId: 1,
          receiptId: 1,
          hostPlanSetting: 1,
          propertiesUnderSubscription: 1,
          dueType: 1,
          dueStatus: 1,
          dueFromDate: 1,
          dueToDate: 1,
          dueDate: 1,
          billDate: 1,
          amount: 1,
          tax: 1,
          totalAmount: 1,
          paymentId: 1,
          paymentDate: 1,
          paymentData: 1,
          paymentStatus: 1,
          paymentTimeline: 1,
          createdAt: 1,
          updatedAt: 1
        }
      },
      {
        $facet: {
          metadata: [{ $count: 'totalCount' }],
          data: [
            { $skip: (page - 1) * pageSize },
            { $limit: pageSize }
          ]
        }
      }
    ]);


    return {
      totalCount: requestedData[0].metadata[0]?.totalCount ?? 0,
      page,
      pageSize,
      data: requestedData[0].data
    };
  }

  async checkExistingBillForMonth(host: Types.ObjectId, month: Date) {
    const startOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
    const endOfMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59, 999);


    return await this.hostDue.findOne({
      host,
      dueToDate: {
        $gte: startOfMonth,
        $lte: endOfMonth
      },
      status: true,
      deleted: false
    });
  }

  /**
   * Get the most recent due for a host, ordered by dueToDate descending.
   * Used to determine the end of the last billing cycle so we can calculate
   * the next billing period correctly (host-cycle-based, not calendar-month-based).
   */
  async getLatestDueByHost(host: Types.ObjectId) {
    const results = await this.hostDue
      .find({ host, status: true, deleted: false })
      .sort({ dueToDate: -1 })
      .limit(1);
    return results[0] || null;
  }

  /**
   * Check if the next billing cycle's due already exists.
   * Looks for a due where dueFromDate >= cycleStartDate (the end of the last cycle).
   * This prevents creating duplicates without mistakenly matching the last due itself.
   */
  async checkNextCycleExists(host: Types.ObjectId, cycleStartDate: Date) {
    const startOfDay = new Date(cycleStartDate);
    startOfDay.setHours(0, 0, 0, 0);
    return await this.hostDue.findOne({
      host,
      dueFromDate: { $gte: startOfDay },
      status: true,
      deleted: false,
    });
  }

  /**
   * Returns only the hosts that NEED a new billing due created.
   * For each host, finds their latest due. If dueToDate <= cutoff AND
   * no next-cycle due exists yet, that host is returned.
   * Much more efficient than scanning all hostPlanSettings.
   */
  async getHostsNeedingBilling(cutoff: Date): Promise<{ host: Types.ObjectId; latestDueToDate: Date }[]> {
    const results = await this.hostDue.aggregate([
      { $match: { status: true, deleted: false } },
      // Sort descending so $first gives the latest due
      { $sort: { dueToDate: -1 } },
      // Group by host: keep the latest due record
      {
        $group: {
          _id: '$host',
          latestDueId: { $first: '$_id' },
          latestDueToDate: { $first: '$dueToDate' },
          latestDueFromDate: { $first: '$dueFromDate' },
        },
      },
      // Only hosts where latest cycle ends within the cutoff (≤ today+7 or already past)
      { $match: { latestDueToDate: { $lte: cutoff } } },
      // Check if a next-cycle due already exists (dueFromDate >= latestDueToDate)
      {
        $lookup: {
          from: 'hostdues',
          let: { hostId: '$_id', cycleStart: '$latestDueToDate' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$host', '$$hostId'] },
                    { $gte: ['$dueFromDate', '$$cycleStart'] },
                    { $eq: ['$status', true] },
                    { $ne: ['$deleted', true] },
                  ],
                },
              },
            },
            { $limit: 1 },
          ],
          as: 'nextDue',
        },
      },
      // Only include hosts with NO next-cycle due
      { $match: { nextDue: { $size: 0 } } },
      {
        $project: {
          _id: 0,
          host: '$_id',
          latestDueToDate: 1,
        },
      },
    ]);
    return results;
  }


  // Bulk check — replaces N individual getLatestDueByHost calls
async getHostIdsWithAnyDue(hostIds: any[]): Promise<Types.ObjectId[]> {
  const results = await this.hostDue.distinct('host', {
    host: { $in: hostIds },
    status: true,
    deleted: false,
  });
  return results;
}

  async addPropertyToPlan(_id: Types.ObjectId, propertyId: Types.ObjectId) {
    if (
      await this.hostDue.exists({
        _id,
        'propertiesUnderSubscription.propertyId': propertyId,
        validTo: null,
        status: true,
        deleted: false,
      })
    )
      throw new Error('Property already exists');
    return await this.hostDue.updateOne(
      { hostPlanSetting: _id },
      { $push: { propertiesUnderSubscription: { propertyId, validFrom: new Date() } } },
    );
  }

  async addChannelManagerPropertyToPlan(_id: Types.ObjectId, propertyId: Types.ObjectId) {
    if (
      await this.hostDue.exists({
        _id,
        'propertiesUnderChannelManager.propertyId': propertyId,
        validTo: null,
        status: true,
        deleted: false,
      })
    )
      throw new Error('Property already exists');
    return await this.hostDue.updateOne(
      { hostPlanSetting: _id },
      { $push: { propertiesUnderChannelManager: { propertyId, validFrom: new Date() } } },
    );
  }

  async removeChannelManagerPropertyFromPlan(_id: Types.ObjectId, propertyId: Types.ObjectId) {
    return await this.hostDue.updateOne(
      { hostPlanSetting: _id },
      { $pull: { propertiesUnderChannelManager: { propertyId } } },
    );
  }

  async removePropertyFromPlan(_id: Types.ObjectId, propertyId: Types.ObjectId) {
    return await this.hostDue.updateOne(
      { hostPlanSetting: _id },
      { $pull: { propertiesUnderSubscription: { propertyId } } },
    );
  }

  async getHostDueByDateRange(hostPlanSettingId: Types.ObjectId, startDate: Date, endDate?: Date) {
    const query: any = {
      hostPlanSetting: hostPlanSettingId,
      status: true,
      deleted: false
    };

    if (endDate) {
      query.billDate = {
        $gte: startDate,
        $lte: endDate
      };
    } else {
      query.billDate = {
        $gte: startDate
      };
    }

    return await this.hostDue.findOne(query).sort({ billDate: -1 });
  }

  async checkActiveDueCoverage(host: Types.ObjectId, date: Date) {
    return await this.hostDue.findOne({
      host,
      status: true,
      deleted: false,
      dueStatus: DueStatus.PAID,
      dueFromDate: { $lte: date },
      dueToDate: { $gte: date },
    });
  }

  async getDashboardSummary(
    startDate?: Date,
    endDate?: Date,
    host?: Types.ObjectId,
    dueType?: string,
    dueStatus?: string,
    dueFromDate?: Date,
    dueToDate?: Date,
    dueDate?: Date,
    billDate?: Date,
    paymentId?: string,
    paymentStatus?: string,
    search?: string,
    hostIds?: Types.ObjectId[],
  ) {
    // Build the base query with filters
    const baseQuery: any = { status: true, deleted: false };

    if (host) {
      baseQuery['host'] = host;
    }

    if (hostIds !== undefined) {
      baseQuery['host'] = { $in: hostIds };
    }

    if (dueType) {
      baseQuery['dueType'] = dueType;
    }

    if (startDate && endDate) {
      baseQuery['createdAt'] = { $gte: startDate, $lte: endDate };
    }

    if (dueStatus) {
      baseQuery['dueStatus'] = dueStatus;
    }

    if (dueFromDate && dueToDate) {
      baseQuery['dueFromDate'] = { $gte: dueFromDate, $lte: dueToDate };
    }

    if (billDate) {
      // Normalize to date-only comparison (ignore time)
      const startOfDay = new Date(billDate);
      startOfDay.setHours(0, 0, 0, 0);

      const endOfDay = new Date(billDate);
      endOfDay.setHours(23, 59, 59, 999);

      baseQuery['billDate'] = {
        $gte: startOfDay,
        $lte: endOfDay
      };
    }

    if (paymentId) {
      baseQuery['paymentId'] = paymentId;
    }

    if (paymentStatus) {
      baseQuery['paymentStatus'] = paymentStatus;
    }

    if (search) {
      baseQuery['$or'] = [
        { 'hostName': { $regex: search, $options: 'i' } },
        { 'hostEmail': { $regex: search, $options: 'i' } },
        { 'hostPhone': { $regex: search, $options: 'i' } },
        { 'hostAddress': { $regex: search, $options: 'i' } },
      ];
    }

    const result = await this.hostDue.aggregate([
      {
        $match: baseQuery
      },
      {
        $addFields: {
          // Dynamically compute the actual status
          computedDueStatus: {
            $cond: {
              if: {
                $and: [
                  { $in: ['$dueStatus', [DueStatus.PENDING, DueStatus.CREATED]] },
                  { $lt: ['$dueDate', new Date()] }
                ]
              },
              then: DueStatus.OVERDUE,
              else: '$dueStatus'
            }
          },
          // Calculate sort priority for recent dues
          sortPriority: {
            $cond: {
              if: {
                $and: [
                  { $eq: ['$dueStatus', DueStatus.PAID] },
                  { $gt: [{ $toDouble: { $ifNull: ['$totalAmount', 0] } }, 0] },
                  { $ne: ['$dueType', 'FREE_TRIAL'] }
                ]
              },
              then: 1,
              else: {
                $cond: {
                  if: {
                    $and: [
                      { $in: ['$dueStatus', [DueStatus.PENDING, DueStatus.CREATED]] },
                      { $lt: ['$dueDate', new Date()] }
                    ]
                  },
                  then: 2,
                  else: {
                    $cond: {
                      if: { $eq: ['$dueStatus', DueStatus.FREE_TRIAL] },
                      then: 3,
                      else: 4
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        $facet: {
          totalPaid: [
            {
              $match: {
                dueStatus: DueStatus.PAID
              }
            },
            {
              $group: {
                _id: null,
                totalAmount: {
                  $sum: { $toDouble: '$totalAmount' }
                },
                invoiceCount: { $sum: 1 },
                uniqueHosts: { $addToSet: '$host' }
              }
            }
          ],
          overdue: [
            {
              $match: {
                dueStatus: { $in: [DueStatus.PENDING, DueStatus.CREATED] },
                dueDate: { $lt: new Date() }
              }
            },
            {
              $group: {
                _id: null,
                totalAmount: {
                  $sum: { $toDouble: '$totalAmount' }
                },
                count: { $sum: 1 }
              }
            }
          ],
          pending: [
            {
              $match: {
                dueStatus: { $in: [DueStatus.PENDING, DueStatus.CREATED] },
                dueDate: { $gte: new Date() }
              }
            },
            {
              $group: {
                _id: null,
                totalAmount: {
                  $sum: { $toDouble: '$totalAmount' }
                },
                count: { $sum: 1 }
              }
            }
          ],
          freeTrial: [
            {
              $match: {
                dueStatus: DueStatus.FREE_TRIAL
              }
            },
            {
              $group: {
                _id: null,
                totalAmount: {
                  $sum: { $toDouble: '$totalAmount' }
                },
                count: { $sum: 1 }
              }
            }
          ],
          trialEndingSoon: [
            {
              $match: {
                dueStatus: DueStatus.FREE_TRIAL,
                dueDate: {
                  $gte: new Date(),
                  $lte: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
                }
              }
            },
            {
              $group: {
                _id: null,
                count: { $sum: 1 }
              }
            }
          ],
          recentDues: [
            {
              $sort: {
                sortPriority: 1,
                createdAt: -1
              }
            },
            {
              $limit: 10
            },
            {
              $project: {
                _id: 0,
                id: '$_id',
                host: 1,
                hostName: 1,
                invoiceId: 1,
                dueStatus: '$computedDueStatus', // Use computed status
                dueDate: 1,
                totalAmount: 1,
                dueType: 1,
                sortPriority: 1,
                createdAt: 1
              }
            }
          ]
        }
      }
    ]);

    const summary = result[0];

    return {
      totalPaid: {
        amount: summary.totalPaid[0]?.totalAmount || 0,
        invoiceCount: summary.totalPaid[0]?.invoiceCount || 0,
        uniqueHostsCount: summary.totalPaid[0]?.uniqueHosts?.length || 0,
      },
      overdue: {
        amount: summary.overdue[0]?.totalAmount || 0,
        count: summary.overdue[0]?.count || 0
      },
      pending: {
        amount: summary.pending[0]?.totalAmount || 0,
        count: summary.pending[0]?.count || 0
      },
      freeTrial: {
        amount: summary.freeTrial[0]?.totalAmount || 0,
        count: summary.freeTrial[0]?.count || 0
      },
      trialEndingSoon: {
        count: summary.trialEndingSoon[0]?.count || 0
      },
      recentDues: summary.recentDues || []
    };
  }

  async getHostPaymentHistory(
    hostId: Types.ObjectId,
    startDate?: Date,
    endDate?: Date
  ) {
    const query: any = {
      host: hostId,
      status: true,
      deleted: false
    };

    // Add date filter if provided
    if (startDate && endDate) {
      query.billDate = {
        $gte: startDate,
        $lte: endDate
      };
    }

    const dues = await this.hostDue.aggregate([
      {
        $match: query
      },
      {
        $project: {
          _id: 1,
          hostName: 1,
          hostEmail: 1,
          hostPhone: 1,
          dueType: 1,
          dueStatus: 1,
          dueDate: 1,
          billDate: 1,
          amount: 1,
          tax: 1,
          totalAmount: 1,
          paymentId: 1,
          paymentDate: 1,
          paymentStatus: 1,
          paymentLog: 1,
          propertyListCount: 1,
          invoiceId: 1,
          receiptId: 1,
          createdAt: 1,
          // Add month-year for grouping
          monthYear: {
            $dateToString: {
              format: '%Y-%m',
              date: '$billDate'
            }
          },
          monthName: {
            $dateToString: {
              format: '%B %Y',
              date: '$billDate'
            }
          }
        }
      },
      {
        $sort: { billDate: -1 }
      }
    ]);

    return dues;
  }

  async addPaymentLog(
    dueId: Types.ObjectId,
    logEntry: {
      timestamp: Date;
      status: string;
      paymentId?: string;
      paymentMethod?: string;
      amount?: number;
      transactionId?: string;
      gatewayResponse?: object;
      errorMessage?: string;
      notes?: string;
    }
  ) {
    return await this.hostDue.updateOne(
      { _id: dueId },
      {
        $push: {
          paymentLog: logEntry
        }
      }
    );
  }

  async addNotificationLog(
    dueId: Types.ObjectId,
    logEntry: {
      timestamp: Date;
      type: string; // 'email' | 'whatsapp' | 'sms'
      channel: string; // 'reminder' | 'payment_success' | 'payment_failed' | 'trial_ending'
      recipient: string;
      status: string; // 'sent' | 'failed' | 'delivered' | 'read'
      messageId?: string;
      templateName?: string;
      content?: object;
      errorMessage?: string;
    }
  ) {
    return await this.hostDue.updateOne(
      { _id: dueId },
      {
        $push: {
          notificationLog: logEntry
        }
      },
      { upsert: true, new: true }
    );
  }

  async updatePropertyListCountForHost(
    hostId: Types.ObjectId,
    activePropertyCount: number
  ) {
    // Calculate current month's date range
    const now = new Date();
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    // Try to update current month's due record first
    const currentMonthUpdate = await this.hostDue.updateOne(
      {
        host: hostId,
        billDate: {
          $gte: startOfCurrentMonth,
          $lte: endOfCurrentMonth
        },
        status: true,
        deleted: false
      },
      {
        $set: {
          propertyListCount: activePropertyCount,
          updatedAt: new Date()
        }
      }
    );

    // If current month's due record was updated, return
    if (currentMonthUpdate.modifiedCount > 0) {
      return currentMonthUpdate;
    }

    // Fallback: Find and update the most recent due record
    const mostRecentDue = await this.hostDue
      .findOne({
        host: hostId,
        status: true,
        deleted: false
      })
      .sort({ billDate: -1 });

    if (mostRecentDue) {
      return await this.hostDue.updateOne(
        { _id: mostRecentDue._id },
        {
          $set: {
            propertyListCount: activePropertyCount,
            updatedAt: new Date()
          }
        }
      );
    }

    // No due records found
    return { modifiedCount: 0 };
  }

  /**
   * Get dues that are exactly N days overdue for notification purposes
   * Checks notification logs to avoid sending duplicate notifications
   * @param daysOverdue - Number of days past the due date (e.g., 7 for Day +7)
   * @returns Array of overdue dues that need notifications
   */
  async getOverdueDuesForNotification(daysOverdue: number) {
    const today = new Date();

    // Calculate the target date (dueDate should be exactly N days ago)
    const targetDate = new Date(today);
    targetDate.setDate(targetDate.getDate() - daysOverdue);

    // Set time range for the target date (±12 hours tolerance)
    const startOfWindow = new Date(targetDate);
    startOfWindow.setHours(0, 0, 0, 0);

    const endOfWindow = new Date(targetDate);
    endOfWindow.setHours(23, 59, 59, 999);

    return await this.hostDue.aggregate([
      {
        $match: {
          dueStatus: DueStatus.OVERDUE,
          dueDate: {
            $gte: startOfWindow,
            $lte: endOfWindow
          },
          status: true,
          deleted: false
        }
      },
      {
        $lookup: {
          from: 'hostplansettings',
          localField: 'hostPlanSetting',
          foreignField: '_id',
          as: 'hostPlanSettingData'
        }
      },
      {
        $unwind: {
          path: '$hostPlanSettingData',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $addFields: {
          // Check if notification for this day has already been sent
          hasNotification: {
            $anyElementTrue: {
              $map: {
                input: { $ifNull: ['$notificationLogs', []] },
                as: 'log',
                in: {
                  $and: [
                    { $eq: ['$$log.channel', `overdue_${daysOverdue}d`] },
                    { $eq: ['$$log.status', 'sent'] }
                  ]
                }
              }
            }
          }
        }
      },
      {
        $match: {
          hasNotification: false
        }
      },
      {
        $project: {
          _id: 1,
          host: 1,
          hostName: 1,
          hostEmail: 1,
          hostPhone: 1,
          hostPlanSetting: 1,
          dueStatus: 1,
          dueDate: 1,
          billDate: 1,
          totalAmount: 1,
          paymentLink: 1,
          razorpayPaymentLinkId: 1,
          hostPlanSettingData: 1
        }
      }
    ]);
  }

  /**
   * Get dues that are 14+ days overdue (21+ days after original due date)
   * These dues need status update to READY_TO_DISCONNECT
   * @returns Array of dues ready for disconnection warning
   */
  async getReadyToDisconnectDues() {
    const today = new Date();

    // Calculate the cutoff date (dueDate should be at least 21 days ago)
    const cutoffDate = new Date(today);
    cutoffDate.setDate(cutoffDate.getDate() - 21);

    return await this.hostDue.find({
      dueStatus: DueStatus.OVERDUE,
      dueDate: { $lte: cutoffDate },
      status: true,
      deleted: false
    })
      .populate('hostPlanSetting')
      .lean();
  }

  /**
   * Update a due's status to READY_TO_DISCONNECT
   * @param dueId - ID of the due to update
   * @returns Update result
   */
  async updateDueStatusToReadyToDisconnect(dueId: Types.ObjectId) {
    return await this.hostDue.updateOne(
      { _id: dueId },
      {
        $set: {
          dueStatus: DueStatus.READY_TO_DISCONNECT,
          updatedAt: new Date()
        }
      }
    );
  }

  /**
   * Check if a due already exists for a given month
   * Used to prevent duplicate due creation in recurring billing
   * @param hostPlanSettingId - ID of the host plan setting
   * @param targetMonth - The month to check for (any date within the month)
   * @returns The existing due if found, null otherwise
   */
  async hasExistingDueForMonth(hostPlanSettingId: Types.ObjectId, targetMonth: Date) {
    const startOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1);
    const endOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0, 23, 59, 59, 999);

    return await this.hostDue.findOne({
      hostPlanSetting: hostPlanSettingId,
      dueDate: {
        $gte: startOfMonth,
        $lte: endOfMonth
      },
      status: true,
      deleted: false
    });
  }

  async getDistinctHostIds(): Promise<Types.ObjectId[]> {
    return await this.hostDue.distinct('host', { status: true, deleted: false });
  }

}
