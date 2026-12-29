import { recordVerifiedPayment } from "@/src/modules/payments/application/process-webhook";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/src/infrastructure/database/prisma";
import { requireUser } from "@/src/modules/identity/infrastructure/session";
import { env } from "@/src/shared/env";
import { apiError, assertSameOrigin } from "@/src/shared/http";

export async function GET(request: NextRequest) {
  try {
    if (env.NODE_ENV === "production") return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    const user = await requireUser();
    const reference = new URL(request.url).searchParams.get("reference");
    if (!reference) return NextResponse.json({ error: "REFERENCE_REQUIRED" }, { status: 400 });
    const payment = await prisma.payment.findUnique({ where: { providerReference: reference }, include: { order: true } });
    if (!payment || payment.provider !== "sandbox" || (payment.order.userId !== user.id && user.role !== "ADMIN")) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ payment: { reference, amount: payment.amount, status: payment.status, orderNumber: payment.order.number } });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    if (env.NODE_ENV === "production") return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    const user = await requireUser();
    const input = z.object({ reference: z.string().min(1).max(150), status: z.enum(["APPROVED", "DECLINED"]) }).parse(await request.json());
    const payment = await prisma.payment.findUnique({ where: { providerReference: input.reference }, include: { order: true } });
    if (!payment || payment.provider !== "sandbox" || (payment.order.userId !== user.id && user.role !== "ADMIN")) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    await recordVerifiedPayment("sandbox", {
      valid: true, eventId: `sandbox:${payment.id}:${input.status}`, eventType: "sandbox.payment.updated",
      reference: input.reference, providerPaymentId: payment.providerPaymentId ?? `sandbox_${payment.id}`,
      amountCop: payment.amount, currency: payment.currency, status: input.status, raw: { reference: input.reference, status: input.status, explicitDevelopmentSandbox: true },
    });
    const updated = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    return NextResponse.json({ orderNumber: payment.order.number, status: updated.status });
  } catch (error) { return apiError(error); }
}
