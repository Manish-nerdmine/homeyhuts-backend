import { Types } from 'mongoose';

export class SubscriptionPlanRequestDto {
  name: string;
  code: string;
  description: string;
}

export class SubscriptionPlanResponseDto extends SubscriptionPlanRequestDto {
  id: Types.ObjectId;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class SubscriptionPlanResponseListDto {
  data: any[];
  totalCount: number;
  page: number;
  pageSize: number;
  dashboard?: {
    totalPaid: {
      amount: number;
      invoiceCount: number;
    };
    overdue: {
      amount: number;
      count: number;
    };
    freeTrial: {
      amount: number;
      count: number;
    };
  };
}

export class PriceRuleRequestDto {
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
}

export class PriceRuleResponseDto extends PriceRuleRequestDto {
  id: Types.ObjectId;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class PriceRuleResponseListDto {
  data: PriceRuleResponseDto[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export class PayPerBookingPriceRuleRequestDto {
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
}

export class PayPerBookingPriceRuleResponseDto extends PayPerBookingPriceRuleRequestDto {
  id: Types.ObjectId;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class PayPerBookingPriceRuleResponseListDto {
  data: PriceRuleResponseDto[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export class TenureRequestDto {
  name: string;
  code: string;
  description: string;
  quantity: number;
  tensureType: string;
}

export class TenureResponseDto extends TenureRequestDto {
  id: Types.ObjectId;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class TenureResponseListDto {
  data: TenureResponseDto[];
  totalCount: number;
  page: number;
  pageSize: number;
}
