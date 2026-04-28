import {
  IsString,
  IsOptional,
  IsObject,
  IsNumber,
  IsIn,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UserDataDto {
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() first_name?: string;
  @IsOptional() @IsString() last_name?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() zip?: string;
  @IsOptional() @IsString() external_id?: string;
  @IsOptional() @IsString() client_user_agent?: string;
  @IsOptional() @IsString() fbp?: string;
  @IsOptional() @IsString() fbc?: string;
  @IsOptional() @IsString() gclid?: string;
}

const ALLOWED_EVENTS = [
  // Meta standard events
  'Purchase',
  'Subscribe',
  'StartTrial',
  'Lead',
  'CompleteRegistration',
  'ViewContent',
  'InitiateCheckout',
  'AddPaymentInfo',
  'AddToWishlist',
  'AddToCart',
  'Search',
  'PageView',
  'Schedule',
  // Custom events
  'SubscriptionCompleted',
  'SubscriptionCancelled',
  'CMSubscriptionPaymentFailed',
  'PaymentFailed',
  'BookingCancelled',
  'SubmitHostingLead',
  'HostRegistrationStarted',
  'GuestDetailsSubmitted',
  'AbandonCheckout',
  'HostDirectBooking',
  'ManagedServicePageView',
  // GA4-format event names (lowercase)
  'purchase',
  'subscribe',
  'generate_lead',
  'sign_up',
  'view_item',
  'begin_checkout',
  'add_payment_info',
  // CM subscription events
  'cm_trial_started',
  'cm_subscription_purchase',
  'cm_subscription_payment_failed',
  'cm_payment_retry_pending',
  'activate_channel_manager',
  'submit_subscription_form',
] as const;

export class AnalyticsEventDto {
  @IsString()
  @IsIn(ALLOWED_EVENTS, {
    message: `event_name must be one of: ${ALLOWED_EVENTS.join(', ')}`,
  })
  event_name: string;

  @IsString()
  event_id: string;

  @IsNumber()
  event_time: number;

  @IsOptional()
  @IsString()
  event_source_url?: string;

  @IsString()
  @IsIn(['website'])
  action_source: 'website';

  @IsOptional()
  @IsObject()
  params?: Record<string, unknown>;

  @IsOptional()
  @ValidateNested()
  @Type(() => UserDataDto)
  user_data?: UserDataDto;

  @IsOptional()
  @IsString()
  ga4_client_id?: string;

  @IsOptional()
  @IsString()
  ga4_session_id?: string;
}
