import * as Sentry from '@sentry/node';
import { nodeProfilingIntegration } from '@sentry/profiling-node';


Sentry.init({
  dsn: 'https://f5d12797da138e71413c4b05e1315bfb@o4507428629905408.ingest.us.sentry.io/4507428692885504',
  integrations: [nodeProfilingIntegration()],
  tracesSampleRate: 0.1,
  //profilesSampleRate: 0.1,
});
