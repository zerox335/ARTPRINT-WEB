import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/src/modules/identity/infrastructure/session";
import { confirmNequiPayment, nequiConfirmationSchema, NequiConfirmationError } from "@/src/modules/payments/application/confirm-nequi";
import { apiError, assertSameOrigin } from "@/src/shared/http";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(["ADMIN"]);
    const input = nequiConfirmationSchema.parse(await request.json());
    const { id } = await context.params;
    const result = await confirmNequiPayment(id, user.id, input);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof NequiConfirmationError) return NextResponse.json({ message: error.message }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) return NextResponse.json({ message: "La referencia ya fue usada o el pedido cambió. Actualiza y comprueba el movimiento." }, { status: 409 });
    return apiError(error);
  }
}
