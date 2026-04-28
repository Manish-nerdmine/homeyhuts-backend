import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { PropertyShareViewCountRepository } from './propertyShareCount.repositary';
import { PropertyBookingLeadRepository } from './propertyBookingLead.repositary';

@Injectable()
export class PropertyShareCountService {
  constructor(private readonly propertyShareViewCountRepository: PropertyShareViewCountRepository,
    private readonly propertyBookingLeadRepository: PropertyBookingLeadRepository
  ) {}

 async createShareViewCount( propertyId: Types.ObjectId, userId?: Types.ObjectId, meta_data?: any) {
    
    return await this.propertyShareViewCountRepository.createShareViewCount(propertyId, userId, meta_data);
  }

  async updateViewCount(_id: Types.ObjectId) {
    return await this.propertyShareViewCountRepository.updateViewCount(_id);
  }

  async getShareViewCount(propertyId: Types.ObjectId, meta_data: any) {
    return await this.propertyShareViewCountRepository.getShareViewCount(propertyId, meta_data);
  }

  async createBookingLead(propertyId: Types.ObjectId, userId: Types.ObjectId, checkInDate: Date, checkOutDate: Date){
    try{
    return await this.propertyBookingLeadRepository.createBookingLead(propertyId, userId, checkInDate, checkOutDate);
    }
    catch(err){
      console.log("err", err)
    }
  }

  async getBookingLeadByUserPropertyAndDate(propertyId: Types.ObjectId, userId: Types.ObjectId, date: Date){
    return await this.propertyBookingLeadRepository.getBookingLeadByUserPropertyAndDate(propertyId, userId, date);
  }

  async getBookingLead(propertyId: Types.ObjectId, userId: Types.ObjectId){
    return await this.propertyBookingLeadRepository.getPropertyBookingLead(propertyId, userId);
  }


  async getBookingLeads(page: number, limit: number, search: string, sort: string, sortBy: string, propertyIds?: string[]){
    return await this.propertyBookingLeadRepository.getPropertyBookingLeadsWithDetails(page, limit, search, sort, sortBy, propertyIds);
  }

  async updateBookingStatus(_id: Types.ObjectId, bookingStatus: boolean){
    return await this.propertyBookingLeadRepository.updateBookingStatus(_id, bookingStatus);
  }

  async getBookingLeadsCount(search: string, propertyIds?: string[]){
    return await this.propertyBookingLeadRepository.getPropertyBookingLeadsCount(search, propertyIds);
  }
}
