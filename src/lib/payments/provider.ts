import crypto from "node:crypto";
import Razorpay from "razorpay";

export interface PaymentOrderResult {
  provider: "RAZORPAY" | "MOCK_RAZORPAY";
  orderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
  isMock: boolean;
}

export interface PaymentVerificationInput {
  orderId: string;
  paymentId: string;
  signature: string;
}

export interface RefundResult {
  providerRefundId: string;
  status: "PROCESSED" | "PENDING";
}

export interface PaymentProvider {
  readonly name: "RAZORPAY" | "MOCK_RAZORPAY";
  createOrder(params: {
    amountInr: number;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<PaymentOrderResult>;
  verifySignature(input: PaymentVerificationInput): boolean;
  refundPayment(params: {
    paymentId: string;
    amountInr: number;
    reason: string;
  }): Promise<RefundResult>;
}

class RazorpayPaymentProvider implements PaymentProvider {
  readonly name = "RAZORPAY" as const;
  private client: Razorpay;
  private keyId: string;
  private keySecret: string;

  constructor(keyId: string, keySecret: string) {
    this.keyId = keyId;
    this.keySecret = keySecret;
    this.client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  }

  async createOrder(params: {
    amountInr: number;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<PaymentOrderResult> {
    const amountPaise = Math.round(params.amountInr * 100);
    const order = await this.client.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: params.receipt,
      notes: params.notes,
    });
    return {
      provider: "RAZORPAY",
      orderId: order.id,
      amountPaise,
      currency: "INR",
      keyId: this.keyId,
      isMock: false,
    };
  }

  verifySignature(input: PaymentVerificationInput): boolean {
    const expected = crypto
      .createHmac("sha256", this.keySecret)
      .update(`${input.orderId}|${input.paymentId}`)
      .digest("hex");
    return expected === input.signature;
  }

  async refundPayment(params: {
    paymentId: string;
    amountInr: number;
    reason: string;
  }): Promise<RefundResult> {
    const res = await this.client.payments.refund(params.paymentId, {
      amount: Math.round(params.amountInr * 100),
      notes: { reason: params.reason },
    });
    return {
      providerRefundId: res.id,
      status: "PROCESSED",
    };
  }
}

class MockRazorpayProvider implements PaymentProvider {
  readonly name = "MOCK_RAZORPAY" as const;
  private secret = "playslot-mock-razorpay-secret";

  async createOrder(params: {
    amountInr: number;
    receipt: string;
  }): Promise<PaymentOrderResult> {
    const orderId = `order_mock_${crypto.randomBytes(6).toString("hex")}`;
    return {
      provider: "MOCK_RAZORPAY",
      orderId,
      amountPaise: Math.round(params.amountInr * 100),
      currency: "INR",
      keyId: "rzp_test_mock_playslot",
      isMock: true,
    };
  }

  verifySignature(input: PaymentVerificationInput): boolean {
    if (input.signature === "mock_sig_valid") return true;
    const expected = crypto
      .createHmac("sha256", this.secret)
      .update(`${input.orderId}|${input.paymentId}`)
      .digest("hex");
    return expected === input.signature;
  }

  async refundPayment(): Promise<RefundResult> {
    return {
      providerRefundId: `rfnd_mock_${crypto.randomBytes(6).toString("hex")}`,
      status: "PROCESSED",
    };
  }
}

export function getPaymentProvider(): PaymentProvider {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (keyId && keySecret) {
    return new RazorpayPaymentProvider(keyId, keySecret);
  }
  return new MockRazorpayProvider();
}
