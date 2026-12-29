import { createHmac } from "node:crypto";
import { messageCommand, parseMetaMessages, verifyMetaSignature, withinServiceWindow } from "./incoming";

const now = new Date("2026-12-28T15:00:00Z");
const timestamp = String(now.getTime() / 1000);
const message = { id: "wamid.unique", from: "573001234567", timestamp, type: "text", text: { body: "Hola ArtPrint" } };
function payload(phoneId: string, messages: unknown[]) {
  return { object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: phoneId }, messages } }] }] };
}

describe("Meta WhatsApp inbound security", () => {
  it("verifies the raw body and rejects tampering, missing signatures and secrets", () => {
    const body = new TextEncoder().encode(JSON.stringify(payload("12345", [message])));
    const signature = "sha256=" + createHmac("sha256", "secret").update(body).digest("hex");
    expect(verifyMetaSignature(body, signature, "secret")).toBe(true);
    expect(verifyMetaSignature(body, signature, "different")).toBe(false);
    expect(verifyMetaSignature(new TextEncoder().encode("modified"), signature, "secret")).toBe(false);
    expect(verifyMetaSignature(body, null, "secret")).toBe(false);
    expect(verifyMetaSignature(body, signature, "")).toBe(false);
  });
  it("accepts only the configured number, deduplicates IDs and ignores status callbacks", () => {
    expect(parseMetaMessages(payload("98765", [message]), "12345", now)).toEqual([]);
    expect(parseMetaMessages(payload("12345", [message, message, { ...message, id: "invalid", from: "not-a-phone" }]), "12345", now)).toEqual([{ phone: message.from, providerId: message.id, text: "Hola ArtPrint", kind: "text", occurredAt: now }]);
    expect(parseMetaMessages(payload("12345", []), "12345", now)).toEqual([]);
  });
  it("ignores future timestamps and does not download media", () => {
    const future = { ...message, timestamp: String(now.getTime() / 1000 + 600) };
    expect(parseMetaMessages(payload("12345", [future]), "12345", now)).toEqual([]);
    expect(parseMetaMessages(payload("12345", [{ ...message, type: "image", image: { id: "secret-media" } }]), "12345", now)[0]?.text).toBe("");
  });
  it("requires the current customer service window", () => {
    expect(withinServiceWindow(new Date(now.getTime() - 3600000), now)).toBe(true);
    expect(withinServiceWindow(new Date(now.getTime() - 86400000), now)).toBe(false);
    expect(withinServiceWindow(new Date(now.getTime() + 3600000), now)).toBe(false);
  });
  it("recognizes explicit opt-out, consent and human commands", () => {
    expect(messageCommand("STOP")).toBe("STOP");
    expect(messageCommand("ACEPTO IA")).toBe("AI_YES");
    expect(messageCommand("No IA")).toBe("AI_NO");
    expect(messageCommand("ASESOR")).toBe("HUMAN");
    expect(messageCommand("activar asistente")).toBe("RESUME");
    expect(messageCommand("quiero una taza STOP dibujo")).toBeUndefined();
  });
});
