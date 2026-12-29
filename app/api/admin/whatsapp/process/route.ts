import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/src/modules/identity/infrastructure/session";
import { apiError, assertSameOrigin } from "@/src/shared/http";
import { drainWhatsAppQueue } from "@/src/modules/whatsapp/application/conversations";
import { whatsappConfig } from "@/src/modules/whatsapp/infrastructure/cloud-config";

export const runtime = "nodejs";
export const maxDuration = 40;
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireUser(["ADMIN", "CUSTOMER_SUPPORT"]);
    const config = whatsappConfig();
    if (!config) return NextResponse.json({ message: "WhatsApp aún no está conectado." }, { status: 503 });
    return NextResponse.json({ processed: await drainWhatsAppQueue(config) });
  } catch (error) { return apiError(error); }
}
