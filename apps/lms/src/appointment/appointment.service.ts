import { BadGatewayException, Injectable } from '@nestjs/common';
import { AppointmentRespository } from './appointment.repository';
import { ScheduleLinkService } from '../scheduleLink/scheduleLink.service';
import { CalendlyEventService } from '../calendlyEvent/calendlyEvent.service';
import { RescheduleService } from '../reschedule/reschedule.service';
import axios from 'axios';
import { AppointmentStatus, ICalendyWebhook } from '@app/common';
import { ObjectId } from 'mongodb';
import { Types } from 'mongoose';

@Injectable()
export class AppointmentService {
  constructor(
    private readonly appointmentRepository: AppointmentRespository,
    private readonly scheduleLinkService: ScheduleLinkService,
    private readonly calendlyEventService: CalendlyEventService,
    private readonly rescheduleService: RescheduleService,
  ) {}

  async createScheduleLink(userId: Types.ObjectId, lang: 'en' | 'hi') {
    const axiosConfig = { headers: { Authorization: `Bearer ${process.env.CALENDLY_TOKEN}` } };
    const data = await this.scheduleLinkService.findByUserId(userId, lang);

    if (!!data) {
      return data;
    }

    const scheduleLink = await axios.post(
      'https://api.calendly.com/scheduling_links',
      {
        max_event_count: 1,
        owner:
          lang === 'hi' ? process.env.CALENDLY_EVENT_HINDI : process.env.CALENDLY_EVENT_ENGLISH,
        owner_type: 'EventType',
      },
      axiosConfig,
    );

    if (!scheduleLink) throw new BadGatewayException('Unable to create calendly appointment link');

    const linkDetails = await this.scheduleLinkService.create({
      userId,
      bookingUrl: `${scheduleLink?.data?.resource?.booking_url}?utm_content=${userId}`,
      language: lang,
    });

    return linkDetails;
  }

  async listenCalendlyWebhookEvent(data: ICalendyWebhook) {
    const payload = data?.payload;
    const userId = new ObjectId(payload?.tracking.utm_content);

    if (data.event === 'invitee.created') {
      if (payload.old_invitee) {
        // Rescheduled

        const appointment = await this.appointmentRepository.findOneAndUpdate(
          { eventUri: payload.old_invitee },
          {
            eventUri: payload.uri,
            start_time: payload.scheduled_event.start_time,
            end_time: payload.scheduled_event.end_time,
            appointmentStatus: AppointmentStatus.RESCHEDULED,
            cancelUrl: payload.cancel_url,
            rescheduleUrl: payload.reschedule_url,
          },
        );

        await this.rescheduleService.updateToTime({
          appointmentId: appointment?._id,
          to: {
            start_time: payload.scheduled_event.start_time,
            end_time: payload.scheduled_event.end_time,
          },
        });

        await this.calendlyEventService.create({ appointmentId: appointment?._id, data });
      } else {
        // New
        const appointment = await this.appointmentRepository.create({
          userId,
          eventUri: payload.uri,
          start_time: payload.scheduled_event.start_time,
          end_time: payload.scheduled_event.end_time,
          appointmentStatus: AppointmentStatus.CREATED,
          cancelUrl: payload.cancel_url,
          rescheduleUrl: payload.reschedule_url,
          eventDetails: {
            host: payload?.scheduled_event?.event_memberships?.map((el) => ({
              email: el.user_email,
              name: el.user_name,
            })),
            name: payload.scheduled_event?.name,
            user: { name: payload.name, email: payload.email },
          },
        });

        const language = {
          [process.env.CALENDLY_EVENT_ENGLISH]: 'en',
          [process.env.CALENDLY_EVENT_HINDI]: 'hi',
        }[payload.scheduled_event.event_type];

        await this.scheduleLinkService.updateAsUsed(userId, appointment._id, language);

        await this.calendlyEventService.create({ appointmentId: appointment._id, data });
      }
    }

    if (data.event === 'invitee.canceled') {
      if (payload.rescheduled) {
        const appointment = await this.appointmentRepository.findOne({
          eventUri: payload.uri,
        });

        await this.rescheduleService.createNew({
          appointmentId: appointment?._id,
          from: {
            start_time: payload.scheduled_event.start_time,
            end_time: payload.scheduled_event.end_time,
          },
          reason: payload.cancellation.reason,
        });

        await this.calendlyEventService.create({ appointmentId: appointment._id, data });
      } else {
        const appointment = await this.appointmentRepository.findOne({ eventUri: payload.uri });

        await this.appointmentRepository.findOneAndUpdate(
          { _id: appointment?._id },
          {
            appointmentStatus: AppointmentStatus.CANCELLED,
            cancellationDetails: payload.cancellation,
          },
        );

        await this.calendlyEventService.create({ appointmentId: appointment._id, data });
      }
    }

    return 'Done';
  }

  async getAllApointments(userId: Types.ObjectId) {
    const data = await this.appointmentRepository.find({ userId: new ObjectId(userId) });
    const alteredData = data?.map((el) => {
      const appointmentStatus =
        el.appointmentStatus === 'cancelled'
          ? 'cancelled'
          : new Date() > el.end_time
            ? 'completed'
            : new Date() < el.start_time
              ? 'upcoming'
              : 'ongoing';

      return { ...el, appointmentStatus };
    });

    return alteredData;
  }
}
