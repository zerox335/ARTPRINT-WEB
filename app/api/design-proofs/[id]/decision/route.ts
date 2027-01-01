import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/src/infrastructure/database/prisma";
import { allRequiredProofsApproved, designDecisionSchema, resolveDesignDecision } from "@/src/modules/customization/domain/design-approval";
import { requireUser } from "@/src/modules/identity/infrastructure/session";
import { apiError, assertSameOrigin } from "@/src/shared/http";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const input = designDecisionSchema.parse(await request.json());
    const { id } = await context.params;
    return await prisma.$transaction(async (tx) => {
      const proof = await tx.designProof.findUnique({
        where: { id }, include: { orderItem: { include: { order: true } } },
      });
      if (!proof || proof.orderItem.order.userId !== user.id) {
        return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
      }
      const order = proof.orderItem.order;
      if (proof.status !== "PENDING" || !["WAITING_CUSTOMER_APPROVAL", "DESIGN_REVIEW"].includes(order.status)) {
        return NextResponse.json({ error: "INVALID_STATUS", message: "Esta versión ya no está pendiente de aprobación" }, { status: 409 });
      }
      const decision = resolveDesignDecision({ ...input, version: proof.version, orderStatus: order.status });
      await tx.designApproval.create({
        data: { proofId: proof.id, userId: user.id, approved: input.approved, comment: input.comment },
      });
      await tx.designProof.update({ where: { id: proof.id }, data: { status: decision.proofStatus } });

      const items = await tx.orderItem.findMany({
        where: { orderId: order.id },
        select: { customizationSnapshot: true, proofs: { orderBy: { version: "desc" }, take: 1, select: { status: true } } },
      });
      const nextStatus = !input.approved ? "DESIGN_REVIEW" : allRequiredProofsApproved(items) ? "APPROVED" : order.status;
      if (nextStatus !== order.status) {
        await tx.order.update({ where: { id: order.id }, data: { status: nextStatus } });
        await tx.orderStatusHistory.create({
          data: { orderId: order.id, actorId: user.id, fromStatus: order.status, toStatus: nextStatus, note: decision.historyNote },
        });
      }
      await tx.businessEvent.create({
        data: { name: decision.eventName, userId: user.id, entityType: "DesignProof", entityId: proof.id, properties: { version: proof.version } },
      });
      return NextResponse.json({ ok: true, approved: input.approved });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "CONFLICT", message: "El pedido cambió. Actualiza la página y vuelve a intentarlo." }, { status: 409 });
    }
    return apiError(error);
  }
}
