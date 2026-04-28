export type ChannexEvent = {
  event: 'booking';
  payload: {
    booking_id: string;
    property_id: string;
    revision_id: string;
  };
  user_id: string | null;
  timestamp: string;
};

export type Revision = {
  data: {
    attributes: {
      id: string;
      meta: {
        listing_id: string;
        thread_id: string;
      };
      status: 'new' | 'cancelled' | 'modified';
      services: any[];
      currency: string;
      amount: string;
      agent: null;
      inserted_at: string;
      unique_id: string;
      system_id: string;
      ota_name: string;
      property_id: string;
      channel_id: string;
      booking_id: string;
      arrival_date: string;
      arrival_hour: null;
      customer: {
        name: string;
        zip: null;
        address: null;
        country: null;
        city: null;
        language: string;
        mail: null;
        phone: string;
        surname: string;
      };
      departure_date: string;
      deposits: any[];
      notes: string;
      ota_commission: string;
      ota_reservation_code: string;
      payment_collect: string;
      payment_type: string;
      rooms: {
        meta: null;
        taxes: any[];
        services: any[];
        amount: string;
        days: {
          [key: string]: string;
        };
        ota_commission: null;
        guests: null;
        occupancy: {
          children: number;
          adults: number;
          ages: null;
          infants: number;
        };
        rate_plan_id: string;
        room_type_id: string;
        booking_room_id: string;
        checkin_date: string;
        checkout_date: string;
        is_cancelled: boolean;
        ota_unique_id: null;
      }[];
      occupancy: {
        children: number;
        adults: number;
        ages: null;
        infants: number;
      };
      guarantee: null;
      secondary_ota: null;
      acknowledge_status: string;
      raw_message: string;
      is_crs_revision: boolean;
    };
    id: string;
    type: string;
    relationships: {
      data: {
        property: {
          id: string;
          type: string;
        };
        booking: {
          id: string;
          type: string;
        };
      };
    };
  };
};
