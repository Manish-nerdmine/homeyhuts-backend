import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  MONGODB_URI: Joi.string().required(),
  MONGODB_HOST_IT_YOURSELF_URI: Joi.string().required(),
  MONGODB_CHANNELMANAGER_NEW_URI: Joi.string().required(),
  MONGODB_CHANNELMANAGER_X_URI: Joi.string().required(),
  MONGODB_TRAVEL_AGENT_URI: Joi.string().required(),
  TCP_PORT: Joi.number().required(),
  TCP_HOST: Joi.string().required(),
  HTTP_PORT: Joi.string().required(),
  AUTH_USER_EMAIL: Joi.string().required(),
  AUTH_USER_PASSWORD: Joi.string().required(),
});
