import { createHmac, timingSafeEqual, createHash } from "node:crypto";
import { z } from "zod";

export function equalSecret(actual: string | null, expected: string): boolean {
  if (!actual) return false;
  return timingSafeEqual(createHash("sha256").update(actual).digest(), createHash("sha256").update(expected).digest());
}

export function verifyMetaSignature(raw: Uint8Array, signature: string | null, secret: string): boolean {
  if (!secret || !signature || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  return equalSecret(signature.slice(7).toLowerCase(), expected);
}

const messageSchema = z.object({
  id: z.string().min(1).max(300),
  from: z.string().regex(/^[1-9]\d{6,14}$/),
  timestamp: z.string().regex(/^\d{1,12}$/),
  type: z.string().min(1).max(50),
  text: z.object({ body: z.string().max(4096) }).optional(),
});
const changeSchema = z.object({
  field: z.literal("messages"),
  value: z.object({
    messaging_product: z.literal("whatsapp"),
    metadata: z.object({ phone_number_id: z.string() }),
    messages: z.array(z.unknown()).optional(),
  }),
});
const envelopeSchema = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(z.object({ changes: z.array(z.unknown()) })),
});

export type IncomingMessage = { providerId: string; phone: string; kind: string; text: string; occurredAt: Date };

export function parseMetaMessages(payload: unknown, phoneId: string, now = new Date()): IncomingMessage[] {
  const envelope = envelopeSchema.safeParse(payload);
  if (!envelope.success) return [];
  const unique = new Map<string, IncomingMessage>();
  for (const entry of envelope.data.entry) for (const raw of entry.changes) {
    const change = changeSchema.safeParse(raw);
    if (!change.success || change.data.value.metadata.phone_number_id !== phoneId) continue;
    for (const candidate of change.data.value.messages ?? []) {
      const message = messageSchema.safeParse(candidate);
      if (!message.success) continue;
      const { id, from, timestamp, type, text } = message.data;
      const time = new Date(Number(timestamp) * 1000);
      if (!Number.isFinite(time.getTime()) || time.getTime() > now.getTime() + 60_000) continue;
      unique.set(id, { providerId: id, phone: from, kind: type, text: type === "text" ? (text?.body ?? "").trim() : "", occurredAt: time });
    }
  }
  return [...unique.values()].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
}

export function withinServiceWindow(lastInboundAt: Date, now = new Date()): boolean {
  // Leave one minute for network latency and never authorize future timestamps.
  const elapsed = now.getTime() - lastInboundAt.getTime();
  return elapsed >= -60_000 && elapsed < 23 * 3600000 + 59 * 60000;
}

export function normalized(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export type Command = "STOP" | "RESUME" | "HUMAN" | "AI_YES" | "AI_NO";
export function messageCommand(text: string): Command | undefined {
  const value = normalized(text).replace(/[.!¡¿?]+$/g, "").trim();
  if (/^(stop|baja|cancelar suscripcion|no me escriban|no mas mensajes|no quiero recibir mensajes)$/.test(value)) return "STOP";
  if (/^(activar asistente|reactivar asistente)$/.test(value)) return "RESUME";
  if (/^(asesor|asesora|humano|hablar con una persona|quiero hablar con (?:un|una) asesor[a]?)$/.test(value)) return "HUMAN";
  if (value === "acepto ia") return "AI_YES";
  if (value === "no ia") return "AI_NO";
}
