import type { WhatsAppConfig } from "./cloud-config";
import { z } from "zod";

const resultSchema = z.object({ messages: z.array(z.object({ id: z.string().min(1).max(300) })).min(1) });

export async function sendWhatsAppText(config: WhatsAppConfig, to: string, body: string): Promise<string> {
  if (!/^[1-9]\d{6,14}$/.test(to) || !body.trim() || body.length > 4096) throw new Error("INVALID_MESSAGE");
  const response = await fetch(`https://graph.facebook.com/${config.version}/${config.phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: false, body } }),
    cache: "no-store", signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error("META_SEND_NOT_CONFIRMED");
  const id = resultSchema.parse(await response.json()).messages[0]?.id;
  if (!id) throw new Error("META_SEND_NOT_CONFIRMED");
  return id;
}
