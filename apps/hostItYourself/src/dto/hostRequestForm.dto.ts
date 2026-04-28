import {
  IsArray,
  IsString,
  IsBoolean,
  IsEmail,
  IsMongoId,
  IsMobilePhone,
  IsEnum,
  IsObject,
} from 'class-validator';

import { Types } from 'mongoose';

import { PlanTypes } from '@app/common';

export enum ManagingExperianceType {
  LESS_THEN_ONE_YEAR = 'LESS_THEN_ONE_YEAR',
  ONE_TO_TWO_YEARS = 'ONE_TO_TWO_YEARS',
  THREE_PLUS_YEARS = 'THREE_PLUS_YEARS',
}

export class RequestFormDataDto {
  @IsString()
  fullName: string;

  @IsMobilePhone()
  mobile: string;

  @IsEmail()
  email: string;

  @IsString()
  propertyType: string;

  @IsString()
  city: string;

  @IsMongoId()
  state: Types.ObjectId;

  @IsString()
  propertyDetails: string;

  @IsBoolean()
  isOwner: boolean;

  @IsEnum(ManagingExperianceType)
  managingExperiance: string;

  @IsArray()
  otherOTAUsed: Array<string>;

  @IsBoolean()
  isProfessionalPhotoIncluded: boolean;

  @IsBoolean()
  haveOwnerShipProof: boolean;

  @IsBoolean()
  isChannelmanagerIncluded: boolean;
}

export class RequestFormDto {
  @IsEnum(PlanTypes)
  planType: string;

  @IsObject()
  formData: RequestFormDataDto;
}

export class VerifyRequestFormDto {
  @IsString()
  id: string;

  @IsString()
  otp: string;
}

export class AddNotesDto {
  @IsString()
  note: string;
}

export class VerifyRequestFormResponseDto {
  userVerified: boolean;
  userData: any;
  promotionalSetup?: {
    customerId: string;
    customerData: any;
    orderId: string;
    orderData: any;
  };
  promotionalSetupError?: string;
  error?: string;
}

export class RequestFormResponseDto {
  id: Types.ObjectId;
  planType: string;
  formData: RequestFormDataDto;
  createdAt?: Date;
  updatedAt?: Date;
}

export class RequestFormListAdminResponseDto {
  _id: Types.ObjectId;
  planType: string;
  user: Types.ObjectId;
  formData: object;
  userMetaData: object;
  createdAt?: Date;
  updatedAt?: Date;
}

export class PaginatedRequestFormListAdminResponseDto {
  data: RequestFormListAdminResponseDto[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export class RequestFormDataHostDto {
  @IsString()
  fullName: string;

  @IsMobilePhone()
  mobile: string;

  @IsString()
  countryCode: string;

  @IsEmail()
  email: string;

  @IsBoolean()
  isChannelmanagerIncluded: boolean;
}

export class RequestFormDataDtoForHostUser {
  @IsEnum(PlanTypes)
  planType: string;

  @IsObject()
  formData: RequestFormDataHostDto;
}
