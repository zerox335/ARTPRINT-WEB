import { NextResponse } from "next/server";
import { equalSecret } from "@/src/modules/whatsapp/domain/incoming";
import { whatsappConfig } from "@/src/modules/whatsapp/infrastructure/cloud-config";
import { drainWhatsAppQueue } from "@/src/modules/whatsapp/application/conversations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 40;

export async function POST(request: Request) {
  const config = whatsappConfig();
  if (!config) return new NextResponse(null, { status: 404 });
  if (!equalSecret(request.headers.get("authorization"), `Bearer ${config.workerSecret}`)) return new NextResponse(null, { status: 401 });
  try {
    return NextResponse.json({ processed: await drainWhatsAppQueue(config) });
  } catch {
    return NextResponse.json({ error: "QUEUE_UNAVAILABLE" }, { status: 503 });
  }
}
