import { CronExpression } from '@nestjs/schedule';
export const campainRegistrationDefaultOtp = '1234';
export const numberOfDays = '5-7';

export const standardCancellationPolicy = 'scp_moderatePolicy';
export const longTermCancellationPolicy = 'lcp_moderatePolicy';

export const travelAgentCode = 'travelAgent';

export const SMSConfig = {
  url: 'http://control.yourbulksms.com/api/sendhttp.php',
  route: '2',
  AUTH_KEY: '363854534e455739313682',
  SENDER: 'HOMEYH',
  TEMPLATEID: '1707169458504107319',
  countryCode: '0',
  mobileVerification: (otp) => `Dear Customer,
  Your Mobile Verification Code is ${otp}. Please verify your mobile number for the HOMEYHUTS APP. Thanks and Regards, HOMEYHUTS`,
  loginVerification: (otp) =>
    `Dear Customer, Please use OTP ${otp} to log in to your HOMEYHUTS App. This OTP is valid for 15 minutes. Thanks and Regards, HOMEYHUTS`,
};

export const emailTemplates = {
  hostInterestPageWelcomeEmail: {
    name: 'host-interest-page-welcome-email.hbs',
    subject:
      'Welcome to the Homeyhuts Exclusive VIP Host Club - Revolutionizing Homestays in India',
  },

  hostInterestPageAdminEmail: {
    name: 'homeyhuts-vip-list-submission-notification-email.hbs',
    subject: `New VIP Host Alert! just joined the VIP List!`,
  },

  contactUsAdminEmail: {
    name: 'contact-us-admin-email.hbs',
    subject: `New Contact from HomeyHuts VIP Host`,
  },

  welcomeUserEmail: {
    name: 'thank-you-for-joining-homeyhuts-community.hbs',
    subject: 'Welcome to Homeyhuts!',
  },

  forgotPassword: {
    name: 'reset-your-homeyhuts-password.hbs',
    subject: 'Reset Your HomeyHuts Password',
  },

  verifyEmail: {
    name: 'verify-your-email-address.hbs',
    subject: 'Verify Your Email Address',
  },

  verifyNewEmail: {
    name: 'verify-your-new-email-address.hbs',
    subject: 'Verify Your New Email Address',
  },

  newPropertyListing: {
    name: 'your-property-listing-submission-confirmed.hbs',
    subject: 'Your Property Listing Submission Confirmed',
  },

  propertyConfirmend: {
    name: 'congratulations-your-new-property-listing-is-livee.hbs',
    subject: 'Congratulations! Your New Property Listing is Live',
  },

  instanceBooking: {
    name: 'instant-booking-preference-confirmed.hbs',
    subject: 'Instant Booking Preference Confirmed',
  },

  deactivationConfirmation: {
    name: 'deactivation-confirmation.hbs',
    subject: 'Deactivation Confirmation',
  },

  deactivationPropertyListing: {
    name: 'deactivation-of-your-property-listing.hbs',
    subject: 'Deactivation of Your Property Listing',
  },

  deactivationRequestConfirmation: {
    name: 'deactivation-request-confirmation.hbs',
    subject: 'Deactivation Request Confirmation',
  },

  expertHelp: {
    name: 'expert-help-request-confirmed.hbs',
    subject: 'Expert Help Request Confirmed',
  },

  requestAddtionalInfo: {
    name: 'request-for-additional-information-property-verification-process.hbs',
    subject: 'Request for Additional Information - Property Verification Process',
  },

  declineProperty: {
    name: 'property-listing-declined-action-required.hbs',
    subject: 'Property Listing Declined - Action Required',
  },

  addNewUser: {
    name: 'add-new-user.hbs',
    subject: 'Welcome to Homeyhuts - Your Host Account is Ready!',
  },

  changePassword: {
    name: 'change-password.hbs',
    subject: 'Password Update Confirmation',
  },

  bookingConfirmation: {
    name: 'new-Booking-Confirmation.hbs',
    subject: 'New Booking Confirmation',
  },

  guestReview: {
    name: 'email-Guests-Property-Rating-Review.hbs',
    subject: 'Thank You for Sharing Your Experience!',
  },

  bookingReminderGuest: {
    name: 'new-Booking-Confirmation-reminder.hbs',
    subject: 'Reminder: Your Upcoming Stay',
  },

  cancelBookingGuest: {
    name: 'booking-Cancellation-Confirmation.hbs',
    subject: 'Booking Cancellation Confirmation',
  },

  cancelBookingHHHost: {
    name: 'booking-Cancellation-Confirmation-host.hbs',
    subject: 'Cancellation Confirmation for Booking',
  },

  bookingCancelOtp: {
    name: 'booking-cancel-otp.hbs',
    subject: 'OTP for booking cancellation',
  },

  bookingConfirmationGuest: {
    name: 'booking-Confirmation--Payment-Receipt.hbs',
    subject: 'Booking Confirmation and Payment Receipt for Your Stay',
  },
  bookingStayGuest: {
    name: 'booking-stay.hbs',
    subject: 'Your Stay Details and Check-in Instructions for',
  },

  bookingConfirmationHost: {
    name: 'booking-confirmation-hhost-ownwe.hbs',
    subject: 'New Booking Confirmation for',
  },

  adminDeactivateUserAccount: {
    name: 'admin-Deactivate-User-Account.hbs',
    subject: 'Important: Your HomeyHuts Account Has Been Deactivated',
  },

  adminReactivateUserAccount: {
    name: 'admin-Reactivate-User-Account.hbs',
    subject: 'Your HomeyHuts Account Has Been Reactivated',
  },

  boostProSubscriptionEmailToUser: {
    name: 'boost-pro-subscription-email-to-user.hbs',
    subject: 'Thank You for Subscribing to Homeyhuts Boost Pro! ',
  },

  boostProSubscriptionEmailToAdmin: {
    name: 'boost-pro-subscription-email-to-admin.hbs',
    subject: 'New Subscription - Homeyhuts Boost Pro!',
  },

  propertyBecamePatner: {
    name: 'get-your-property-listed.hbs',
    subject: 'Thank You for Your Interest in Listing Your Property with Homeyhuts!',
  },
  propertyBecamePatnerAdmin: {
    name: 'email-to-homeyhuts-admin-team-new-property-listing-request.hbs',
    subject: 'New Property Listing Request',
  },
  deactivateUserAccount: {
    name: 'email-template-for-notifying-a-user-that-their-account-has-been-deactivated-by.hbs',
    subject: 'We are Sorry to See You Go!',
  },
  loginOtpEmail: {
    name: 'login-email-otp.hbs',
    subject: 'Your Homeyhuts OTP for Email Login',
  },
  signupOtpEmail: {
    name: 'signup-email-otp.hbs',
    subject: 'Your Homeyhuts OTP for Email Signup',
  },
  propertyPaterEmail: {
    name: 'get-became-patner-property.hbs',
    subject: 'Thank You for Your Interest in Partnering with Homeyhuts!',
  },
  propertyBeacmePatnerAdmin: {
    name: 'email-admin-partner-with-homeyhuts.hbs',
    subject: 'New Partner Application Received - Action Required',
  },
  userAccountVerifications: {
    name: 'account-verification-approved-verified.hbs',
    subject: 'Congratulations! Your HomeyHuts Account Is Now Verified',
  },
  userAccountDecline: {
    name: 'account-verification-declined-with-reason.hbs',
    subject: 'Action Required: Account Verification Update',
  },
  userDocumentVerifications: {
    name: 'thank-you-for-initiating-account-verification.hbs',
    subject: 'Thank You for Initiating Account Verification',
  },
  userDocumentVerfifcationAdmin: {
    name: 'email-template-to-homeyhuts-admin-team.hbs',
    subject: ' User Account Verification Submitted',
  },
  adminCreateAccount: {
    name: '181-your-homeyhuts-account-has-been-created.hbs',
    subject: 'Your Homeyhuts Account Has Been Created!',
  },
  roleChangeUser: {
    name: 'homeyhuts-user-role-has-been-updated.hbs',
    subject: 'Your Homeyhuts Role Has Been Updated!',
  },
  adminCreateAccountAdmin: {
    name: '14-your-account-has-been-created.hbs',
    subject: 'Your Account Has Been Created',
  },
  userAccountDeactivate: {
    name: 'taking-a-break-from-homeyhuts.hbs',
    subject: 'Taking a Break from Homeyhuts?',
  },
  adminPropertySubmission: {
    name: 'admin-property-submission.hbs',
    subject: 'New Property Listing Submission Notification',
  },
  trialEndingReminder: {
    name: 'trial-ending-reminder.hbs',
    subject: 'Your Homeyhuts Trial Period Ends Soon - Complete Payment to Continue',
  },
  trialOverdueReminder: {
    name: 'trial-overdue-reminder.hbs',
    subject: 'Action Required: Your Homeyhuts Channel Manager Subscription Payment is Overdue',
  },
};

