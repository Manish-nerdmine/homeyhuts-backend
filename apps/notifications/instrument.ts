import * as Sentry from '@sentry/nestjs';

Sentry.init({
  dsn: 'https://f5d12797da138e71413c4b05e1315bfb@o4507428629905408.ingest.us.sentry.io/4507428692885504',
  sendDefaultPii: true,
});
