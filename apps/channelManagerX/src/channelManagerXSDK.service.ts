import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { request } from 'undici';

import { ConnectChannelDto } from './dto/connectChannel.dto';
import { CreatePropertyDto } from './dto/createProperty.dto';
import { CreateRoomTypeDto } from './dto/createPropertyRoomType.dto';
import { CreateAndUpdateRatePlanDto } from './dto/createPropertyRatePlan.dto';
import { GetChannelInfoDto, UpdateAvailabilityDto } from './dto/createAndUpdateAvailability.dto';
import { UpdateRatesDto } from './dto/createAndUpdateRates.dto';
import { GetPropertyRateInvenotryDto } from './dto/getAvailabilityandRate.dto';
import { PaginationDto } from './dto/pagination.dto';
import { PropertyListDto } from './dto/propertyList.dto';
import { WebhookPayload } from './utils/index';
import {
  GetPropertyRestrictionsDto,
} from './dto/getAvailabilityandRate.dto';
import dayjs from 'dayjs';
@Injectable()
export class ChannexSDKService {
  private readonly baseURL: string;

  constructor(private readonly configService: ConfigService) {
    this.baseURL = this.configService.get('CHANNEL_MANAGER_BASE_URL');
  }

  private getHeaders() {
    return {
      'Content-Type': 'application/json',
      'user-api-key': this.configService.get('CHANNEL_MANAGER_API_KEY'),
    };
  }

  // Property Creation
  async createProperty(createPropertyDto: CreatePropertyDto) {
    const { body } = await request(`${this.baseURL}api/v1/properties`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(createPropertyDto),
    });

