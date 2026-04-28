import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  MONGODB_URI: Joi.string().required(),
  MONGODB_HOST_IT_YOURSELF_URI: Joi.string().required(),
  MONGODB_CHANNELMANAGER_X_URI: Joi.string().required(),
  MONGODB_TRAVEL_AGENT_URI: Joi.string().required(),
  MONGODB_CHANNELMANAGER_NEW_URI: Joi.string().required(),
  HTTP_PORT: Joi.number().required(),
  TCP_PORT: Joi.number().required(),
  TCP_HOST: Joi.string().required(),
  AUTH_TCP_PORT: Joi.number().required(),
  AUTH_TCP_HOST: Joi.string().required(),
  NOTIFICATION_TCP_HOST: Joi.string().required(),
  NOTIFICATION_TCP_PORT: Joi.number().required(),
  PROPERTY_TCP_PORT: Joi.number().required(),
  PROPERTY_TCP_HOST: Joi.string().required(),
  REDIS_URI: Joi.string().required(),
  ENABLE_CANCEL_BOOKING_REFUND: Joi.boolean().required(),
  CHANNEL_MANAGER_X_TCP_HOST: Joi.string().required(),
  CHANNEL_MANAGER_X_TCP_PORT: Joi.number().required(),

  // Analytics (optional — services degrade gracefully when not set)
  META_PIXEL_ID: Joi.string().optional().default(''),
  META_CAPI_ACCESS_TOKEN: Joi.string().optional().default(''),
  META_TEST_EVENT_CODE: Joi.string().optional().allow('').default(''),
  GA4_MEASUREMENT_ID: Joi.string().optional().default(''),
  GA4_API_SECRET: Joi.string().optional().default(''),
  GA4_MP_DEBUG: Joi.string().optional().default('false'),
  RAZORPAY_WEBHOOK_SECRET: Joi.string().optional().default(''),
});
