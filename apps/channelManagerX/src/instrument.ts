import * as Sentry from '@sentry/nestjs';

Sentry.init({
  dsn: 'https://e1e51cbcfc27b87d81a50aca3b4580ee@o4507428629905408.ingest.us.sentry.io/4509538468823040',
  sendDefaultPii: true,
});