export const propertyMasterSettingIDS = {
  propertyMasterSettingId: '65e693233468476498104534',
  propertyMasterSettingsBedRoomId: '65439ae7de1fa5a5688dd287',
};

export const pdfTemplate = {
  bookingReceipt: 'booking-receipt.hbs',
  bookingCancelRecipt: 'booking-cancel-receipt.hbs',
  bookingCustomCancelReceipt: 'booking-custom-cancel-receipt.hbs',
  propertyUserAgreementGOA: 'property-user-agreement-goa-receipt.hbs',
  propertyUserAgreementReceipt: 'property-user-agreement-other-receipt.hbs',
  bookingHostVoucherRegister: 'booking-host-voucherRegister.hbs',
  bookingHostVoucherNonRegister: 'booking-host-NonRegVoucher.hbs',
  bookingGuestInvoices: 'booking-guest-Invoices.hbs',
  subscriptionInvoice: 'subscription-invoice.hbs',
  subscriptionReceipt: 'subscription-receipt.hbs',
  subscriptionAndChannelManagerInvoice: 'subscriptionAndChannelManager-invoices.hbs',
  subscriptionAndChannelManagerReceipt: 'subscriptipnAndChannelManager-receipts.hbs',
  channelManagerInvoice: 'channel-Manager-Invoices.hbs',
  channelManagerReceipt: 'channelManager-receipt.hbs',
  bookingRequestReceipt: 'booking-Request.hbs',
  bookingRequestCancelReceipt: 'booking-request-cancel-recipts.hbs',
  bookingManualInvoice: 'booking-manual-invoice.hbs'
};

