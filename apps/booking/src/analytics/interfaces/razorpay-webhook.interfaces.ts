export interface RazorpayWebhookPayload {
  entity: 'event';
  account_id: string;
  event: string;
  contains: string[];
  payload: {
    subscription?: {
      entity: RazorpaySubscription;
    };
    payment?: {
      entity: RazorpayPayment;
    };
    order?: {
      entity: RazorpayOrder;
    };
  };
  created_at: number;
}

export interface RazorpaySubscription {
  id: string;
  plan_id: string;
  status: string;
  current_start: number;
  current_end: number;
  charge_at: number;
  total_count: number;
  paid_count: number;
  remaining_count: number;
  customer_id?: string;
  notes?: Record<string, string>;
}

export interface RazorpayPayment {
  id: string;
  amount: number;   // In paise (49000 = ₹490)
  currency: string;
  status: string;
  method: string;
  email?: string;
  contact?: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrder {
  id: string;
  amount: number;   // In paise
  currency: string;
  status: string;
  notes?: Record<string, string>;
}
