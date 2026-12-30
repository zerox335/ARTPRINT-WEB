import { confirmNequiPayment, nequiConfirmationSchema } from "./confirm-nequi";

const mock = vi.hoisted(() => ({
  transaction: vi.fn(), order: vi.fn(), duplicate: vi.fn(), paymentUpdate: vi.fn(),
  orderUpdate: vi.fn(), history: vi.fn(), audit: vi.fn(), event: vi.fn(), reservations: vi.fn(),
}));
vi.mock("@/src/infrastructure/database/prisma", () => ({ prisma: { $transaction: mock.transaction } }));

const payment = { id: "pay-1", provider: "nequi", providerPaymentId: null, status: "PENDING", currency: "COP", amount: 25000 };
const pending = { id: "order", status: "PENDING_PAYMENT", userId: "customer", grandTotal: 25000, stockManaged: true, payments: [payment] };
const input = nequiConfirmationSchema.parse({ reference: " AB-123 ", amount: 25000, verified: true });

describe("manual Nequi confirmation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.order.mockResolvedValue(pending);
    mock.duplicate.mockResolvedValue(null);
    mock.paymentUpdate.mockResolvedValue({ count: 1 });
    mock.orderUpdate.mockResolvedValue({ count: 1 });
    mock.reservations.mockResolvedValue([]);
    mock.transaction.mockImplementation(work => work({
      order: { findUnique: mock.order, updateMany: mock.orderUpdate },
      payment: { findFirst: mock.duplicate, updateMany: mock.paymentUpdate },
      inventoryReservation: { findMany: mock.reservations },
      orderStatusHistory: { create: mock.history }, auditLog: { create: mock.audit }, businessEvent: { create: mock.event },
    }));
  });
  it("requires a deliberate manual verification", () => {
    expect(nequiConfirmationSchema.safeParse({ reference: "AB-123", amount: 25000, verified: false }).success).toBe(false);
  });
  it("settles only an exact payment after verification, recording the admin", async () => {
    await expect(confirmNequiPayment("order", "admin", input)).resolves.toMatchObject({ status: "PAID" });
    expect(mock.paymentUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "APPROVED", providerPaymentId: "AB123" }) }));
    expect(mock.orderUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "PAID" } }));
    expect(mock.audit).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorId: "admin", action: "NEQUI_PAYMENT_CONFIRMED" }) }));
    expect(mock.reservations).toHaveBeenCalled();
  });
  it("rejects a different total", async () => {
    await expect(confirmNequiPayment("order", "admin", { ...input, amount: 24000 })).rejects.toThrow("valor recibido");
    expect(mock.paymentUpdate).not.toHaveBeenCalled();
  });
  it("rejects duplicate transfer references", async () => {
    mock.duplicate.mockResolvedValue({ id: "other-payment" });
    await expect(confirmNequiPayment("order", "admin", input)).rejects.toThrow("ya fue utilizada");
    expect(mock.paymentUpdate).not.toHaveBeenCalled();
  });
  it("does not reopen a cancelled order", async () => {
    mock.order.mockResolvedValue({ ...pending, status: "CANCELLED" });
    await expect(confirmNequiPayment("order", "admin", input)).rejects.toThrow("ya no está pendiente");
    expect(mock.paymentUpdate).not.toHaveBeenCalled();
  });
  it("does not consume stock or confirm twice", async () => {
    mock.order.mockResolvedValue({ ...pending, status: "PAID", payments: [{ ...payment, status: "APPROVED", providerPaymentId: input.reference }] });
    await expect(confirmNequiPayment("order", "admin", input)).resolves.toMatchObject({ alreadyConfirmed: true });
    expect(mock.paymentUpdate).not.toHaveBeenCalled();
    expect(mock.reservations).not.toHaveBeenCalled();
  });
});
