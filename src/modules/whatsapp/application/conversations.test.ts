import type { WhatsAppConfig } from "@/src/modules/whatsapp/infrastructure/cloud-config";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(), upsert: vi.fn(), createMany: vi.fn(), updateMany: vi.fn(), update: vi.fn(), messageUpdateMany: vi.fn(),
  conversationFind: vi.fn(), messageFind: vi.fn(), createMessage: vi.fn(), audit: vi.fn(), send: vi.fn(),
  convFindMany: vi.fn(), msgFindMany: vi.fn(), msgFindOrThrow: vi.fn(), convFindOrThrow: vi.fn(), quota: vi.fn(), clearBucket: vi.fn(),
}));
vi.mock("@/src/infrastructure/database/prisma", () => {
  const tx = {
    whatsAppConversation: { upsert: mocks.upsert, updateMany: mocks.updateMany, update: mocks.update, findUnique: mocks.conversationFind, findMany: mocks.convFindMany, findUniqueOrThrow: mocks.convFindOrThrow },
    whatsAppMessage: { createMany: mocks.createMany, updateMany: mocks.messageUpdateMany, findUnique: mocks.messageFind, create: mocks.createMessage, findMany: mocks.msgFindMany, findUniqueOrThrow: mocks.msgFindOrThrow },
    auditLog: { create: mocks.audit }, $queryRaw: mocks.quota, rateLimitBucket: { deleteMany: mocks.clearBucket },
  };
  return { prisma: { ...tx, $transaction: (fn: (txn: typeof tx) => unknown) => fn(tx) } };
});
vi.mock("@/src/modules/whatsapp/infrastructure/cloud-client", () => ({ sendWhatsAppText: mocks.send }));
import { drainWhatsAppQueue, manualWhatsAppReply, receiveMessage, setConversationMode } from "./conversations";
const config = { phoneId: "12345", version: "v1.0", accessToken: "access", appSecret: "app", verifyToken: "verify", workerSecret: "worker", aiEnabled: false } as WhatsAppConfig;

function incoming(text: string) { return { phone: "573001234567", occurredAt: new Date(), providerId: "wamid.1", kind: "text", text }; }
beforeEach(() => {
  vi.resetAllMocks();
  mocks.upsert.mockResolvedValue({ id: "conv", mode: "BOT", lastInboundAt: new Date(Date.now() - 10000) });
  mocks.createMany.mockResolvedValue({ count: 1 });
  mocks.updateMany.mockResolvedValue({ count: 1 });
  mocks.messageUpdateMany.mockResolvedValue({ count: 1 });
  mocks.convFindMany.mockResolvedValue([]);
  mocks.msgFindMany.mockResolvedValue([]);
  mocks.quota.mockResolvedValue([{ hits: 1 }]);
});

describe("durable WhatsApp conversation safeguards", () => {
  it("does not mutate consent or schedule another reply on a duplicate stored Meta ID", async () => {
    mocks.createMany.mockResolvedValue({ count: 0 });
    expect(await receiveMessage(incoming("ACEPTO IA"))).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.createMany).toHaveBeenCalledWith(expect.objectContaining({ skipDuplicates: true }));
  });
  it("records opt-out and suppresses pending replies immediately", async () => {
    await receiveMessage(incoming("STOP"));
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: "conv" }, data: { mode: "STOPPED", aiAllowed: false } });
    expect(mocks.messageUpdateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { state: "SUPPRESSED", failureCode: "OPT_OUT" } }));
  });
  it("cannot reactivate an opted-out contact from the admin panel", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });
    expect(await setConversationMode("conv", "BOT", "staff")).toBe(false);
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "conv", mode: { not: "STOPPED" } } }));
  });
  it("rejects manual sends for stopped or expired conversations", async () => {
    mocks.messageFind.mockResolvedValue(null);
    mocks.conversationFind.mockResolvedValue({ id: "conv", phone: "573001234567", mode: "STOPPED", lastInboundAt: new Date() });
    expect(await manualWhatsAppReply(config, "conv", "id", "hola", "staff")).toEqual({ error: "HUMAN_WINDOW_REQUIRED" });
    mocks.conversationFind.mockResolvedValue({ id: "conv", phone: "573001234567", mode: "HUMAN", lastInboundAt: new Date(Date.now() - 86400000) });
    expect(await manualWhatsAppReply(config, "conv", "id", "hola", "staff")).toEqual({ error: "HUMAN_WINDOW_REQUIRED" });
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("returns the prior manual send result instead of sending again and rejects altered text", async () => {
    mocks.messageFind.mockResolvedValue({ id: "id", conversationId: "conv", direction: "OUTBOUND", state: "UNCERTAIN", body: "hola" });
    expect(await manualWhatsAppReply(config, "conv", "id", "hola", "staff")).toEqual({ state: "UNCERTAIN" });
    expect(await manualWhatsAppReply(config, "conv", "id", "otro", "staff")).toEqual({ error: "REQUEST_CONFLICT" });
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("recovers interrupted outbound sends as uncertain, never queues them to send again", async () => {
    mocks.convFindMany.mockResolvedValue([{ id: "conv", leaseToken: "expired" }]);
    expect(await drainWhatsAppQueue(config)).toBe(0);
    expect(mocks.messageUpdateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { conversationId: "conv", claimToken: "expired", state: "SENDING" }, data: { state: "UNCERTAIN", failureCode: "INTERRUPTED_SEND" } }));
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { mode: "HUMAN" } }));
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