    const response: any = await body.json();
    return response?.data;
  }

  async getProperties(propertyListDto: PropertyListDto) {
    const filters: string[] = [];
    if (propertyListDto.title) {
      filters.push(`filter[title][has]=${propertyListDto.title}`);
    }
    if (propertyListDto.id) {
      filters.push(`filter[id]=${propertyListDto.id}`);
    }
    if (propertyListDto.isActive !== undefined) {
      filters.push(`filter[is_active]=${propertyListDto.isActive}`);
    }

    const filterQuery = filters.length > 0 ? `&${filters.join('&')}` : '';
    console.log('filter', filterQuery)


    try {
      const { body } = await request(
        `${this.baseURL}api/v1/properties?pagination[page]=${propertyListDto?.page || 1}&pagination[limit]=${propertyListDto?.pageSize || 50}&${filterQuery}`,
        {
          method: 'GET',
          headers: this.getHeaders(),
        },

      );

      return await body.json();
    } catch (error) {
      console.log("errr", error)
    }
  }

  async getPropertiesById(propertyId: string) {
    // await this.ensureAuthenticated();
    const { body } = await request(`${this.baseURL}api/v1/properties/${propertyId}`, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const response: any = await body.json();

    return response?.data;
  }

  // Room Type
  async createPropertyRoomType(createRoomTypeDto: CreateRoomTypeDto) {
    const { body } = await request(`${this.baseURL}api/v1/room_types/`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(createRoomTypeDto),
    });
    const response: any = await body.json();

    return response?.data;
  }

  async getPropertyRoomTypeByPropertyId(propertyId: string) {
    const { body } = await request(
      `${this.baseURL}api/v1/room_types?filter[property_id]=${propertyId}&pagination[page]=1&pagination[limit]=15`,
      {
        method: 'GET',
        headers: this.getHeaders(),
      },
    );

    const response: any = await body.json();

    return response?.data;
  }

  async getPropertyRoomTypeById(id: string) {
    const { body } = await request(`${this.baseURL}api/v1/room_types?filter[id]=${id}`, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const response: any = await body.json();

    return response?.data;
  }

  async getPropertyRoomType(roomTypeId: string) {
    const { body } = await request(`${this.baseURL}api/v1/room_types/${roomTypeId}`, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const response: any = await body.json();

    return response?.data;
  }

  // Rate plan
  async createPropertyRatePlan(createRatePlanDto: CreateAndUpdateRatePlanDto) {
    const { body } = await request(`${this.baseURL}api/v1/rate_plans/`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(createRatePlanDto),
    });
    const response: any = await body.json();

    return response?.data;
  }

  async updatePropertyRatePlan(id: string, updateRatePlanDto: CreateAndUpdateRatePlanDto) {
    const { body } = await request(`${this.baseURL}api/v1/rate_plans/${id}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(updateRatePlanDto),
    });
    const response: any = await body.json();

    return response?.data;
  }

  async deletePropertyRatePlan(id: string) {
    const { body } = await request(`${this.baseURL}api/v1/rate_plans/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    const response: any = await body.json();

    return response?.data;
  }

  async getPropertyRatePlanByRoomId(roomTypeId: string) {
    const { body } = await request(
      `${this.baseURL}api/v1/rate_plans?filter[room_type_id]=${roomTypeId}`,
      {
        method: 'GET',
        headers: this.getHeaders(),
      },
    );

    const response: any = await body.json();

    return response?.data;
  }

   async getPropertyRatePlanBypropertyId(propertyId: string) {
    const { body } = await request(
      `${this.baseURL}api/v1/rate_plans?filter[property_id]=${propertyId}&pagination[page]=1&pagination[limit]=60`,
      {
        method: 'GET',
        headers: this.getHeaders(),
      },
    );

    const response: any = await body.json();

    return response?.data;
  }



  async getUserDetails() {
    const { body } = await request(`${this.baseURL}api/v1/profiles`, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const response: any = await body.json();

    return response?.data;
  }

  //Channel Connection
  async connectChannel(connectChannelDto: ConnectChannelDto, userName: string) {
    const { body } = await request(`${this.baseURL}api/v1/auth/one_time_token`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({
        one_time_token: {
          property_id: connectChannelDto?.property_id,
          username: userName,
        },
      }),
    });

    const response: any = await body.json();

    if (response?.data) {
      const url = `${this.baseURL}auth/exchange?oauth_session_key=${response?.data?.token}&app_mode=headless&redirect_to=${connectChannelDto?.redirect_to}&property_id=${connectChannelDto?.property_id}&allow_notifications_edit=true`;
      if (connectChannelDto?.channel_code) {
        return {
          url: `${url}&channels=${connectChannelDto?.channel_code}`,
        };
      }
      return { url };
    }
  }

  // Create Availabiity
  async createAvailability(data: any) {
    const { body } = await request(`${this.baseURL}api/v1/availability/`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    const response: any = await body.json();

    return response?.data;
  }

  //Get Availability
  async getAvailability(updateAvailabilityDto: UpdateAvailabilityDto) {
    const { body } = await request(`${this.baseURL}api/v1/availability/`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(updateAvailabilityDto),
    });
    const response: any = await body.json();

    return response?.data;
  }

  //Get Channel Info
  async getChannelInfo(getChannelInfoDto: GetChannelInfoDto) {
    const { body } = await request(
      `${this.baseURL}api/v1/channels/${getChannelInfoDto.channel_id}`,
      {
        method: 'GET',
        headers: this.getHeaders(),
      },
    );
    const response: any = await body.json();

    return response?.data;
  }

  async putChannelBookingSetting({ data, channel_id }: { data: any; channel_id: string }) {
    const { body } = await request(
      `${this.baseURL}/api/v1/channels/${channel_id}/execute/update_booking_setting`,
      {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data),
      },
    );
    const response: any = await body.json();
    return [response?.data, response?.errors];
  }

  async putChannelPriceSetting({ data, channel_id }: { data: any; channel_id: string }) {
    const { body } = await request(
      `${this.baseURL}/api/v1/channels/${channel_id}/execute/update_pricing_setting`,
      {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data),
      },
    );
    const response: any = await body.json();

    return [response?.data, response?.errors];
  }

  async putChannelAvailabilityRule({ data, channel_id }: { data: any; channel_id: string }) {
    const { body } = await request(
      `${this.baseURL}/api/v1/channels/${channel_id}/execute/update_availability_rule`,
      {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data),
      },
    );
    const response: any = await body.json();

    return [response?.data, response?.errors];
  }

  //Create Pricing
  async createPricing(updateRatesDto: UpdateRatesDto) {
    console.log('payload values for channex:', updateRatesDto);

    const { body } = await request(`${this.baseURL}api/v1/restrictions/`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(updateRatesDto),
    });
    const response: any = await body.json();
    console.log('channex response:', response, response?.meta?.warnings, response?.meta?.warnings?.rate_plan_id);
    console.log('channex response meta:', JSON.stringify(response));
    return response?.data;
  }

  async getPropertyConnectedChannels(paginationDto: PaginationDto) {
    const paginationQuery =
      paginationDto.page && paginationDto.pageSize
        ? `&pagination[page]=${paginationDto.page}&pagination[limit]=${paginationDto.pageSize}`
        : '';

    const { body } = await request(
      `${this.baseURL}api/v1/channels?filter[property_id]=${paginationDto?.propertyId}${paginationQuery}&order[inserted_at]=desc`,
      {
        method: 'GET',
        headers: this.getHeaders(),
      },
    );

    return await body.json();
  }

  // Get Property Inventory
  async getPropertyInventory(getPropertyRateInvenotryDto: GetPropertyRateInvenotryDto) {
    const { body } = await request(
      `${this.baseURL}api/v1/availability/?filter[property_id]=${getPropertyRateInvenotryDto?.propertyId}&filter[date][gte]=${getPropertyRateInvenotryDto?.fromDate}&filter[date][lte]=${getPropertyRateInvenotryDto?.toDate}`,
      {
        method: 'GET',
        headers: this.getHeaders(),
      },
    );

    const response: any = await body.json();

    return response?.data;
  }

  // Get Property Rate
  async getPropertyRate(getPropertyRateInvenotryDto: GetPropertyRateInvenotryDto) {
    const { body } = await request(
      `${this.baseURL}api/v1/restrictions/?filter[property_id]=${getPropertyRateInvenotryDto?.propertyId}&filter[date][gte]=${getPropertyRateInvenotryDto?.fromDate}&filter[date][lte]=${getPropertyRateInvenotryDto?.toDate}&filter[restrictions]=rate`,
      {
        method: 'GET',
        headers: this.getHeaders(),
      },
    );

    const response: any = await body.json();

    return response?.data;
  }

  // Create Webhook
  async createWebhook(payload: WebhookPayload) {
    const { body } = await request(`${this.baseURL}api/v1/webhooks`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    });

    const response: any = await body.json();
    return response?.data;
  }

  async fetchBookingRevisionFromPMS(revisionId: string) {
    const { body } = await request(`${this.baseURL}api/v1/booking_revisions/${revisionId}`, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const response: any = await body.json();

    return response?.data;
  }

  async acknowledgeWebhookBooking(revisionId: string) {
    const { body } = await request(`${this.baseURL}api/v1/booking_revisions/${revisionId}/ack`, {
      method: 'POST',
      headers: this.getHeaders(),
    });

    const response: any = await body.json();

    return response?.data;
  }

  async fetchBookingFeed() {
    const { body } = await request(`${this.baseURL}api/v1/booking_revisions/feed`, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const response: any = await body.json();

    return response?.data;
  }

  // FULL SYNC
  async fullSyncChannel(channelId: string) {
    const { body } = await request(`${this.baseURL}api/v1/channels/${channelId}/full_sync`, {
      method: 'POST',
      headers: this.getHeaders(),
    });

    const response: any = await body.json();

    return response?.meta;
  }

  // Get Property Restrictions
  async getPropertyRestrictions(getPropertyRestrictionsDto: GetPropertyRestrictionsDto) {
    const { body } = await request(
      `${this.baseURL}api/v1/restrictions/?filter[property_id]=${getPropertyRestrictionsDto?.propertyId}&filter[date][gte]=${getPropertyRestrictionsDto?.fromDate}&filter[date][lte]=${getPropertyRestrictionsDto?.toDate}&filter[restrictions]=min_stay_arrival,max_stay`,
      {
        method: 'GET',
        headers: this.getHeaders(),
      },
    );

    const response: any = await body.json();

    return response?.data;
  }

  //Update Restrictions
  async updateRestrictions(updateRatesDto: UpdateRatesDto) {
    const { body } = await request(`${this.baseURL}api/v1/restrictions/`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(updateRatesDto),
    });
    const response: any = await body.json();

    return response?.data;
  }
}
