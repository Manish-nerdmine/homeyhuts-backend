import { Injectable } from '@nestjs/common';
import {AgreementRatePlanModel } from '@app/common/models/travelAgent';
import { Types } from 'mongoose';
import { AddRatePlanDto } from 'apps/travelAgent/src/dto/common.dto';

@Injectable()
export class AgreementRatePlanRepository {
  constructor(private readonly agreementRatePlanModel: AgreementRatePlanModel) {}

  async getActiveAgreementRatePlans() {
    return await this.agreementRatePlanModel.getActive();
  }

  async getRatePlanValue(inputDate?: string) {
    try {
      // If no input date is provided, use the current date
      const currentDate = inputDate ? new Date(inputDate) : new Date();
      
      // Convert to a date string to match against MongoDB dates
      const dateStartOfDay = new Date(currentDate.setHours(0, 0, 0, 0)); // Set time to 00:00:00
      const dateEndOfDay = new Date(currentDate.setHours(23, 59, 59, 999)); // Set time to 23:59:59
  
  
      // Aggregation pipeline
      const ratePlans = await this.agreementRatePlanModel.aggregate([
        {
          $match: {} // Match all or filter for specific conditions if needed
        },
        {
          $unwind: '$ratePlanApplies' // Unwind the ratePlanApplies array
        },
        {
          $match: {
            'ratePlanApplies.from': { $lte: dateEndOfDay }, // Ensure the 'from' date is on or before the end of the day
            'ratePlanApplies.to': { $gte: dateStartOfDay }   // Ensure the 'to' date is on or after the start of the day
          }
        },
        {
          $lookup: {
            from: 'rateplans', // Name of the RatePlan collection
            localField: 'ratePlanApplies.ratePlan', // Field in AgreementRatePlan
            foreignField: '_id', // Field in RatePlanDocument
            as: 'ratePlan' // The name of the array that will store the matching RatePlanDocument
          }
        },
        {
          $unwind: '$ratePlan' // Unwind the ratePlan array to access the document
        },
        {
          $project: {
            'ratePlan.value': 1 // Only include the value of the ratePlan
          }
        }
      ]);
  
      if (ratePlans && ratePlans.length > 0) {
        // Return the value of the matched rate plan
        const ratePlanValue = ratePlans[0]?.ratePlan?.value;
        return ratePlanValue ? ratePlanValue : null; // Return the value if available
      }
  
      return null; // No matching rate plan applies to the provided date
    } catch (error) {
      console.error('Error fetching rate plan values:', error);
      throw new Error('Failed to retrieve rate plan values.');
    }
  }
  
  
  
  async addRatePlan(addRatePlanDto: AddRatePlanDto) {
    const agreement = await this.agreementRatePlanModel.findOne({
      defaultRatePlan: addRatePlanDto?.ratePlan
    });
    console.log("agreement", agreement)
  
    // Push the new rate plan to the existing array
    agreement.ratePlanApplies.push({
      from: new Date(addRatePlanDto.from),
      to: new Date(addRatePlanDto.to),
      ratePlan: new Types.ObjectId(addRatePlanDto.ratePlan),
    });
  
    // Instead of save(), use updateOne()
    await this.agreementRatePlanModel.updateOne(
      { _id: agreement._id },
      { $set: { ratePlanApplies: agreement.ratePlanApplies } }
    );
  
    return { message: 'Rate plan added successfully' };
  }

  
  async getRatePlansWithDetails(year: number) {
  
    const result = await this.agreementRatePlanModel.aggregate([
      {
        $unwind: '$ratePlanApplies',
      },
      {
        $lookup: {
          from: 'rateplans', // Ensure this matches your collection name in MongoDB
          localField: 'ratePlanApplies.ratePlan',
          foreignField: '_id',
          as: 'ratePlanDetails',
        },
      },
      {
        $unwind: '$ratePlanDetails',
      },
      {
        $addFields: {
          // Extract year directly from 'from' date field
          year: { $year: '$ratePlanApplies.from' },  
        },
      },
      {
        $match: {
          year: Number(year)  // Filter based on the provided year
        },
      },
      {
        $project: {
          _id: 0,
          from: '$ratePlanApplies.from',
          ratePlanId: '$ratePlanApplies.ratePlan',
          to: '$ratePlanApplies.to',
          ratePlanName: '$ratePlanDetails.name',  // Adjust field name as per schema
          ratePlanValue: '$ratePlanDetails.value',
          year: 1,  // Adjust field name as per schema
        },
      },
      {
        $sort: {
          from: 1,  // Sort in ascending order (earliest to latest)
        },
      },
    ]);
 
  
    return result;
  }
  
  
  
  
}
