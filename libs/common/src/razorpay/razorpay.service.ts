import Razorpay from 'razorpay';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, Injectable } from '@nestjs/common';
import axios from 'axios';



@Injectable()
export class RazorpayService {
  private razorpay: Razorpay;

  constructor(private readonly configService: ConfigService) {
    this.razorpay = new Razorpay({
      key_id: this.configService.get('RAZORPAY_API_KEY'),
      key_secret: this.configService.get('RAZORPAY_API_SECRET'),
    });
  }


  async createOrder(amount: number, currency: string, notes: any) {
    const options: any = {
      amount: Math.round(amount * 100), // amount in paise
      currency,
      notes,
    };

    try {
      const val = await this.razorpay.orders.create(options);
      return val;
    } catch (err) {
      throw new BadRequestException(err);
    }
  }


  async createOrderWithTokenDirectAPI(
    amount: number,
    currency: string,
    customerId: string,
    method: string,
    token: {
      max_amount: number;
      expire_at: number;
      frequency: string;
    },
    receipt: string,
    notes: any
  ) {
    const payload = {
      amount: Math.round(amount * 100), // amount in paise
      currency,
      customer_id: customerId,
      method,
      token,
      receipt,
      notes,
    };

    try {
      const auth = Buffer.from(
        `${this.configService.get('RAZORPAY_API_KEY')}:${this.configService.get('RAZORPAY_API_SECRET')}`
      ).toString('base64');

      const response = await axios.post(
        'https://api.razorpay.com/v1/orders',
        payload,
        {
          headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data;
    } catch (err) {
      throw new BadRequestException(err.response?.data || err);
    }
  }

  async createOrderWithToken(
    amount: number,
    currency: string,
    customerId: string,
    paymentMethod: 'upi',
    maxAmount: number,
    expireAt: number,
    frequency: string,
    receipt: string,
    notes: any
  ) {
    console.log("amount", amount)
    console.log("currency", currency)
    console.log("customerId", customerId)
    console.log("paymentMethod", paymentMethod)
    console.log("maxAmount", maxAmount)
    return this.createOrderWithTokenDirectAPI(
      amount,
      currency,
      customerId,
      paymentMethod,
      {
        max_amount: Math.round(maxAmount * 100),
        expire_at: expireAt,
        frequency: frequency
      },
      receipt,
      notes
    );
  }

  async fetchRecurringToken(tokenId: string) {
    try {
      return await this.razorpay.tokens.fetch({ id: tokenId });
    } catch (err) {
      throw new BadRequestException(err);
    }
  }

  async fetchTokenStatus(tokenId: string) {
    try {
      const token = await this.razorpay.tokens.fetch({ id: tokenId });
      return {
        tokenId: token.id,
        status: token.status,
        isActive: token.status === 'active',
        expiresAt: token.expired_at ? new Date(token.expired_at * 1000) : null,
        maxAmount: token.max_amount,
        authType: token.auth_type,
        recurringType: (token as any).recurring_type,
        recurringValue: (token as any).recurring_value
      };
    } catch (err) {
      throw new BadRequestException(err);
    }
  }



  async createRefund(paymentId: string, amount: number, notes: any, instant: boolean = false) {
    const options = {
      amount: Math.round(amount * 100), // amount in paise
      speed: instant ? 'optimum' : 'normal', // 'optimum' for instant refund, 'normal' for standard refund
      notes,
    };

    try {
      const val = await this.razorpay.payments.refund(paymentId, options);
      return val;
    } catch (err) {
      throw new BadRequestException(err);
    }
  }

  async createPaymentCapture(paymentId: string, amount: number, currency: any) {
    try {
      const val = await this.razorpay.payments.capture(paymentId, amount * 100, currency);
      return val;
    } catch (err) {
      throw new BadRequestException(err);
    }
  }

  async getPaymentDataByOrderId(orderId: string) {
    try {
      return await this.razorpay.orders.fetchPayments(orderId);
    } catch (err) {
      throw new BadRequestException(err);
    }
  }

  async fetchOrder(orderId: string) {
    try {
      return await this.razorpay.orders.fetch(orderId);
    } catch (err) {
      throw new BadRequestException(err);
    }
  }

  async createStandardPaymentLink({
    customer,
    amount,
    orderId,
    callbackUrl,
    description,
    notes,
    expire_by
  }: {
    orderId: string;
    amount: number;
    customer: {
      name: string;
      contact: string;
      email: string;
    };
    callbackUrl: string;
    description: string;
    notes: any;
    expire_by?: number
  }) {
    try {

      return await this.razorpay.paymentLink.create({
        currency: 'INR',
        customer,
        amount: Math.round(amount * 100),
        accept_partial: false,
        callback_method: 'get',
        callback_url: callbackUrl,
        expire_by,
        notify: {
          sms: true,
          email: true,
        },
        reference_id: orderId,
        notes,
        reminder_enable: true,
        description,
        options: {
          checkout: {
            theme: {
              hide_topbar: true,
            },
            name: 'HOMEYHUTS PRIVATE LIMITED',
          },
        },
      });
    } catch (err) {
      throw new BadRequestException(err);
    }
  }

  async cancelPaymentLink(paymentLinkId: string) {
    try {
      return await this.razorpay.paymentLink.cancel(paymentLinkId);
    } catch (err) {
      throw new BadRequestException(err?.error?.description || "Can't able to cancel!");
    }
  }

  async createPlan(period: "daily" | "weekly" | "monthly" | "yearly", interval: number, item: { name: string, amount: number, currency: string, description: string }, notes: { [key: string]: any }) {
    return await this.razorpay.plans.create({
      period,
      interval,
      item,
      notes
    });
  }



  async createCustomer(customerData: {
    name: string;
    contact: string;
    email: string;
    notes?: { [key: string]: any };
  }) {
    try {
      return await this.razorpay.customers.create(customerData);
    } catch (err) {
      throw new BadRequestException(err);
    }
  }

  async getCustomer(customerId: string) {
    try {
      return await this.razorpay.customers.fetch(customerId);
    } catch (err) {
      throw new BadRequestException(err);
    }
  }

  async createRecurringPayment(tokenId: string, amount: number, currency: string, customerId: string, email: string, contact: string, orderId: string, notes: any) {
    try {
      console.log("=== createRecurringPayment DEBUG ===");
      console.log("token:", tokenId);
      console.log("customer_id:", customerId);
      console.log("order_id:", orderId);
      console.log("email:", email);
      console.log("contact:", contact);
      console.log("amount (paise):", Math.round(amount * 100));
      console.log("================================");

      return await this.razorpay.payments.createRecurringPayment({
        token: tokenId,
        amount: Math.round(amount * 100), // amount in paise
        currency,
        customer_id: customerId,
        email,
        contact,
        recurring: 1,
        order_id: orderId,
        notes,
      });
    } catch (err) {
      console.log("autopay error:", err)
      throw new BadRequestException(err);
    }
  }

  async createPaymentLinkAutoPay(customerData: any, planDetails: any, maxAmount: number) {
    try {

      const response = await this.razorpay.subscriptions.createRegistrationLink({

        customer: {
          name: customerData?.name,
          email: customerData?.email,
          contact: customerData?.phone
        },
        type: "link",
        amount: planDetails?.amount * 100,
        currency: "INR",
        description: planDetails?.description || "Registration Link for subscription",
        subscription_registration: {
          method: "upi",
          max_amount: maxAmount * 100,
          expire_at: Math.floor((Date.now() + 365 * 24 * 60 * 60 * 1000) / 1000), // 1 year expiry for token
          frequency: "monthly",
        },
        receipt: planDetails?.receipt,
        email_notify: true,
        sms_notify: true,
        expire_by: Math.floor((Date.now() + 30 * 24 * 60 * 60 * 1000) / 1000), // Payment link expires in 30 days
        notes: planDetails?.notes || {}
      });
      return response;

    } catch (err) {
      return err
    }
  }

}
