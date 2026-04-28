import * as Sentry from '@sentry/nestjs';

Sentry.init({
  dsn: 'https://250aefa6cfd84fbe75f2848e87f7bcd6@o4507428629905408.ingest.us.sentry.io/4509538685026304',
  sendDefaultPii: true,
});
