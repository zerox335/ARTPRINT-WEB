import { after, NextResponse } from "next/server";
import { equalSecret, parseMetaMessages, verifyMetaSignature } from "@/src/modules/whatsapp/domain/incoming";
import { whatsappConfig } from "@/src/modules/whatsapp/infrastructure/cloud-config";
import { drainWhatsAppQueue, receiveMessage } from "@/src/modules/whatsapp/application/conversations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 40;

export async function GET(request: Request) {
  const config = whatsappConfig();
  if (!config) return new NextResponse(null, { status: 404 });
  const params = new URL(request.url).searchParams;
  const challenge = params.get("hub.challenge");
  if (params.get("hub.mode") !== "subscribe" || !equalSecret(params.get("hub.verify_token"), config.verifyToken) || !challenge || challenge.length > 512) return new NextResponse(null, { status: 403 });
  return new NextResponse(challenge, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

async function readLimited(request: Request): Promise<Uint8Array | null> {
  const maxBytes = 512 * 1024;
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const result = await reader.read();
    if (result.done) break;
    length += result.value.byteLength;
    if (length > maxBytes) { await reader.cancel(); return null; }
    chunks.push(result.value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

export async function POST(request: Request) {
  const config = whatsappConfig();
  if (!config) return new NextResponse(null, { status: 404 });
  if (!request.headers.get("x-hub-signature-256")) return new NextResponse(null, { status: 401 });
  const bytes = await readLimited(request);
  if (!bytes) return new NextResponse(null, { status: 413 });
  if (!verifyMetaSignature(bytes, request.headers.get("x-hub-signature-256"), config.appSecret)) return new NextResponse(null, { status: 401 });
  let body: unknown;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { return new NextResponse(null, { status: 400 }); }
  const messages = parseMetaMessages(body, config.phoneId);
  if (messages.length > 100) return new NextResponse(null, { status: 413 });
  try {
    // Acknowledge Meta only after durable insertion. Repeated IDs do not create more rows.
    for (const message of messages) await receiveMessage(message);
  } catch {
    return NextResponse.json({ error: "QUEUE_UNAVAILABLE" }, { status: 503 });
  }
  if (messages.length) after(async () => {
    try { await drainWhatsAppQueue(config); } catch { console.error("WhatsApp queue processing interrupted; recovery required"); }
  });
  return NextResponse.json({ ok: true });
}
