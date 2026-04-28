import {
  NOTIFICATIONS_SERVICE,
  PropertySettingsCode,
  PropertySettingsDocument,
  sendResponse,
} from '@app/common';
import {
  BadRequestException,
  Inject,
  Injectable,
  UnprocessableEntityException,
  forwardRef,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';

import { GetPropertySettingsDto } from './dto/getPropertySettings.dto';
import { CreatePropertySettingDto } from './dto/propertySetting.dto';
import { PropertySettingsRepository } from './propertySettings.repository';

//prettier-ignore
import { Types } from 'mongoose';
import { PropertyService } from '../property/property.service';
import {
PropertyMasterSettingsService
} from '../propertyMasterSettings/propertyMasterSettings.service';
import { changeStringValueToInteger } from '../utils';
import { SortFeaturedPropertyDto } from './dto/sortFeaturedProperty.dto';

@Injectable()
export class PropertySettingsService {
  constructor(
    private readonly propertyMasterSettingsService: PropertyMasterSettingsService,
    private readonly propertySettingsRepository: PropertySettingsRepository,
    @Inject(forwardRef(() => PropertyService))
    private readonly propertyService: PropertyService,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
  ) {}

  // Create and Update Property Settings
  async createPropertySettings(createPropertySettingDto: CreatePropertySettingDto, user?: any) {
    const propertyId = await this.propertyService.getProperty(
      {
        propertySerialId: createPropertySettingDto?.propertySerialId,
      },
      ['settings'],
    );

    if (propertyId) {
      // create set for settings of property
      const propertySettingsSet = new Set(
        propertyId?.settings?.map((setting) => setting.propertyMasterSettingsCode),
      );

      const masterSettingsValue =
        await this.propertyMasterSettingsService.getPropertyMasterSettingsList();

      const propertyMasterSettingsIds = [];

      // filter out the empty values
      Object.keys(createPropertySettingDto).filter((key) => {
        if (createPropertySettingDto[key] === '') {
          const propertyMasterSettingsId = masterSettingsValue.find(
            (master) => master.code === key,
          )?._id;
          if (propertyMasterSettingsId) {
            propertyMasterSettingsIds.push(propertyMasterSettingsId);
          }
          return true;
        }
        return false;
      });

      if (propertyMasterSettingsIds.length > 0) {
        await this.propertySettingsRepository.updateExistingValueStatus(
          propertyId,
          propertyMasterSettingsIds,
        );
      }

      if (propertyMasterSettingsIds?.length === Object.keys(createPropertySettingDto).length - 1) {
        return sendResponse('property Settings updated successfully');
      }

      const newPropertySetting = [];
      const settingsList = [];

      if (createPropertySettingDto?.instantDiscount) {
        // Find the master settings ID for instant discount
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.INSTANT_DISCOUNT,
        )?._id;

        // Validate that master settings ID exists
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'Instant Discount propertyMasterSettingsId not found',
          );
        }

        // Extract discount details from DTO
        const discount = createPropertySettingDto.instantDiscount;
        const instantDiscountValue = Number(discount.value);

        // Validate discount value is a valid number
        if (instantDiscountValue == null || isNaN(instantDiscountValue)) {
          throw new UnprocessableEntityException('Instant Discount value is not valid');
        }

        // Validate required dates are present
        if (!discount.startDate || !discount.endDate) {
          throw new UnprocessableEntityException(
            'Instant Discount must have startDate and endDate',
          );
        }

        // Create discount value object with proper format
        const discountValueObj = {
          value: instantDiscountValue.toString(),
          startDate: discount.startDate,
          endDate: discount.endDate,
        };

        // Create property object for instant discount
        const instantDiscountProperty = {
          _id: new Types.ObjectId(),
          propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
          value: discountValueObj,
          propertyMasterSettingsCode: PropertySettingsCode.INSTANT_DISCOUNT,
          propertyId: new Types.ObjectId(propertyId._id),
        };
        if (!propertySettingsSet.has(PropertySettingsCode.INSTANT_DISCOUNT)) {
          // Add settings to property
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, instantDiscountProperty),
          );
        } else {
          // update the settings value
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.INSTANT_DISCOUNT,
              discountValueObj,
            ),
          );
        }

        // Add to new property settings array with numeric value
        newPropertySetting.push({
          propertyMasterSettingsId,
          value: { ...discountValueObj, value: instantDiscountValue },
          propertyId: propertyId._id,
        });
      }

      if (createPropertySettingDto?.extraGuestFee) {
        // Get master settings ID for extra guest fee
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.EXTRA_GUEST_FEE,
        )?._id;

        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'Extra guest fee propertyMasterSettingsId not found',
          );
        }

        // Extract fee details
        const { amount, count } = createPropertySettingDto.extraGuestFee;

        // Validate required fields
        if (amount == null || count == null) {
          throw new UnprocessableEntityException('Extra guest fee must have amount & count');
        }

        const feeValue = { amount, count };

        // Create property object for extra guest fee
        const extraGuestFeeProperty = {
          _id: new Types.ObjectId(),
          propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
          value: feeValue,
          propertyMasterSettingsCode: PropertySettingsCode.EXTRA_GUEST_FEE,
          propertyId: new Types.ObjectId(propertyId._id),
        };
        if (!propertySettingsSet.has(PropertySettingsCode.EXTRA_GUEST_FEE)) {
          // Add settings to property
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, extraGuestFeeProperty),
          );
        } else {
          // update the settings value
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.EXTRA_GUEST_FEE,
              feeValue,
            ),
          );
        }
        // Add to new property settings array
        newPropertySetting.push({
          propertyMasterSettingsId,
          value: feeValue,
          propertyId: propertyId._id,
        });
      }

      // Handle Weekly Discount property setting
      if (createPropertySettingDto?.weeklyDiscount) {
        // Find the master setting ID for "weeklyDiscount"
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.WEEKLY_DISCOUNT,
        )?._id;

        // Throw error if master setting is not found
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'Weekly Discount propertyMasterSettingsId not found',
          );
        }

        // Convert discount value (string → integer)
        const weeklyDiscountValue = Number(createPropertySettingDto.weeklyDiscount);

        // Validate discount value
        if (weeklyDiscountValue == null || isNaN(weeklyDiscountValue)) {
          throw new UnprocessableEntityException('Weekly Discount value is not valid');
        }

        const weeklyDiscountProperty = {
          _id: new Types.ObjectId(),
          propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
          value: weeklyDiscountValue,
          propertyMasterSettingsCode: PropertySettingsCode.WEEKLY_DISCOUNT,
          propertyId: new Types.ObjectId(propertyId._id),
        };
        if (!propertySettingsSet.has(PropertySettingsCode.WEEKLY_DISCOUNT)) {
          // Add settings to property
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, weeklyDiscountProperty),
          );
        } else {
          // update the settings value
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.WEEKLY_DISCOUNT,
              weeklyDiscountValue,
            ),
          );
        }

        // Push into newPropertySetting for later persistence/response
        newPropertySetting.push({
          propertyMasterSettingsId,
          value: weeklyDiscountValue,
          propertyId: propertyId._id,
        });
      }

      if (createPropertySettingDto?.monthlyDiscount) {
        // Find the master setting ID for "monthlyDiscount"
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.MONTHLY_DISCOUNT,
        )?._id;

        // Throw error if master setting is not found
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'Weekly Discount propertyMasterSettingsId not found',
          );
        }

        // Convert discount value (string → integer)
        const monthlyDiscountValue = Number(createPropertySettingDto.monthlyDiscount);

        // Validate discount value
        if (monthlyDiscountValue == null || isNaN(monthlyDiscountValue)) {
          throw new UnprocessableEntityException('Weekly Discount value is not valid');
        }
        const monthlyDiscountProperty = {
          _id: new Types.ObjectId(),
          propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
          value: monthlyDiscountValue,
          propertyMasterSettingsCode: PropertySettingsCode.MONTHLY_DISCOUNT,
          propertyId: new Types.ObjectId(propertyId._id),
        };
        if (!propertySettingsSet.has(PropertySettingsCode.MONTHLY_DISCOUNT)) {
          // Add settings to property
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, monthlyDiscountProperty),
          );
        } else {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.MONTHLY_DISCOUNT,
              monthlyDiscountValue,
            ),
          );
        }

        // Push into newPropertySetting for later persistence/response
        newPropertySetting.push({
          propertyMasterSettingsId,
          value: monthlyDiscountValue,
          propertyId: propertyId._id,
        });
      }

      // Handle More Than Month Discount property setting
      if (createPropertySettingDto?.moreThanMonthDiscount) {
        // Find the master setting ID for "moreThanMonthDiscount"
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.MORE_THAN_MONTH_DISCOUNT,
        )?._id;

        // Throw error if master setting is not found
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'More Than Month Discount propertyMasterSettingsId not found',
          );
        }

        // Convert discount value (string → integer)
        const moreThanMonthDiscountValue = Number(createPropertySettingDto.moreThanMonthDiscount);

        // Validate converted value
        if (moreThanMonthDiscountValue == null || isNaN(moreThanMonthDiscountValue)) {
          throw new UnprocessableEntityException('More Than Month Discount value is not valid');
        }

        const moreThanMonthDiscountProperty = {
          _id: new Types.ObjectId(),
          propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
          value: moreThanMonthDiscountValue,
          propertyMasterSettingsCode: PropertySettingsCode.MORE_THAN_MONTH_DISCOUNT,
          propertyId: new Types.ObjectId(propertyId._id),
        };

        if (!propertySettingsSet.has(PropertySettingsCode.MORE_THAN_MONTH_DISCOUNT)) {
          // Add settings to property
          settingsList.push(
            this.propertyService.addSettingsToProperty(
              propertyId._id,
              moreThanMonthDiscountProperty,
            ),
          );
        } else {
          // update the settings value
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.MORE_THAN_MONTH_DISCOUNT,
              moreThanMonthDiscountValue,
            ),
          );
        }

        // Push into newPropertySetting for persistence/response
        newPropertySetting.push({
          propertyMasterSettingsId,
          value: moreThanMonthDiscountValue,
          propertyId: propertyId._id,
        });
      }

      if (createPropertySettingDto.minimumNightStay?.toString().trim()) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.MINIMUM_NIGHT_STAY,
        )?._id;

        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'Minimum Night Stay propertyMasterSettingsId not found',
          );
        }

        if (!propertySettingsSet.has(PropertySettingsCode.MINIMUM_NIGHT_STAY)) {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: changeStringValueToInteger(createPropertySettingDto.minimumNightStay),
              propertyMasterSettingsCode: PropertySettingsCode.MINIMUM_NIGHT_STAY,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        } else {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.MINIMUM_NIGHT_STAY,
              changeStringValueToInteger(createPropertySettingDto.minimumNightStay),
            ),
          );
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: changeStringValueToInteger(createPropertySettingDto.minimumNightStay),
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.maximumNightStay) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.MAXIMUM_NIGHT_STAY,
        )?._id;

        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'Maximum Night Stay propertyMasterSettingsId not found',
          );
        }

        const maximumNightStayValue = Number(createPropertySettingDto.maximumNightStay);
        // Validate converted value
        if (maximumNightStayValue == null || isNaN(maximumNightStayValue)) {
          throw new UnprocessableEntityException('Maximum Night Stay value is not valid');
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: maximumNightStayValue,
          propertyId: propertyId?._id,
        });

        if (propertySettingsSet.has(PropertySettingsCode.MAXIMUM_NIGHT_STAY)) {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.MAXIMUM_NIGHT_STAY,
              maximumNightStayValue,
            ),
          );
        } else {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: maximumNightStayValue,
              propertyMasterSettingsCode: PropertySettingsCode.MAXIMUM_NIGHT_STAY,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        }
      }

      if (createPropertySettingDto?.advanceBookingLength) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.ADVANCE_BOOKING_LENGTH,
        )?._id;

        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'Advance Booking Length propertyMasterSettingsId not found',
          );
        }

        const advanceBookingLengthValue = Number(createPropertySettingDto?.advanceBookingLength);
        // Validate converted value
        if (advanceBookingLengthValue == null || isNaN(advanceBookingLengthValue)) {
          throw new UnprocessableEntityException('Advance Booking Length value is not valid');
        }

        if (!propertySettingsSet.has(PropertySettingsCode.ADVANCE_BOOKING_LENGTH)) {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: advanceBookingLengthValue,
              propertyMasterSettingsCode: PropertySettingsCode.ADVANCE_BOOKING_LENGTH,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        } else {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.ADVANCE_BOOKING_LENGTH,
              advanceBookingLengthValue,
            ),
          );
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: advanceBookingLengthValue,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.standardCancellationPolicy) {
        const checkPolicy = await this.propertyMasterSettingsService.getCancellationPolicyType({
          code: createPropertySettingDto.standardCancellationPolicy,
          termCode: PropertySettingsCode.STANDARD_CANCELLATION_POLICY,
        });

        if (!checkPolicy) {
          throw new UnprocessableEntityException(
            'standard Cancellation policy did not match the type',
          );
        }

        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.STANDARD_CANCELLATION_POLICY,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'Standard Cancellation Policy propertyMasterSettingsId not found',
          );
        }
        if (!propertySettingsSet.has(PropertySettingsCode.STANDARD_CANCELLATION_POLICY)) {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: createPropertySettingDto?.standardCancellationPolicy,
              propertyMasterSettingsCode: PropertySettingsCode.STANDARD_CANCELLATION_POLICY,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        } else {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.STANDARD_CANCELLATION_POLICY,
              createPropertySettingDto?.standardCancellationPolicy,
            ),
          );
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: createPropertySettingDto?.standardCancellationPolicy,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.longTermCancellationPolicy) {
        const checkPolicy = await this.propertyMasterSettingsService.getCancellationPolicyType({
          code: createPropertySettingDto.longTermCancellationPolicy,
          termCode: PropertySettingsCode.LONG_TERM_CANCELLATION_POLICY,
        });

        if (!checkPolicy) {
          throw new UnprocessableEntityException(
            'Long Term Cancellation policy did not match the type',
          );
        }

        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.LONG_TERM_CANCELLATION_POLICY,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'Long Term Cancellation Policy propertyMasterSettingsId not found',
          );
        }
        if (!propertySettingsSet.has(PropertySettingsCode.LONG_TERM_CANCELLATION_POLICY)) {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: createPropertySettingDto?.longTermCancellationPolicy,
              propertyMasterSettingsCode: PropertySettingsCode.LONG_TERM_CANCELLATION_POLICY,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        } else {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.LONG_TERM_CANCELLATION_POLICY,
              createPropertySettingDto?.longTermCancellationPolicy,
            ),
          );
        }
        newPropertySetting.push({
          propertyMasterSettingsId,
          value: createPropertySettingDto?.longTermCancellationPolicy,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.houseRules) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.HOUSE_RULES,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException('houseRules propertyMasterSettingsId not found');
        }
        if (!propertySettingsSet.has(PropertySettingsCode.HOUSE_RULES)) {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: createPropertySettingDto?.houseRules,
              propertyMasterSettingsCode: PropertySettingsCode.HOUSE_RULES,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        } else {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.HOUSE_RULES,
              createPropertySettingDto?.houseRules,
            ),
          );
        }
        newPropertySetting.push({
          propertyMasterSettingsId,
          value: createPropertySettingDto?.houseRules,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.aboutYourHome) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.ABOUT_YOUR_HOME,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'about your home propertyMasterSettingsId not found',
          );
        }

        if (!propertySettingsSet.has(PropertySettingsCode.ABOUT_YOUR_HOME)) {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: createPropertySettingDto?.aboutYourHome,
              propertyMasterSettingsCode: PropertySettingsCode.ABOUT_YOUR_HOME,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        } else {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.ABOUT_YOUR_HOME,
              createPropertySettingDto?.aboutYourHome,
            ),
          );
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: createPropertySettingDto?.aboutYourHome,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.additionalHouseRules) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.ADDITIONAL_HOUSE_RULES,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'additionalHouseRules propertyMasterSettingsId not found',
          );
        }

        if (!propertySettingsSet.has(PropertySettingsCode.ADDITIONAL_HOUSE_RULES)) {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: createPropertySettingDto?.additionalHouseRules,
              propertyMasterSettingsCode: PropertySettingsCode.ADDITIONAL_HOUSE_RULES,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        } else {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.ADDITIONAL_HOUSE_RULES,
              createPropertySettingDto?.additionalHouseRules,
            ),
          );
        }
        newPropertySetting.push({
          propertyMasterSettingsId,
          value: createPropertySettingDto?.additionalHouseRules,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.guestAllowed) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.GUEST_ALLOWED,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException('guestAllowed propertyMasterSettingsId not found');
        }

        const guestAllowedValue = changeStringValueToInteger(createPropertySettingDto.guestAllowed);

        await this.propertyService.updatePropertyCurrentStep({
          propertySerialId: createPropertySettingDto?.propertySerialId,
          propertyCurrentStep: createPropertySettingDto?.propertyCurrentStep,
          propertyStatus: createPropertySettingDto?.propertyStatus,
        });

        if (!propertySettingsSet.has(PropertySettingsCode.GUEST_ALLOWED)) {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: guestAllowedValue,
              propertyMasterSettingsCode: PropertySettingsCode.GUEST_ALLOWED,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        } else {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.GUEST_ALLOWED,
              guestAllowedValue,
            ),
          );
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: guestAllowedValue,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.bedRoom) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.BED_ROOM,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException('bedRoom propertyMasterSettingsId not found');
        }

        const bedRoomValue = changeStringValueToInteger(createPropertySettingDto.bedRoom);

        await this.propertyService.updatePropertyCurrentStep({
          propertySerialId: createPropertySettingDto?.propertySerialId,
          propertyCurrentStep: createPropertySettingDto?.propertyCurrentStep,
          propertyStatus: createPropertySettingDto?.propertyStatus,
        });

        if (propertySettingsSet.has(PropertySettingsCode.BED_ROOM)) {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.BED_ROOM,
              bedRoomValue,
            ),
          );
        } else {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: bedRoomValue,
              propertyMasterSettingsCode: PropertySettingsCode.BED_ROOM,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: bedRoomValue,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.managedService) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.MANAGED_SERVICE_TYPE,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'managedservicetype propertyMasterSettingsId not found',
          );
        }

        if (propertySettingsSet.has(PropertySettingsCode.MANAGED_SERVICE_TYPE)) {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.MANAGED_SERVICE_TYPE,
              createPropertySettingDto?.managedService,
            ),
          );
        } else {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: createPropertySettingDto?.managedService,
              propertyMasterSettingsCode: PropertySettingsCode.MANAGED_SERVICE_TYPE,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: createPropertySettingDto.managedService,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.bed) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.BED,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException('bed propertyMasterSettingsId not found');
        }

        const bedValue = changeStringValueToInteger(createPropertySettingDto.bed);

        await this.propertyService.updatePropertyCurrentStep({
          propertySerialId: createPropertySettingDto?.propertySerialId,
          propertyCurrentStep: createPropertySettingDto?.propertyCurrentStep,
          propertyStatus: createPropertySettingDto?.propertyStatus,
        });

        if (propertySettingsSet.has(PropertySettingsCode.BED)) {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.BED,
              bedValue,
            ),
          );
        } else {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: bedValue,
              propertyMasterSettingsCode: PropertySettingsCode.BED,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: bedValue,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.bathRoom) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.BATH_ROOM,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException('bathRoom propertyMasterSettingsId not found');
        }

        const bathRoomValue = changeStringValueToInteger(createPropertySettingDto.bathRoom);

        await this.propertyService.updatePropertyCurrentStep({
          propertySerialId: createPropertySettingDto?.propertySerialId,
          propertyCurrentStep: createPropertySettingDto?.propertyCurrentStep,
          propertyStatus: createPropertySettingDto?.propertyStatus,
        });

        if (propertySettingsSet.has(PropertySettingsCode.BATH_ROOM)) {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.BATH_ROOM,
              bathRoomValue,
            ),
          );
        } else {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: bathRoomValue,
              propertyMasterSettingsCode: PropertySettingsCode.BATH_ROOM,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: bathRoomValue,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.featured) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.FEATURED,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException('featured propertyMasterSettingsId not found');
        }

        if (propertySettingsSet.has(PropertySettingsCode.FEATURED)) {
          settingsList.push(
            this.propertyService.updateSettingInProperty(
              propertyId._id,
              PropertySettingsCode.FEATURED,
              createPropertySettingDto?.featured,
            ),
          );
        } else {
          settingsList.push(
            this.propertyService.addSettingsToProperty(propertyId._id, {
              _id: new Types.ObjectId(),
              propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
              value: createPropertySettingDto?.featured,
              propertyMasterSettingsCode: PropertySettingsCode.FEATURED,
              propertyId: new Types.ObjectId(propertyId._id),
            }),
          );
        }

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: createPropertySettingDto?.featured,
          propertyId: propertyId?._id,
        });
      }

      if (createPropertySettingDto?.copyPropertyId) {
        const propertyMasterSettingsId = masterSettingsValue.find(
          (master) => master.code === PropertySettingsCode.COPY_EXISTING_PROPERTY,
        )?._id;
        if (!propertyMasterSettingsId) {
          throw new UnprocessableEntityException(
            'copyExitingProperty propertyMasterSettingsId not found',
          );
        }

        settingsList.push(
          this.propertyService.addSettingsToProperty(propertyId._id, {
            _id: new Types.ObjectId(),
            propertyMasterSettingsId: new Types.ObjectId(propertyMasterSettingsId),
            value: createPropertySettingDto?.copyPropertyId,
            propertyMasterSettingsCode: PropertySettingsCode.COPY_EXISTING_PROPERTY,
            propertyId: new Types.ObjectId(propertyId._id),
          }),
        );

        newPropertySetting.push({
          propertyMasterSettingsId,
          value: createPropertySettingDto?.copyPropertyId,
          propertyId: propertyId?._id,
        });
      }

      if (newPropertySetting?.length) {
        const propertySettingCreated =
          await this.propertySettingsRepository.createPropertySettings(newPropertySetting);

        if (propertySettingCreated) {
          const updateSettings = await this.propertyService.updatePropertyCurrentStep({
            propertySerialId: createPropertySettingDto?.propertySerialId,
            propertyCurrentStep: createPropertySettingDto?.propertyCurrentStep,
            propertyStatus: createPropertySettingDto?.propertyStatus,
          });
          // add all settings to  property doc
          await Promise.all(settingsList);

          return updateSettings;
        }
      }
      throw new UnprocessableEntityException('PropertySettings not created.');
    }
    throw new BadRequestException('Property Not Found');
  }

  async getPropertySettings(getPropertySettingsDto: GetPropertySettingsDto) {
    return await this.propertySettingsRepository.getPropertySettingsList(getPropertySettingsDto);
  }

  async getPropertySettingsData(
    propertyId: Types.ObjectId,
    propertyMasterSettingsId: Types.ObjectId[],
  ) {
    const getSettingsValue = await this.propertySettingsRepository.find(
      {
        propertyId: propertyId,
        propertyMasterSettingsId: { $in: propertyMasterSettingsId },
        status: true,
      },
      {},
      'propertyMasterSettingsId',
    );

    return getSettingsValue;
  }

  async getPropertySettingsList(propertyId: Types.ObjectId[]) {
    return await this.propertySettingsRepository.getPropertySettings(propertyId);
  }

  async getSettingUsingMasterSettingId(
    propertyId: Types.ObjectId,
    propertyMasterSettingsId: Types.ObjectId,
  ) {
    return await this.propertySettingsRepository.getSettingUsingMasetrSettingsId(
      propertyId,
      propertyMasterSettingsId,
    );
  }

  async sortFeaturedProperty(sortFeaturedProperty: SortFeaturedPropertyDto) {
    const masterSettingsList =
      await this.propertyMasterSettingsService.getPropertyMasterSettingsList();
    const featuredMasterId = masterSettingsList?.find((f) => f.code === 'featured')?.id;
    if (!featuredMasterId) {
      throw new UnprocessableEntityException('featured propertyMasterSettingsId not found');
    }
    // await this.propertyService.updateSortFeaturedProperty(
    //   new Types.ObjectId(sortFeaturedProperty.propertyId),
    //   sortFeaturedProperty.newSortOrder,
    //   featuredMasterId,
    // );
    // await this.propertySettingsRepository.sortFeaturedProperty(
    //   featuredMasterId,
    //   sortFeaturedProperty,
    // );
    await Promise.all([
      this.propertySettingsRepository.sortFeaturedProperty(featuredMasterId, sortFeaturedProperty),
      this.propertyService.updateSortFeaturedProperty(
        new Types.ObjectId(sortFeaturedProperty.propertyId),
        sortFeaturedProperty.newSortOrder,
        featuredMasterId,
      ),
    ]);
    return 'property sorted successfully';
  }
  async createMultipleSettings(newPropertySettings: PropertySettingsDocument[]) {
    return await this.propertySettingsRepository.createMultipleSettings(newPropertySettings);
  }
}
