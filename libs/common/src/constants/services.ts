export const AUTH_SERVICE = 'auth';
export const NOTIFICATIONS_SERVICE = 'notifications';
export const BOOKING_SERVICE = 'booking';
export const PROPERTY_SERVICE = 'property';
export const HOST_INTEREST_SERVICE = 'hostinterest';
export const CHANNEL_MANAGER_SERVICE_X = 'channelManagerX';
export const LMS_SERVICE = 'lms';
export const SECHEDULE_SERVICE = 'schedule';
export const TRAVEL_AGENT_SERVICE = 'travelAgent';
export const HOST_IT_YOURSELF = 'hostITYourself'
export const DEFAULT_FROM_USER_EMAIL = 'wecare@homeyhuts.com';

export const SWAGGER_DOC_END_POINT = '/docs';

export const APP_ROUTE_V1_PREFIX = 'auth/api/v1';
export const AUTH_ROUTE_PREFIX = '/auth/api';
export const DEFAULT_AUTH_API_VERSION = '1';

export const FILES_ROUTE_V1_PREFIX = 'files/api/v1';
export const FILES_ROUTE_PREFIX = '/files/api';
export const DEFAULT_FILES_API_VERSION = '1';

export const CAMPAIGN_ROUTE_V1_PREFIX = 'campaign/api/v1';
export const CAMPAIGN_ROUTE_PREFIX = '/campaign/api';
export const DEFAULT_COMPAIGN_API_VERSION = '1';

export const PROPERTY_ROUTE_V1_PREFIX = 'property/api/v1';
export const PROPERTY_ROUTE_PREFIX = '/property/api';
export const DEFAULT_PROPERTY_API_VERSION = '1';

export const CMS_ROUTE_V1_PREFIX = 'cms/api/v1';
export const CMS_ROUTE_PREFIX = '/cms/api';
export const DEFAULT_CMS_API_VERSION = '1';

export const BOOKING_ROUTE_V1_PREFIX = 'booking/api/v1';
export const BOOKING_ROUTE_PREFIX = '/booking/api';
export const DEFAULT_BOOKING_API_VERSION = '1';

export const LMS_ROUTE_V1_PREFIX = 'lms/api/v1';
export const LMS_ROUTE_PREFIX = '/lms/api';
export const DEFAULT_LMS_API_VERSION = '1';

export const NOTIFICATIONS_ROUTE_V1_PREFIX = 'notifications/api/v1';
export const NOTIFICATIONS_ROUTE_PREFIX = '/notifications/api';
export const DEFAULT_NOTIFICATIONS_API_VERSION = '1';

export const CHANNEL_MANAGER_ROUTE_V1_PREFIX = 'channel-manager/api/v1';
export const CHANNEL_MANAGER_ROUTE_PREFIX = '/channel-manager/api/';
export const DEFAULT_CHANNEL_MANAGER_API_VERSION = '1';

export const CHANNEL_MANAGER_NEW_ROUTE_V1_PREFIX = 'channel-manager-new/api/v1';
export const CHANNEL_MANAGER_NEW_ROUTE_PREFIX = '/channel-manager-new/api/';
export const DEFAULT_CHANNEL_MANAGER_NEW_API_VERSION = '1';

export const CHANNEL_MANAGER_X_ROUTE_V1_PREFIX = 'channel-manager-x/api/v1';
export const CHANNEL_MANAGER_X_ROUTE_PREFIX = '/channel-manager-x/api/';
export const DEFAULT_CHANNEL_MANAGER_X_API_VERSION = '1';

export const HOST_IT_YOURSELF_ROUTE_V1_PREFIX = 'host-it-yourself/api/v1';
export const HOST_IT_YOURSELF_ROUTE_PREFIX = '/host-it-yourself/api/';
export const DEFAULT_HOST_IT_YOURSELF_API_VERSION = '1';

export const SCHEDULE_ROUTE_V1_PREFIX = 'schedule/api/v1';
export const SCHEDULE_ROUTE_PREFIX = '/schedule/api';
export const DEFAULT_SCHEDULE_API_VERSION = '1';

export const TRAVEL_AGENT_ROUTE_V1_PREFIX = 'travel-agent/api/v1';
export const TRAVEL_AGENT_ROUTE_PREFIX = '/travel-agent/api';
export const DEFAULT_TRAVEL_AGENT_API_VERSION = '1';

export enum ENUM_APP_ENVIRONMENT {
  PRODUCTION = 'production',
  UAT = 'uat',
  DEVELOPMENT = 'development',
  STAGE = 'stage',
}

export enum PASSWORD_KEY {
  ITERATIONS = 10000,
  keyLength = 64,
  hashAlgorithm = 'sha512',
  salt = 'homeyyash',
}

export enum PdfType {
  BOOKINGRECEIPT = 'booking-receipt',
  CANCELRECEIPT = 'cancel-receipt',
  HOSTVOUCHERREGISTER = 'host-voucher-reg',
  HOSTVOUCHERNONREGISTER = 'host-voucher-NonReg',
  BOOKINGGYESTINVOICES = 'booking-invoices',
  BOOKINGRECEIPTGUEST = 'booking-Request',
  BOOKINGREQUESTCANCELRECEIPT = 'booking-request-cancel-recipts',
}

export enum BookingStatus {
  CREATED = 'created',
  SUCCESS = 'success',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  BDC_REMOVED = 'BDC-Removed',
}

export enum BookingType {
  REQUESTED_BOOKING = 'REQUESTED_BOOKING',
  HH_BOOKING = 'HH_BOOKING',
  CHANNEL_BOOKING = 'CHANNEL_BOOKING',
  AI_BOOKING = 'AI_BOOKING',
}

