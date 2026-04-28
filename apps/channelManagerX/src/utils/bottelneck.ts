// import Bottleneck from 'bottleneck';

// const limiter = new Bottleneck({
//   minTime: 6000, // Wait 6 seconds between API calls
// });

// // Example: Throttled API call
// const fetchData = limiter.wrap(async () => {
//   return fetch('https://api.example.com/data');
// });

// await fetchData();

export type WebhookPayload = {
    webhook: {
      property_id: string;
      callback_url: string;
      event_mask?: string;
      request_params?: Record<string, any>;
      is_active?: boolean;
      send_data?: boolean;
    };
  };
  
