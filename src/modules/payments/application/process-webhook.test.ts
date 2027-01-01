import type { WebhookInput } from "@/src/modules/payments/domain/payment-provider";

const mocks = vi.hoisted(() => ({
  verifyWebhook: vi.fn(),
  findPayment: vi.fn(),
  transaction: vi.fn(),
  paymentEventCreate: vi.fn(),
  paymentUpdate: vi.fn(),
  orderUpdate: vi.fn(),
  historyCreate: vi.fn(),
  businessEventCreate: vi.fn(),
}));

vi.mock("@/src/modules/payments/infrastructure/providers", () => ({
  paymentProvider: () => ({ name: "sandbox", verifyWebhook: mocks.verifyWebhook }),
}));

vi.mock("@/src/infrastructure/database/prisma", () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));

import { processPaymentWebhook } from "@/src/modules/payments/application/process-webhook";

const webhookInput: WebhookInput = {
  body: {},
  rawBody: "{}",
  headers: new Headers(),
  query: new URLSearchParams(),
};

describe("payment webhook processing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(async (work) => work({
      paymentEvent: { create: mocks.paymentEventCreate },
      payment: { update: mocks.paymentUpdate, findFirst: mocks.findPayment },
      inventoryReservation: { findMany: vi.fn().mockResolvedValue([]) },
      order: { update: mocks.orderUpdate },
      orderStatusHistory: { create: mocks.historyCreate },
      businessEvent: { create: mocks.businessEventCreate },
    }));
  });

  it("rejects an event with an invalid provider signature before database writes", async () => {
    mocks.verifyWebhook.mockResolvedValue({
      valid: false,
      eventId: "event-invalid",
      eventType: "payment.updated",
      raw: {},
    });

    await expect(processPaymentWebhook("sandbox", webhookInput)).resolves.toEqual({
      accepted: false,
      reason: "INVALID_SIGNATURE",
    });
    expect(mocks.findPayment).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("marks the order paid only after an authentic approved event", async () => {
    mocks.verifyWebhook.mockResolvedValue({
      valid: true,
      eventId: "event-approved",
      eventType: "payment.updated",
      providerPaymentId: "provider-payment",
      reference: "AP-REFERENCE",
      amountCop: 42_000, currency: "COP",
      status: "APPROVED",
      raw: { status: "APPROVED" },
    });
    mocks.findPayment.mockResolvedValue({
      id: "payment",
      orderId: "order",
      providerPaymentId: null,
      amount: 42_000, currency: "COP", status: "PENDING",
      order: { status: "PENDING_PAYMENT", userId: "customer", stockManaged: true },
    });

    await expect(processPaymentWebhook("sandbox", webhookInput)).resolves.toEqual({
      accepted: true,
      duplicate: false,
      paymentFound: true,
    });
    expect(mocks.paymentEventCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ providerEventId: "event-approved", signatureValid: true }),
    }));
    expect(mocks.paymentUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "APPROVED", providerPaymentId: "provider-payment" }),
    }));
    expect(mocks.orderUpdate).toHaveBeenCalledWith({ where: { id: "order" }, data: { status: "PAID" } });
    expect(mocks.historyCreate).toHaveBeenCalled();
    expect(mocks.businessEventCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ name: "payment_approved" }),
    }));
  });

  it.each([["USD", 42_000], ["COP", 1]])("rejects incorrect money (%s, %s)", async (currency, amountCop) => {
    mocks.verifyWebhook.mockResolvedValue({ valid: true, eventId: "incorrect", eventType: "payment.updated", reference: "REF", providerPaymentId: "tx", status: "APPROVED", currency, amountCop, raw: {} });
    mocks.findPayment.mockResolvedValue({ id: "payment", orderId: "order", amount: 42_000, currency: "COP", status: "PENDING", order: { status: "PENDING_PAYMENT", userId: "customer", stockManaged: true } });
    await processPaymentWebhook("sandbox", webhookInput);
    expect(mocks.paymentUpdate).not.toHaveBeenCalled();
    expect(mocks.orderUpdate).not.toHaveBeenCalled();
    expect(mocks.businessEventCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ name: "payment_review_required" }) }));
  });

  it("does not regress an approved payment on a stale notification", async () => {
    mocks.verifyWebhook.mockResolvedValue({ valid: true, eventId: "stale", eventType: "payment.updated", reference: "REF", providerPaymentId: "tx", status: "PENDING", currency: "COP", amountCop: 42_000, raw: {} });
    mocks.findPayment.mockResolvedValue({ id: "payment", orderId: "order", providerPaymentId: "tx", amount: 42_000, currency: "COP", status: "APPROVED", order: { status: "PAID", userId: "customer", stockManaged: true } });
    await processPaymentWebhook("sandbox", webhookInput);
    expect(mocks.paymentUpdate).not.toHaveBeenCalled();
    expect(mocks.orderUpdate).not.toHaveBeenCalled();
  });

  it("flags a late payment instead of reopening a cancelled order", async () => {
    mocks.verifyWebhook.mockResolvedValue({ valid: true, eventId: "late", eventType: "payment.updated", reference: "REF", providerPaymentId: "tx", status: "APPROVED", currency: "COP", amountCop: 42_000, raw: {} });
    mocks.findPayment.mockResolvedValue({ id: "payment", orderId: "order", amount: 42_000, currency: "COP", status: "DECLINED", order: { status: "CANCELLED", userId: "customer", stockManaged: true } });
    await processPaymentWebhook("sandbox", webhookInput);
    expect(mocks.paymentUpdate).toHaveBeenCalled();
    expect(mocks.orderUpdate).not.toHaveBeenCalled();
    expect(mocks.businessEventCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ name: "payment_review_required" }) }));
  });

  it("records a failed payment without moving the order to paid", async () => {
    mocks.verifyWebhook.mockResolvedValue({
      valid: true,
      eventId: "event-declined",
      eventType: "payment.updated",
      reference: "AP-REFERENCE",
      amountCop: 42_000, currency: "COP",
      providerPaymentId: "provider-payment",
      status: "DECLINED",
      raw: { status: "DECLINED" },
    });
    mocks.findPayment.mockResolvedValue({
      id: "payment",
      orderId: "order",
      providerPaymentId: null,
      amount: 42_000, currency: "COP", status: "PENDING",
      order: { status: "PENDING_PAYMENT", userId: "customer", stockManaged: true },
    });

    await processPaymentWebhook("sandbox", webhookInput);
    expect(mocks.orderUpdate).toHaveBeenCalledWith({ where: { id: "order" }, data: { status: "CANCELLED" } });
    expect(mocks.businessEventCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ name: "payment_failed" }),
    }));
  });
});
