import { IsArray, IsBoolean, IsEnum, IsMongoId, IsNotEmpty, IsObject, IsString, IsOptional, ValidateNested, IsDate, IsNumber } from 'class-validator';
import { Types } from 'mongoose';
import { Type } from 'class-transformer';
import { TravelAgentApprovalStatus } from '@app/common';

export class ResponseDto<T, S, E> {
  @IsObject()
  data: T;

  @IsString()
  status: S;

  @IsObject()
  error: E;
}

class AgentDocDto {
  @IsString()
  @IsNotEmpty()
  docUrl: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  extension: string;
}

export class TravelAgentDto {

  @IsBoolean()
  @IsNotEmpty()
  agentOrAgency: boolean;

  @IsString()
  @IsNotEmpty()
  agentName: string;

  @IsString()
  @IsOptional()
  agencyName: string


  @IsString()
  @IsNotEmpty()
  agentLicenceNumber: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AgentDocDto)
  @IsNotEmpty()
  agentDocs: AgentDocDto[];


  @IsString()
  @IsNotEmpty()
  address1: string;

  @IsString()
  @IsOptional()
  address2?: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  state: Types.ObjectId;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  country: Types.ObjectId;

  @IsString()
  @IsEnum(TravelAgentApprovalStatus)
  @IsOptional()
  agentStatus?: string;

  @IsString()
  @IsOptional()
  @IsMongoId()
  travelAgentId: Types.ObjectId;

}

export class GetTravelAgentVerificationDto {
  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  pageSize: number;

  @IsString()
  @IsOptional()
  sortId?: string;

  @IsString()
  @IsOptional()
  sortBy?: string;

  @IsString()
  @IsOptional()
  search?: string;

  @IsString()
  @IsOptional()
  status?: string;
 
}

export class RatePlanDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  code: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsMongoId()
  @IsNotEmpty()
  ratePlanType: Types.ObjectId;

  @IsBoolean()
  @IsNotEmpty()
  percentageOrValue: boolean;

  @IsString()
  @IsNotEmpty()
  value: string;

  @IsBoolean()
  @IsNotEmpty()
  propertyOrWhole: boolean;

  @IsArray()
  @IsMongoId({ each: true })
  @IsOptional()
  properties?: Array<{ property: Types.ObjectId }>;
} 



export class UpdateRatePlan {
  @IsString()
  @IsOptional()
  name?: string;


  @IsString()
  @IsOptional()
  description?: string;

  @IsMongoId()
  @IsOptional()
  ratePlanType?: Types.ObjectId;

  @IsBoolean()
  @IsOptional()
  percentageOrValue?: boolean;

  @IsString()
  @IsOptional()
  value: string;

  @IsBoolean()
  @IsOptional()
  propertyOrWhole?: boolean;

  @IsArray()
  @IsOptional()
  properties?: Array<{ property: Types.ObjectId }>;
}


export class ApplicationDocDto {
  @IsNotEmpty()
  @IsString()
  docURL: string;
}

export class ApprovalDto {
  @IsNotEmpty()
  user: Types.ObjectId;


  @IsOptional()
  @IsObject()
  applicationData?: Record<string, any>;

  @IsNotEmpty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApplicationDocDto)
  applicationDocs: Array<ApplicationDocDto>;

  @IsOptional()
  @IsEnum(TravelAgentApprovalStatus)
  applicationStatus?: TravelAgentApprovalStatus;

  @IsOptional()
  @IsString()
  remark?: string;

  @IsOptional()
  approvedBy?: Types.ObjectId;

  @IsOptional()
  rejectedBy?: Types.ObjectId;
}


class RatePlanEmbeddedDto {
  // Define the fields and validations for RatePlanEmbedded here
  @IsNotEmpty()
  @IsString()
  ratePlanName: string;

  @IsNotEmpty()
  @IsString()
  ratePlanDetails: string;
}

export class CreateAgreementDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsString()
  @IsNotEmpty()
  docURL: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RatePlanEmbeddedDto)
  ratePlans: RatePlanEmbeddedDto[];

  @IsNotEmpty()
  @IsMongoId()
  agentId: Types.ObjectId;

  @IsNotEmpty()
  @IsString()
  @Type(() => Date)
  expiry: Date;
}


class RatePlanApplyDTO {
  @IsNotEmpty()
  @IsString()
  from: Date;

  @IsNotEmpty()
  @IsString()
  to: Date;

  @IsNotEmpty()
  @IsMongoId()
  ratePlan: Types.ObjectId;
}

export class CreateAgreementRatePlanDTO {
  @IsNotEmpty()
  @IsMongoId()
  agentId: string;

  @IsNotEmpty()
  @IsMongoId()
  defaultRatePlan: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RatePlanApplyDTO)
  ratePlanApplies: RatePlanApplyDTO[];
}

export class AddRatePlanDto {
  @IsString()
  @IsNotEmpty()
  from: Date;

  @IsString()
  @IsNotEmpty()
  to: Date;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  ratePlan: string;
}

export class UpdateRatePlanDto {

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  ratePlanId: string;

  @IsNumber()
  @IsNotEmpty()
  value: number;

}

export class GetTravalAgentUserId {
  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  userId: Types.ObjectId;
}

export class GetTravelAgentBookingDto {
  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  pageSize: number;

  @IsString()
  @IsOptional()
  sortId?: string;

  @IsString()
  @IsOptional()
  sortBy?: string;

  @IsString()
  @IsOptional()
  search?: string;
}