export const AadharVerificationConfig = {
  url: 'https://kyc-api.surepass.io/',
  Token: process.env.SUREPASS_API_TOKEN || '<SUREPASS_API_TOKEN>',
};

export const whatsappTemplates = {
  whatAppConfig: {
    phone_Id: process.env.WHATSAPP_PHONE_ID || '<WHATSAPP_PHONE_ID>',
    auth_token: process.env.WHATSAPP_ACCESS_TOKEN || '<WHATSAPP_ACCESS_TOKEN>',
  },
  language: 'en_US',
  messaging_product: 'whatsapp',
  type: 'template',

  newGuestUserSignup: {
    templateName: 'welcome_template_homey',
  },

  userStayDetails: {
    templateName: 'booking_stay_detaiils_homey',
  },

  hostStayDetails: {
    templateName: 'owner_bookings',
  },

  bookingCommission: {
    templateName: 'guest_booking_template',
  },
  booking_cancalation: {
    templateName: 'booking_cancelation_guest',
  },
  change_phone: {
    templateName: 'change_phone_homey',
  },
  admin_create: {
    templateName: 'admin_create_user_homey',
  },
  review_Rimender: {
    templateName: 'review_reminder_to_guest_homey',
  },
  admin_cancel_booking: {
    templateName: 'booking_cancelation_to_admin1',
  },
  admin_property_booking: {
    templateName: 'admin_booking_notifications',
  },
  other_OTA_booking: {
    templateName: 'other_booking_ota',
  },
  payout_owner: {
    templateName: 'payout_notifications_homeyhuts',
  },
  other_ota_payout_owner: {
    templateName: 'other_ota_payout_notifications',
  },
  travel_agent_from: {
    templateName: 'travel_agent_from',
  },
  travel_agent_approved: {
    templateName: 'travel_agent_approved',
  },
  booking_request: {
    templateName: 'booking_request_guest',
  },
  booking_request_hhhost: {
    templateName: 'booking_request_hhhost',
  },
  booking_request_approved_guest: {
    templateName: 'booking_request_approved_guest',
  },
  booking_request_approved_hhhost: {
    templateName: 'booking_request_approved_hhhost',
  },
  booking_request_declined_guest: {
    templateName: 'bookings_request_declined_guest',
  },
  booking_request_declined_hhhost_admin: {
    templateName: 'booking_request_declined_hhhost_admin',
  },
  booking_request_expired: {
    templateName: 'booking_request_expired',
  },
  booking_request_reminder: {
    templateName: 'booking_request_reminder',
  },
  account_Verification: {
    templateName: 'account_verification',
  },
  approved_subscription_based: {
    templateName: 'approved_subscription_plan',
  },
  subscription_payment_complate: {
    templateName: 'payment_complate_subscription',
  },
  host_due_reminder: {
    templateName: 'host_due_reminder',
  },
  manualDirectBookingGuest: {
    templateName: 'manual_direct_booking_guest',
  },
  manualDirectBookingHost: {
    templateName: 'manual_direct_booking_host',
  },
  // New templates for manual booking with conditional GST
  manualBookingWithGstToGuest: {
    templateName: 'booking_manual_with_gst_to_guests',
  },
  manualBookingToGuest: {
    templateName: 'manual_booking_guest_us',
  },
  manualBookingToHost: {
    templateName: 'booking_manual_to_host',
  },
  directSubscriptionBookingGuest: {
    templateName: 'direct_booking_guest',
  },
  otp_send_user: {
    templateName: 'otp_temaplate_user ',
  },
  trial_ending_reminder: {
    templateName: 'trial_ending_reminder',
  },
  trial_overdue_reminder: {
    templateName: 'trial_overdue_reminder',
  },
  booking_failure_alert: {
    templateName: 'booking_failure_alert',
  },
};

export enum CrontEventType {
  NOTIFICATION_SERVICE_SYNC = 'sync.notification.service',
  PROPERTY_SERVICE_SYNC = 'sync.property.service',
  BOOKING_SERVICE_SYNC = 'sync.booking.service',
}

export const travelAgentRoleId = {
  _id: '677e29dabbd439779e987b7d',
};

export const guestRoleId = {
  _id: '65003fe0022e9e6905b98a74',
};

export const cronJobList = [
  {
    jobName: CrontEventType.NOTIFICATION_SERVICE_SYNC,
    cron: CronExpression.EVERY_30_SECONDS, // Run every 30 seconds
    enable: true,
  },
];

export const mobileTestingEmail = {
  email: 'keshav@homeyhuts.com',
};

export const UPIAutoPayLimit = 199900;
export const UPIAutoPayExpireAt = 1759059715;
export const UPIAutoPayFrequency = 'monthly';
export const UPIAutoPayPaymentMethod = 'upi';
