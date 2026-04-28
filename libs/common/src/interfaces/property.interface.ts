import { Types } from 'mongoose';

export interface IPropertyBlockDate {
  _id: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  blockType: string;
  reason: string;
  bookingId?: Types.ObjectId;
  blockId?: string;
}
export interface PropertyBlockDate {
  _id?: Types.ObjectId;
  blockType: string;
  reason: string;
  bookingId?: Types.ObjectId;
  blockId?: string;
  dates: Date[]
}

export interface PropertyPrice {
  _id: Types.ObjectId;
  price: number;
  currency?: string;
  startDate: string;
  endDate: string;
}


