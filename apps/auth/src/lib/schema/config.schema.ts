import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  MONGODB_URI: Joi.string().required(),
  MONGODB_HOST_IT_YOURSELF_URI: Joi.string().required(),
  MONGODB_CHANNELMANAGER_NEW_URI: Joi.string().required(),
  MONGODB_CHANNELMANAGER_X_URI: Joi.string().required(),
  MONGODB_TRAVEL_AGENT_URI: Joi.string().required(),
  HTTP_PORT: Joi.number().required(),
  TCP_PORT: Joi.number().required(),
  TCP_HOST: Joi.string().required(),
  NOTIFICATION_TCP_HOST: Joi.string().required(),
  NOTIFICATION_TCP_PORT: Joi.number().required(),
  PROPERTY_TCP_HOST: Joi.string().required(),
  PROPERTY_TCP_PORT: Joi.number().required(),
  REDIS_URI: Joi.string().required(),
  DEFAULT_OTP: Joi.string(),
});
