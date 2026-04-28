import { Injectable, Inject } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  HostPlanSettingRepository,
  HostDueRepository,
  UPIAutoPayFrequency,
} from '@app/common';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';

@Injectable()
export class HostItYourselfRecurringService {
  constructor(
    @Inject('HostItYourselfRepositories')
    private readonly repositories: {
      hostPlanSettingRepository: HostPlanSettingRepository;
      hostDueRepository: HostDueRepository;
    },
    private readonly razorpayService: RazorpayService,
  ) { }

  async processRecurringBilling(hostPlanSettingId: Types.ObjectId) {
    try {
      // Get the host plan setting
      const hostPlanSetting = await this.repositories.hostPlanSettingRepository.getHostPlanSettingById(hostPlanSettingId);

      if (!hostPlanSetting || !hostPlanSetting.razorpayCustomer) {
        throw new Error('Host plan setting or customer not found');
      }

      if (hostPlanSetting.isAutoPayEnabled === false) {
        console.log(`Autopay disabled for host plan setting: ${hostPlanSettingId}`);
        return {
          success: false,
          status: 'skipped',
          message: 'Autopay disabled for this user.',
        };
      }

      const { customerId } = hostPlanSetting.razorpayCustomer;

      if (!customerId) {
        throw new Error('Customer ID not found');
      }

      // Get the latest due for this host plan setting
      const hostDueList = await this.repositories.hostDueRepository.getLatestHostDue(hostPlanSettingId);
      const hostDue = hostDueList?.[0]; // Get the most recent one overall

      if (!hostDue) {
        throw new Error('No due found for this host plan setting');
      }

      // Calculate the full amount (not promotional ₹1)
      const fullAmount = Number(hostDue.amount);

      // Create order for the full amount with UPI notification
      const receipt = `Receipt_${hostDue._id}_${Date.now()}`;
      const paymentAfter = Math.floor(Date.now() / 1000) + 300; // 5 minutes from now

      const order = await this.razorpayService.createOrderWithToken(
        fullAmount,
        'INR',
        customerId,
        'upi',
        fullAmount,
        paymentAfter,
        'monthly',
        receipt,
        {
          hostPlanSettingId: hostPlanSettingId.toString(),
          hostDueId: hostDue._id.toString(),
          billingCycle: 'recurring',
          customerId,
          receipt,
        }
      );

      await this.repositories.hostDueRepository.updateHostDue(
        hostDue._id,
        'PROCESSING',
        order.id,
        new Date(),
        { orderId: order.id, message: 'UPI autopay order created' },
        'processing',
      );

      return {
        success: true,
        orderId: order.id,
        amount: fullAmount,
        status: 'processing',
        message: 'UPI autopay order created successfully. Payment will be processed automatically.',
      };
    } catch (error) {
      console.error('Recurring billing error:', error);
      throw error;
    }
  }

}
