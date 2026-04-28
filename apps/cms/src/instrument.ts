import * as Sentry from '@sentry/nestjs';

Sentry.init({
  dsn: 'https://6b36c1cb8f689be2d5fcbfb03a5287a8@o4507428629905408.ingest.us.sentry.io/4509538554478592',
  sendDefaultPii: true,
});
