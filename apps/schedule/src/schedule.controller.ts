import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Payload, MessagePattern } from '@nestjs/microservices';
import { ScheduleService } from './schedule.service';
import { sendResponse } from '@app/common';
import { AddcronJobsDto } from './dto/addJobs.dto';

@ApiTags('Schedule')
@Controller('schedule')
export class SecheduleController {
  constructor(private readonly scheduleService: ScheduleService) { }

  @MessagePattern('create-schedule')
  async createSechedule(@Payload() data: AddcronJobsDto) {
    await this.scheduleService.addCronJobs(data);
    return {
      message: "Added Successfully"
    }
  }


  @Get()
  async getSchedule() {
    return sendResponse('Sechedule Service is running');
  }

  @Get('jobs')
  async getAllJobs() {
    return await this.scheduleService.getAllJobs();
  }
  @Get('run-monthly-dues')
  async runMonthlyDues() {
    await this.scheduleService.createRecurringMonthlyDues();
    return sendResponse('Monthly dues job triggered');
  }

  @Get('test-host-billing/:hostId')
  async testHostBilling(@Param('hostId') hostId: string) {
    const result = await this.scheduleService.testBillingForHost(hostId);
    return sendResponse('Test billing complete', result);
  }
}
