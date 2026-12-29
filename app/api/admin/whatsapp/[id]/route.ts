import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/src/modules/identity/infrastructure/session";
import { apiError, assertSameOrigin } from "@/src/shared/http";
import { manualWhatsAppReply, setConversationMode } from "@/src/modules/whatsapp/application/conversations";
import { whatsappConfig } from "@/src/modules/whatsapp/infrastructure/cloud-config";

export const runtime = "nodejs";
export const maxDuration = 20;

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mode"), mode: z.enum(["BOT", "HUMAN"]) }),
  z.object({ action: z.literal("reply"), requestId: z.string().uuid(), text: z.string().trim().min(1).max(1200) }),
]);

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(["ADMIN", "CUSTOMER_SUPPORT"]);
    const { id } = await context.params;
    const input = actionSchema.parse(await request.json());
    if (input.action === "mode") {
      if (!await setConversationMode(id, input.mode, user.id)) return NextResponse.json({ message: "El contacto está dado de baja o no existe." }, { status: 409 });
      return NextResponse.json({ ok: true });
    }
    const config = whatsappConfig();
    if (!config) return NextResponse.json({ message: "WhatsApp todavía no está conectado." }, { status: 503 });
    const result = await manualWhatsAppReply(config, id, input.requestId, input.text, user.id);
    if ("error" in result && result.error) return NextResponse.json({ message: result.error === "HUMAN_WINDOW_REQUIRED" ? "Activa atención humana y verifica que el cliente haya escrito en las últimas 24 horas." : "Hay una respuesta en proceso. Actualiza y verifica antes de volver a enviar." }, { status: 409 });
    return NextResponse.json(result);
  } catch (error) { return apiError(error); }
}
