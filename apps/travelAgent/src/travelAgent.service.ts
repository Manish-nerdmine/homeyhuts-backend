import {
  RatePlanRepository,
  TravelAgentRepository,
  RatePlanTypeRepository,
  ApprovalRepository,
  UserSubTypeRepository,
  TravelAgentApprovalStatus,
  AUTH_SERVICE,
  AgreementRatePlanRepository,
  NOTIFICATIONS_SERVICE,
  whatsappTemplates,
  BOOKING_SERVICE
} from '@app/common';
import { Injectable, Inject } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { Types } from 'mongoose';
import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  TravelAgentDto,
  RatePlanDto,
  UpdateRatePlan,
  GetTravelAgentVerificationDto,
  ApprovalDto,
  AddRatePlanDto,
  UpdateRatePlanDto,
  GetTravalAgentUserId,
  GetTravelAgentBookingDto
} from './dto/common.dto';
import { lastValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TravelAgentService {
  constructor(
    @Inject('TravelAgentRepositories')
    private readonly repositories: {
      ratePlanRepository: RatePlanRepository;
      travelAgentRepository: TravelAgentRepository;
      ratePlanTypeRepository: RatePlanTypeRepository;
      approvalRepository: ApprovalRepository;
      userSubTypeRepository: UserSubTypeRepository;
      agreementRatePlanRepository: AgreementRatePlanRepository;
    },
    @Inject(AUTH_SERVICE) private readonly authClient: ClientProxy,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(BOOKING_SERVICE) private readonly bookingService: ClientProxy,
    private readonly configService: ConfigService,
  ) {}

  //RatePlan
  async getRatePlans() {
    return await this.repositories.ratePlanRepository.getRatePaln();
  }

  async RatePlanTypes() {
    return await this.repositories.ratePlanTypeRepository.getRatePlanType();
  }

  async createRatePlan(ratePlanDto: RatePlanDto) {
    return await this.repositories.ratePlanRepository.create(ratePlanDto);
  }

  async addTravelAgent(travelAgentDto: TravelAgentDto, userId: Types.ObjectId) {
     const result =  await this.repositories.travelAgentRepository.addTravelAgent(travelAgentDto, userId);
    try {
      if (!travelAgentDto?.travelAgentId) {
        const user = new Types.ObjectId(userId);
        const userData = await lastValueFrom(this.authClient.send('getUserById', user));
        const travelAgent = this.notificationService.send('triggerActivity', {
          activity: 'TRAVEL_AGENT_FROM_NOTIFICATION',
          context: {
            toMail: userData?.email,
            toPhone: userData?.phone,
            userName: userData?.firstName + ' ' + userData?.lastName,
            toGuestWANumber: userData?.phone,
            template: {
              name: whatsappTemplates.travel_agent_from.templateName,
              language: {
                code: whatsappTemplates.language,
              },
              components: [
                {
                  type: 'body',
                  parameters: [
                    {
                      type: 'text',
                      text: userData?.firstName + ' ' + userData?.lastName,
                    },
                  ],
                },
              ],
            },
          },
        });
        await lastValueFrom(travelAgent);
      }
    } catch (err) {
      console.log('err', err);
    }
     return result
  }

  async updateRatePlan(ratePlanId: Types.ObjectId, updateRatePlan: UpdateRatePlan) {
    return await this.repositories.ratePlanRepository.updateRatePlan(ratePlanId, updateRatePlan);
  }

  async getRatePlanById(ratePlanType: Types.ObjectId) {
    return await this.repositories.ratePlanRepository.getRatePlanById(ratePlanType);
  }

  async getTravelAgentUserIdById(getTravalAgentUserId: GetTravalAgentUserId) {
    return await this.repositories.travelAgentRepository.getTravelAgentByUserId(
      getTravalAgentUserId,
    );
  }

  async getTravelAgentById(travelAgentId: Types.ObjectId) {
    return await this.repositories.travelAgentRepository.getTravelAgentById(travelAgentId);
  }

  async getByTAGentId(agentId: number) {
    return await this.repositories.travelAgentRepository.getByTAGentId(agentId);
  }

  async getAllTravelAgents() {
    return await this.repositories.travelAgentRepository.getActiveTA();
  }

  async getTravalAgentVerificationDetails(
    getTravelAgentVerificationDto: GetTravelAgentVerificationDto,
  ) {
    const data = await this.repositories.travelAgentRepository.getTravalAgentVerificationDetails(
      getTravelAgentVerificationDto,
    );
    // Fetch the user details for all travel agents
    const userIds = data.data.map((item: any) => item.user);
    const context = this.authClient.send('getUserList', userIds);
    const travelAgentList = await lastValueFrom(context);
    const BookingCounts = await lastValueFrom(this.bookingService.send('getBookingCount', userIds))

    data.data.forEach((list) => {
      const travelAgentUser = travelAgentList?.find((user) => user?._id == list?.user);

      if (list?.user && travelAgentUser) {
        list.agentName = travelAgentUser?.middleName
          ? `${travelAgentUser?.firstName} ${travelAgentUser?.middleName} ${travelAgentUser?.lastName}`
          : `${travelAgentUser?.firstName} ${travelAgentUser?.lastName}`;
        list.userId = travelAgentUser?._id;
        list.email = travelAgentUser?.email;
        list.phone = travelAgentUser?.phone;
        list.countryCode = travelAgentUser?.countryCode;
      }

      list.bookingCount = BookingCounts?.find((booking) => booking?._id == list?.user)?.count || 0
    });

    return {
      data: data.data,
      totalCount: data.total,
      totalPage: +Math.floor((data.total - 1) / data.pageSize) + 1 || 0,
      pageSize: +data.pageSize,
    };
  }

  //Approvel Services
  async getActiveApprovel() {
    return await this.repositories.approvalRepository.getActiveApprovel();
  }

  async createApproval(approvalDto: ApprovalDto) {
    const result = await this.repositories.approvalRepository.create(approvalDto);
    // let  userData = await lastValueFrom(this.authClient.send('getUserById', result.user));
    const UpdateTravelAgentStatus =
      await this.repositories.travelAgentRepository.updateTravelAgentStatus(
        result.user,
        approvalDto?.applicationStatus,
      );

    if (result.applicationStatus === TravelAgentApprovalStatus.APPROVED) {
      await lastValueFrom(this.authClient.send('changeRoletoTravelAgent', result.user));
      let userData = await lastValueFrom(this.authClient.send('getUserById', result.user));
      const travelAgent = this.notificationService.send('triggerActivity', {
        activity: 'TRAVEL_AGENT_APPROVED_NOTIFICATION',
        context: {
          toMail: userData?.email,
          toPhone: userData?.phone,
          toGuestWANumber: userData?.phone,
          userName: userData?.firstName + ' ' + userData?.lastName,
          link: this.configService.get('TUTORIAL_LINK'),
          template: {
            name: whatsappTemplates.travel_agent_approved.templateName,
            language: {
              code: whatsappTemplates.language,
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: userData?.firstName + ' ' + userData?.lastName,
                  },
                  {
                    type: 'text',
                    text: this.configService.get('TUTORIAL_LINK'),
                  },
                ],
              },
            ],
          },
        },
      });
      await lastValueFrom(travelAgent);
     
    }

    if(UpdateTravelAgentStatus?.agentStatus === TravelAgentApprovalStatus.DECLINED){
        let  userData = await lastValueFrom(this.authClient.send('getUserById', result.user));
      const travelAgent = this.notificationService.send('triggerActivity', {
        activity: 'TRAVEL_AGENT_DECLINED_NOTIFICATION',
        context: {
          toMail: userData?.email,
          toPhone: userData?.phone,
          reasons: approvalDto?.remark,
          userName: userData?.firstName + ' ' + userData?.lastName,
        },
      });
      await lastValueFrom(travelAgent);
    }

    return UpdateTravelAgentStatus;
  }

  async getRatePlanValue(checkInDate?: string) {
    return await this.repositories.agreementRatePlanRepository.getRatePlanValue(checkInDate);
  }

  //Add Price

  async addedAgrmentsValue(addRatePlanDto: AddRatePlanDto) {
    return await this.repositories.agreementRatePlanRepository.addRatePlan(addRatePlanDto);
  }

  async getAddedRatePlanValue(year: number) {
    return await this.repositories.agreementRatePlanRepository.getRatePlansWithDetails(year);
  }

  async UpdateRatePlanVale(updateRatePlanDto: UpdateRatePlanDto) {
    return await this.repositories.ratePlanRepository.updateRatePlanValue(updateRatePlanDto);
  }

  async getTravelAgentBooking(getTravelAgentBookingDto: GetTravelAgentBookingDto) {
    // Fetch travel agent booking data
    const result = await this.repositories.travelAgentRepository.getTravalAgentBooking(getTravelAgentBookingDto);
  
    // Extract user IDs from the result
    const userIds = result.data.map((item: any) => item.user);
  
    // Fetch booking data using the extracted user IDs
    const bookingData = await lastValueFrom(
      this.bookingService.send('getBookingDetailsTravelAgent', {
        page: 1, // Specify the page number (default or dynamic)
        pageSize: 10, // Specify the page size (default or dynamic)
        userIds: userIds,
      })
    );
  
    // Create a map of user IDs to total booking counts
    const userBookingCounts = new Map(
      bookingData.map((item: any) => [item.userId.toString(), item.total])
    );
    const userBookingDifferent = new Map(
      bookingData.map((item: any) => [item.userId.toString(), item.totalPriceDifference])
    );
    // Map the user data with their corresponding booking totals
    const mappedData = result.data.map((item: any) => {
      const total = userBookingCounts.get(item.user.toString()) || 0; // Default to 0 if no total is found
      const totalPriceDifference = userBookingDifferent.get(item.user.toString()) || 0;
      return {
        ...item,
        totalBookings: total, // Add total bookings to each user object
        totalPriceDifference: totalPriceDifference,
      };
    });
  
    return {
      ...result,
      data: mappedData, // Replace data with mapped data
    };
}
}
