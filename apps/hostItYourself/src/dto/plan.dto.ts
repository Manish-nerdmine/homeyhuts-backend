import { Types } from 'mongoose';

export class PlanRequestDto {
  subscriptionPlan?: Types.ObjectId;
  subscriptionPlanTenure?: Types.ObjectId;
  channelManagerPlan?: Types.ObjectId;
  channelManagerPlanTenure?: Types.ObjectId;
  startDate: string;
  billDate: string;
  dueDate: string;
}

export class PayPerPlanRequestDto {
  payPerBookingPlanId?: Types.ObjectId;
  startDate: string;
}