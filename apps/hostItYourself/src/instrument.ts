import * as Sentry from '@sentry/nestjs';

Sentry.init({
  dsn: 'https://b84fcf0bdc3546f3eb1f388606c092b5@o4507428629905408.ingest.us.sentry.io/4509538761965568',
  sendDefaultPii: true,
});
