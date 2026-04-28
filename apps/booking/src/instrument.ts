import * as Sentry from '@sentry/nestjs';

Sentry.init({
  dsn: 'https://fb17208f11811995546aca4525cd6ed5@o4507428629905408.ingest.us.sentry.io/4507428669423616',
  sendDefaultPii: true,
});
