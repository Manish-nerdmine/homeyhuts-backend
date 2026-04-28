import { Model , Types } from   'mongoose'
import { PropertyBookingLeadDocument, AbstractRepository, AUTH_SERVICE } from '@app/common'
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger, Inject } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';


@Injectable()
export class PropertyBookingLeadRepository  extends  AbstractRepository<PropertyBookingLeadDocument> {
 
    protected readonly logger = new Logger(PropertyBookingLeadDocument.name);

    constructor(
      @InjectModel(PropertyBookingLeadDocument.name)
      propertyBookingLeadDocument: Model<PropertyBookingLeadDocument>,
      @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
    ) {
      super(propertyBookingLeadDocument)

  }

 
  async createBookingLead(propertyId: Types.ObjectId, userId: Types.ObjectId, checkInDate: Date, checkOutDate: Date){
    return this.create({
        propertyId,
        userId,
        checkInDate,
        checkOutDate,
    });
  }

  async getPropertyBookingLead(propertyId: Types.ObjectId, userId: Types.ObjectId){
    return this.model.findOne({ propertyId, userId });
  }

  async getBookingLeadByUserPropertyAndDate(propertyId: Types.ObjectId, userId: Types.ObjectId, date: Date){
    // Get start and end of the day for the given date
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    return this.model.findOne({
      propertyId,
      userId,
      createdAt: {
        $gte: startOfDay,
        $lte: endOfDay,
      },
    });
  }

  async getPropertyBookingLeads(propertyId: Types.ObjectId){
    return this.model.find({ propertyId });
  }

 
  async getPropertyBookingLeadsWithDetails(page: number, pageSize: number, search: string, sort: string, sortBy: string, propertyIds?: string[]) {
   
    let searchQuery = {};
    let matchQuery = {};
    if(propertyIds && propertyIds.length > 0){
      const propertyIdsArray = propertyIds.map((id) => new Types.ObjectId(id));
      matchQuery = {
        propertyId: { $in: propertyIdsArray }
      };
    }
    if(search){
         searchQuery = {
            $or: [
                { 'property.title': { $regex: search, $options: 'i' } },
                { 'property.propertySerialId': Number(search) },
                { 'userDetail.firstName': { $regex: search, $options: 'i' } },
                { 'userDetail.lastName': { $regex: search, $options: 'i' } },
                { 'userDetail.email': { $regex: search, $options: 'i' } },
                { 'userDetail.phone': { $regex: search, $options: 'i' } },
            ]
        }
    }
    
    const [propertyBooingLead, totalCountResult] = await Promise.all([
        this.model.aggregate([
            {
                $lookup: {
                    from: 'propertydocuments',
                    localField: 'propertyId',
                    foreignField: '_id',
                    as: 'property'
                }
                
            },
            {
                $unwind: '$property'
            },
            {
                $lookup: {
                  from: 'propertyfilesdocuments',
                  localField: 'property._id',
                  foreignField: 'propertyId',
                  as: 'propertyFiles',
                  pipeline: [
                    {
                      $match: {
                        $expr: {
                          $and: [{ $eq: ['$type', 'property_cover'] }, { $eq: ['$status', true] }],
                        },
                      },
                    },
                  ],
                },
              },
            {
                $match: { ...matchQuery, ...searchQuery }
            },
            {
                $sort: { createdAt: -1 }
            },
            {
                $skip: (page - 1) * Number(pageSize)
            },
            {
                $limit: +pageSize
            },
            {
                $project: {
                    title: '$property.title',
                    propertySerialId: '$property.propertySerialId',
                    userId: 1,
                    perClick: 1,
                    checkInDate: 1,
                    checkOutDate: 1,
                    bookingStatus: 1,
                    propertyImage: {
                        $cond: {
                          if: { $eq: [{ $size: '$propertyFiles' }, 0] },
                          then: null,
                          else: { $arrayElemAt: ['$propertyFiles.fileUrl', 0] },
                        },
                      },
                }
            }
        ]),
        this.model.aggregate([
            {
                $lookup: {
                    from: 'propertydocuments',
                    localField: 'propertyId',
                    foreignField: '_id',
                    as: 'property'
                }
            },
            {
                $unwind: '$property'
            },
            {
                $match: { ...matchQuery, ...searchQuery }
            },
            {
                $count: 'total'
            }
        ])
    ])

    
    const userIds = propertyBooingLead.map(item => item.userId);

    const context =  this.authClient.send('getUserList', userIds);
    const users = await lastValueFrom(context);

    const userDetailMap = new Map<string, any>(users.map((user: any) => [user._id.toString(), user]));
    const totalCount = totalCountResult[0]?.total || 0;
    
    return {
        data: propertyBooingLead.map(property => ({
            ...property,
            userDetail: {
                firstName: userDetailMap.get(String(property.userId))?.firstName,
                lastName: userDetailMap.get(String(property.userId))?.lastName,
                email: userDetailMap.get(String(property.userId))?.email,
                phone: userDetailMap.get(String(property.userId))?.phone,
                countryCode: userDetailMap.get(String(property.userId))?.countryCode,
            }
        })),
        totalCount: totalCount,
        totalPage: Math.ceil(totalCount / pageSize),
        pageSize: +pageSize,
    }
              
  }

  async updateBookingStatus(_id: Types.ObjectId, bookingStatus: boolean){
    return this.model.findByIdAndUpdate(_id, { bookingStatus }, { new: true });
  }

  async getPropertyBookingLeadsCount(search: string, propertyIds?: string[]) {
    let searchQuery = {};
    let matchQuery = {};
    
    if(propertyIds && propertyIds.length > 0){
      const propertyIdsArray = propertyIds.map((id) => new Types.ObjectId(id));
      matchQuery = {
        propertyId: { $in: propertyIdsArray }
      };
    }
    
    if(search){
      searchQuery = {
        $or: [
          { 'property.title': { $regex: search, $options: 'i' } },
          { 'property.propertySerialId': Number(search) || 0 },
          { 'userDetail.firstName': { $regex: search, $options: 'i' } },
          { 'userDetail.lastName': { $regex: search, $options: 'i' } },
          { 'userDetail.email': { $regex: search, $options: 'i' } },
          { 'userDetail.phone': { $regex: search, $options: 'i' } },
        ]
      };
    }
    
    const countResult = await this.model.aggregate([
      {
        $lookup: {
          from: 'propertydocuments',
          localField: 'propertyId',
          foreignField: '_id',
          as: 'property'
        }
      },
      {
        $unwind: '$property'
      },
      {
        $match: { ...matchQuery, ...searchQuery }
      },
      {
        $count: 'total'
      }
    ]);
    
    return countResult[0]?.total || 0;
  }
}