import * as Sentry from '@sentry/nestjs';

Sentry.init({
  dsn: 'https://b80d88010f4ff303732e3ebceae30394@o4507428629905408.ingest.us.sentry.io/4507428663001088',
  sendDefaultPii: true,
});
