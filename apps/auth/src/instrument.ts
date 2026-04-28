import * as Sentry from '@sentry/nestjs';

Sentry.init({
  dsn: 'https://59241383e02b8543d876204d9a052697@o4507428629905408.ingest.us.sentry.io/4507428643143680',
  sendDefaultPii: true,
});
