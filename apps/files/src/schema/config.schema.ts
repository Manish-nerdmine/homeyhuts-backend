import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  HTTP_PORT: Joi.number().required(),
  AWS_ACCESS_KEY_ID: Joi.string().required(),
  AWS_SECRET_ACCESS_KEY: Joi.string().required(),
  AWS_REGION: Joi.string().required(),
  AWS_BUCKET_NAME: Joi.string().required(),
});