export enum SubscriptionStatus {
  CREATED = 'created',
  SUCCESS = 'success',
  FAILED = 'failed',
}

export enum PreferredLanguages {
  ENGLISH = 'english',
  HINDI = 'hindi',
}

export enum PaymentStatus {
  SUCCESS = 'success',
  FAILED = 'failed',
  REFUND = 'refund',
}

export enum RefundStatus {
  PROCESSED = 'processed',
  FAILED = 'failed',
}

export enum PaymentType {
  RAZORPAY = 'razorpay',
  ADMIN = 'admin',
}

export enum BookedVia {
  CHATBOT = 'chatbot',
  WEBPLATFORM = 'webplatform',
  HHDIRECT = 'hhdirect',
}

export enum OtherOTASource {
  AIRBNB = 'airbnb',
  BOOKINGCOM = 'bookingcom',
  MAKEMYTRIP = 'makemytrip',
  AGODA = 'agoda',
  GOIBIBO = 'goibibo',
  OTHEROTA = 'otherOTA',
}

export enum PaymentLinkStatus {
  CREATED = 'created',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  PAID = 'paid',
  ISSUED = 'issued',
}

export enum PropertyUserAgrmentType {
  GOA = 'goa',
  OTHERSTATE = 'otherState',
}

export enum TravelAgentApprovalStatus {
  INITIATED = 'INITIATED',
  APPROVED = 'APPROVED',
  DECLINED = 'DECLINED',
  PENDING = 'PENDING',
}

export const Featured = {
  name: 'Featured',
  code: 'featured',
  image: 'https://homeyhuts-prod-assets.s3.ap-south-1.amazonaws.com/home-page-icons/Rough+(3)/Home-icon+1.png',
  description: 'This is the featured property.',
};

export enum PlanTypes {
  HH_MANAGED = 'HH_MANAGED',
  SUBCRIPTION = 'SUBSCRIPTION',
  PAY_PER_BOOKING = 'PAY_PER_BOOKING',
}

export enum SubscriptionTenureType {
  DAYS = 'DAYS',
  MONTHLY = 'MONTHLY',
  YEARLY = 'YEARLY',
}

export enum RazorpaySubscriptionStatus {
  CREATED = 'subscription.created',
  AUTHENTICATED = 'subscription.authenticated',
  ACTIVATED = 'subscription.activated',
  CHARGED = 'subscription.charged',
  COMPLETED = 'subscription.completed',
  UPDATED = 'subscription.updated',
  PENDING = 'subscription.pending',
  HALTED = 'subscription.halted',
  CANCELLED = 'subscription.cancelled',
  PAUSED = 'subscription.paused',
  RESUMED = 'subscription.resumed',
  TRIAL = 'subscription.trial',
}

export enum RazorpaySubscriptionPaymentStatus {
  CREATED = 'created',
  AUTHORIZED = 'authorized',
  CAPTURED = 'captured',
  FAILED = 'failed',
  DOWNTIME_STARTED = 'downtime.started',
  DOWNTIME_RESOLVED = 'downtime.resolved',
  DOWNTIME_UPDATED = 'downtime.updated'
}

export enum DueTypes {
  PLAN_DUE = 'PLAN_DUE',
  SUBSCRIPTION_DUE = 'SUBSCRIPTION_DUE',
  CHANNEL_MANAGER_DUE = 'CHANNEL_MANAGER_DUE',
  CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE = 'CHANNEL_MANAGER_AND_SUBSCRIPTION_DUE',
  TRIAL_DUE = 'TRIAL_DUE',
}

export enum DueStatus {
  CREATED = 'CREATED',
  PENDING = 'PENDING',
  PAID = 'PAID',
  OVERDUE = 'OVERDUE',
  READY_TO_DISCONNECT = 'READY_TO_DISCONNECT',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
  FREE_TRIAL = 'FREE_TRIAL',
}

// Trial Period Configuration Constants
export const TRIAL_PERIOD_DAYS = 30; // Default trial period duration in days
export const TRIAL_AUTO_SUBSCRIPTION_DAYS_BEFORE = 2; // Days before trial ends to create subscription
export const TRIAL_GRACE_PERIOD_DAYS = 3; // Grace period after trial ends


export enum PropertySettingsCode {
  INSTANT_DISCOUNT = 'instantDiscount',
  EXTRA_GUEST_FEE = 'extraGuestFee',
  WEEKLY_DISCOUNT = 'weeklyDiscount',
  MONTHLY_DISCOUNT = 'monthlyDiscount',
  MORE_THAN_MONTH_DISCOUNT = 'moreThanMonthDiscount',
  MINIMUM_NIGHT_STAY = 'minimumNightStay',
  MAXIMUM_NIGHT_STAY = 'maximumNightStay',
  ADVANCE_BOOKING_LENGTH = 'advanceBookingLength',
  STANDARD_CANCELLATION_POLICY = 'standardCancellationPolicy',
  LONG_TERM_CANCELLATION_POLICY = 'longTermCancellationPolicy',
  HOUSE_RULES = 'houseRules',
  ABOUT_YOUR_HOME = 'aboutYourHome',
  ADDITIONAL_HOUSE_RULES = 'additionalHouseRules',
  GUEST_ALLOWED = 'guestAllowed',
  BED_ROOM = 'bedRoom',
  BATH_ROOM = 'bathRoom',
  BED = 'bed',
  FEATURED = 'featured',
  MANAGED_SERVICE_TYPE = 'managedservicetype',
  COPY_EXISTING_PROPERTY = 'copyExitingProperty',
}