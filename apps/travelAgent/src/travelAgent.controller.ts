import { Controller, Get, Post, Body, Patch, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiParam } from '@nestjs/swagger';
import { TravelAgentService } from './travelAgent.service';
import { Types } from 'mongoose';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { AdminAuthGuard, CurrentUser, UserDocument,PasscodeAuthGuard  } from '@app/common';
import { TravelAgentDto, RatePlanDto, UpdateRatePlan, GetTravelAgentVerificationDto, ApprovalDto, AddRatePlanDto, UpdateRatePlanDto, GetTravalAgentUserId, GetTravelAgentBookingDto } from './dto/common.dto';

const V1_APIS = 'v1';

// Travel Agent Controller
@Controller(`${V1_APIS}/travel-agent`)
export class TravelAgentController {
  constructor(private readonly travelAgentService: TravelAgentService) {}

  @ApiBody({ type: TravelAgentDto })
  @Post('add')
  @UseGuards(PasscodeAuthGuard)
  async addTravelAgent(@Body() travelAgentDto: TravelAgentDto, @CurrentUser() user: UserDocument) {
    return await this.travelAgentService.addTravelAgent(travelAgentDto, user?._id);
  }

  @Get('')
  @UseGuards(PasscodeAuthGuard)
  async getTravelAgentById(@CurrentUser() user: UserDocument) {
    const getTravalAgentUserId = {
      userId: user._id
    }
    return await this.travelAgentService.getTravelAgentUserIdById(getTravalAgentUserId);
  }


  @Get('get-calender')
 @UseGuards(PasscodeAuthGuard)
  async getCalender(
    @Query('year') year: number,
  ) {
    return await this.travelAgentService.getAddedRatePlanValue(year);
  }
  

}

// Admin Controller
@Controller(`${V1_APIS}/admin`)
export class TravelAgentAdminController {
  constructor(private readonly travelAgentService: TravelAgentService) {}

  @ApiBody({ type: RatePlanDto })
  @Post('rate-plan/add')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async addRatePlan(@Body() ratePlanDto: RatePlanDto) {
    return await this.travelAgentService.createRatePlan(ratePlanDto);
  }

  @ApiBody({ type: ApprovalDto })
  @Post('approval/add')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async addApproval(@Body() approvalDto: ApprovalDto) {
    return await this.travelAgentService.createApproval(approvalDto);
  }

  @ApiBody({ type: UpdateRatePlan })
  @ApiParam({ type: String, name: 'ratePlanId' })
  @Patch('rate-plan/:ratePlanId/update')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async updateRatePlanData(@Param() ratePlanId: Types.ObjectId, @Body() ratePlanDto: UpdateRatePlan) {
    return await this.travelAgentService.updateRatePlan(ratePlanId, ratePlanDto);
  }


  @ApiBody({ type: AddRatePlanDto })
  @Post('add-rate-plan-date')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getRatePlan(@Body() addRatePlanDto: AddRatePlanDto) {
    return await this.travelAgentService.addedAgrmentsValue(addRatePlanDto)
  }

  @ApiBody({type: UpdateRatePlanDto})
  @Post('update-rate-plan-value')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async updateRatePlanValue(@Body() updateRatePlanDto: UpdateRatePlanDto){
    return await this.travelAgentService.UpdateRatePlanVale(updateRatePlanDto)
  }

  @Get('rate-plans')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getRatePlans() {
    return await this.travelAgentService.getRatePlans();
  }

  @Get('rate-plan-types')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getRatePlanTypes() {
    return await this.travelAgentService.RatePlanTypes();
  }

  @Get('travel-agent-booking')
  async getTravelAgentBooking(@Query() getTravelAgentBookingDto: GetTravelAgentBookingDto) {
    return await this.travelAgentService.getTravelAgentBooking(getTravelAgentBookingDto);
  }

  @ApiParam({ type: String, name: 'ratePlanId' })
  @Get('rate-plan/:ratePlanId')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getRatePlanById(@Param() ratePlanId: Types.ObjectId) {
    return await this.travelAgentService.getRatePlanById(ratePlanId);
  }

  @ApiParam({ type: Number, name: 'agentId' })
  @Get('rate-plan/agent/:agentId')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getByTAGentId(@Param() agentId: number) {
    return await this.travelAgentService.getByTAGentId(agentId);
  }

  @ApiParam({ type: String, name: 'userId' })
  @Get('user/:userId')
async getTravelAgentUserIdById(@Param() getTravalAgentUserId: GetTravalAgentUserId) {
  return await this.travelAgentService.getTravelAgentUserIdById(getTravalAgentUserId);
}

  @Get('travel-agent-verification')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getTravelAgentVerificationDetails(@Query() getTravelAgentVerificationDto: GetTravelAgentVerificationDto) {
    return await this.travelAgentService.getTravalAgentVerificationDetails(getTravelAgentVerificationDto);
  }

  @Get('Rate-Plan-Value')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getRatePlanValues(){
    return await this.travelAgentService.getRatePlanValue();
  }

  @MessagePattern('ratePlanValue')
  async getRatePlanValue({checkIn}: {checkIn?: string}){
    return await this.travelAgentService.getRatePlanValue(checkIn);
  }

}
