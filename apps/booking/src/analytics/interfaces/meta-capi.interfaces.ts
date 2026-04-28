/**
 * Meta CAPI user_data — all hashable fields are arrays of SHA-256 strings.
 * Reference: https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/customer-information-parameters
 */
export interface MetaUserData {
  em?: string[];             // Hashed emails (SHA-256)
  ph?: string[];             // Hashed phones (SHA-256, digits only with country code)
  fn?: string[];             // Hashed first names (SHA-256)
  ln?: string[];             // Hashed last names (SHA-256)
  ct?: string[];             // Hashed cities (SHA-256)
  st?: string[];             // Hashed states (SHA-256)
  zp?: string[];             // Hashed zip codes (SHA-256)
  country?: string[];        // Lowercase ISO 3166-1 alpha-2 (NOT hashed)
  external_id?: string[];    // Your user IDs (NOT hashed)
  fbp?: string;              // _fbp cookie (NOT array, NOT hashed)
  fbc?: string;              // _fbc cookie (NOT array, NOT hashed)
  client_ip_address?: string; // IPv4 or IPv6 (NOT hashed)
  client_user_agent?: string; // navigator.userAgent (NOT hashed)
}

export interface MetaEvent {
  event_name: string;
  event_id: string;
  event_time: number;
  user_data: MetaUserData;
  custom_data?: Record<string, unknown>;
  event_source_url?: string;
  action_source: 'website';
  data_processing_options?: string[];
  data_processing_options_country?: number[];
  data_processing_options_state?: number[];
}

export interface MetaCapiRequestBody {
  data: MetaEvent[];
  access_token: string;
  test_event_code?: string;
}

export interface MetaCapiResponse {
  events_received: number;
  messages?: string[];
  fbtrace_id?: string;
}
