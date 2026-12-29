import { createHmac } from "node:crypto";

const mocks = vi.hoisted(() => ({
  config: vi.fn(), receive: vi.fn(), drain: vi.fn(), after: vi.fn(),
}));
vi.mock("next/server", async (importOriginal) => ({ ...await importOriginal<typeof import("next/server")>(), after: mocks.after }));
vi.mock("@/src/modules/whatsapp/infrastructure/cloud-config", () => ({ whatsappConfig: mocks.config }));
vi.mock("@/src/modules/whatsapp/application/conversations", () => ({ receiveMessage: mocks.receive, drainWhatsAppQueue: mocks.drain }));
import { GET, POST } from "./route";

const config = { phoneId: "12345", appSecret: "meta-secret", verifyToken: "verify-secret" };
const url = "https://example.com/api/integrations/whatsapp/webhook";
function signedRequest(payload: unknown, valid = true) {
  const body = JSON.stringify(payload);
  const signature = "sha256=" + createHmac("sha256", valid ? config.appSecret : "wrong").update(body).digest("hex");
  return new Request(url, { method: "POST", body, headers: { "x-hub-signature-256": signature } });
}

describe("authenticated WhatsApp webhook", () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.config.mockReturnValue(config); mocks.receive.mockResolvedValue(true); });
  it("is disabled when not configured", async () => {
    mocks.config.mockReturnValue(null);
    expect((await GET(new Request(url))).status).toBe(404);
    expect((await POST(signedRequest({}))).status).toBe(404);
  });
  it("only returns a challenge to the correct verification token", async () => {
    const correct = await GET(new Request(url + "?hub.mode=subscribe&hub.challenge=123&hub.verify_token=verify-secret"));
    expect(correct.status).toBe(200); expect(await correct.text()).toBe("123");
    expect((await GET(new Request(url + "?hub.mode=subscribe&hub.challenge=123&hub.verify_token=bad"))).status).toBe(403);
  });
  it("rejects forged webhooks before writing or scheduling work", async () => {
    expect((await POST(signedRequest({}, false))).status).toBe(401);
    expect(mocks.receive).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });
  it("persists a message only once in a repeated payload before scheduling the worker", async () => {
    const message = { id: "wamid.1", from: "573001234567", timestamp: String(Math.floor(Date.now()/1000)), type: "text", text: { body: "Hola" } };
    const payload = { object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "12345" }, messages: [message, message] } }] }] };
    expect((await POST(signedRequest(payload))).status).toBe(200);
    expect(mocks.receive).toHaveBeenCalledTimes(1);
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(mocks.drain).not.toHaveBeenCalled();
    mocks.receive.mockRejectedValue(new Error("DB offline"));
    expect((await POST(signedRequest(payload))).status).toBe(503);
    expect(mocks.after).toHaveBeenCalledTimes(1);
  });
});
