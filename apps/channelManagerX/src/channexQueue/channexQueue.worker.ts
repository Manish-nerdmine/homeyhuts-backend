import { Injectable } from '@nestjs/common';
import Bottleneck from 'bottleneck';
import { ChannexSDKService } from '../channelManagerXSDK.service';
import { ChannexQueueService } from './channexQueue.service';

@Injectable()
export class ChannexQueueWorker {
  constructor(
    private readonly queueService: ChannexQueueService,
    private readonly channelManagerXSdk: ChannexSDKService,
  ) { }

  private availabiltylimiters = {};
  private rateLimiters = {};
  private availabilityQueue = new Map<string, Bottleneck>();
  private RateQueue = new Map<string, Bottleneck>();

  private geAvailabilityLimiter(propertyId: string) {
    if (!this.availabiltylimiters[propertyId]) {
      this.availabiltylimiters[propertyId] = new Bottleneck({
        minTime: 6000,
        maxConcurrent: 1,
      });
    }
    return this.availabiltylimiters[propertyId];
  }

  private geRateLimiter(propertyId: string) {
    if (!this.rateLimiters[propertyId]) {
      this.rateLimiters[propertyId] = new Bottleneck({
        minTime: 6000,
        maxConcurrent: 1,
      });
    }
    return this.rateLimiters[propertyId];
  }

  private async processAvailabilityBatch(propertyId: string) {

    const queue = await this.queueService.getAvailabilityQueue(propertyId);

    if (!queue.length) {
      return;
    }

    const payload = queue.map((q) => q.payload.values)?.flat();
    console.log("in channex payload:", payload);
    try {
      await this.channelManagerXSdk.createAvailability({ values: payload });
      await this.queueService.createQueueUpdate({
        propertyId: propertyId,
        type: 'availability',
        queueIds: queue.map((q) => q._id),
        error: null,
        isProcessed: true,
      });

      await this.queueService.updateQueueStatus(queue.map((q) => q._id));
    } catch (err) {
      await this.queueService.createQueueUpdate({
        propertyId: propertyId,
        type: 'availability',
        queueIds: queue.map((q) => q._id),
        error: err,
        isProcessed: false,
      });
    }

    this.availabilityQueue.delete(propertyId);

    return true;
  }

  private async processRateBatch(propertyId: string) {
    const queue = await this.queueService.getRateQueue(propertyId);
    console.log(`queueLength: ${queue?.length}`)
    if (!queue.length) {
      return;
    }
    const payload = queue.map((q) => q.payload.values)?.flat();
    console.log('queuePayload:', payload);
    try {
      const response = await this.channelManagerXSdk.createPricing({ values: payload });
      console.log('channex response:', response);
      await this.queueService.createQueueUpdate({
        propertyId: propertyId,
        type: 'rate',
        queueIds: queue.map((q) => q._id),
        error: null,
        isProcessed: true,
      });

      await this.queueService.updateQueueStatus(queue.map((q) => q._id));
    } catch (err) {
      console.error('Channex rate update error:', err);
      await this.queueService.createQueueUpdate({
        propertyId: propertyId,
        type: 'rate',
        queueIds: queue.map((q) => q._id),
        error: err,
        isProcessed: false,
      });
    }

    this.RateQueue.delete(propertyId);
    return true;
  }

  async updateChannexAvailability(propertyId: string, payload: any) {
    console.log("propertyId:", propertyId);
    console.log("payload:", payload);
    const q = await this.queueService.createQueue({ propertyId, payload, type: 'availability' });
    // console.log("queue:", q);
    let limiter = this.availabilityQueue.get(propertyId);
    console.log("limiter:", limiter);
    if (!limiter) {
      limiter = this.geAvailabilityLimiter(propertyId);
      console.log("limiter2:", limiter);
      this.availabilityQueue.set(propertyId, limiter);
      limiter.schedule(() => this.processAvailabilityBatch(propertyId));
    } else {
      limiter.schedule(() => this.processAvailabilityBatch(propertyId));
    }

    return true;
  }

  async updateChannexRate(propertyId: string, payload: any) {
    await this.queueService.createQueue({ propertyId, payload, type: 'rate' });
    console.log("propertyId:", propertyId);
    console.log("payload:", payload);
    let limiter = this.RateQueue.get(propertyId);
    console.log('limiter:', limiter);
    if (!limiter) {
      limiter = this.geRateLimiter(propertyId);
      this.RateQueue.set(propertyId, limiter);
      limiter.schedule(() => this.processRateBatch(propertyId));
    } else {
      limiter.schedule(() => this.processRateBatch(propertyId));
    }

    return true;
  }

  // private processQueue() {
  //   setInterval(async () => {
  //     const job = await this.queueService.getNextPendingJob();
  //     if (job) {
  //       await this.limiter.schedule(() => this.sendToChannex(job));
  //     }
  //   }, 2000); // check every 2s
  // }

  // private async sendToChannex(job: ChannexQueue) {
  //   try {
  //     await this.channelManagerXSdk.createAvailability(job.payload);
  //     await this.queueService.markJobAsDone(job._id.toString());
  //   } catch (err) {
  //     await this.queueService.markJobAsFailed(job._id.toString(), err.message);
  //   }
  // }
}
