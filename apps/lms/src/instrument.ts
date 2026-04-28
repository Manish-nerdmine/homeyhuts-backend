import * as Sentry from '@sentry/nestjs';

Sentry.init({
  dsn: 'https://289353042aa3e379fc8be7688890febb@o4507428629905408.ingest.us.sentry.io/4509538588622848',
  sendDefaultPii: true,
});
