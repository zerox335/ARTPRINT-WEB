import { settleInventory } from "@/src/modules/inventory/application/reservations";
import { Prisma } from "@prisma/client";
import { allRequiredProofsApproved } from "@/src/modules/customization/domain/design-approval";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/src/infrastructure/database/prisma";
import { requireUser } from "@/src/modules/identity/infrastructure/session";
import { assertOrderTransition, canManageOrderStatus, orderStatuses } from "@/src/modules/orders/domain/order-state-machine";
import { apiError, assertSameOrigin } from "@/src/shared/http";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(["ADMIN", "DESIGNER", "PRODUCTION", "CUSTOMER_SUPPORT"]);
    if (!canManageOrderStatus(user.role)) throw new Error("FORBIDDEN");
    const input = z.object({ status: z.enum(orderStatuses), note: z.string().trim().min(3).max(500) }).parse(await request.json());
    if (input.status === "PAID") throw new Error("FORBIDDEN");
    const { id } = await context.params;
    return await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id }, include: { items: { select: { customizationSnapshot: true, proofs: { orderBy: { version: "desc" }, take: 1, select: { status: true } } } } } });
      if (!order) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
      assertOrderTransition(order.status, input.status);
      if (["APPROVED", "IN_PRODUCTION"].includes(input.status) && !allRequiredProofsApproved(order.items)) return NextResponse.json({ error: "PROOFS_PENDING", message: "El cliente debe aprobar todos los diseños pendientes." }, { status: 409 });
      if (input.status === "CANCELLED" && order.status === "PENDING_PAYMENT") {
        await settleInventory(tx, id, false);
        await tx.payment.updateMany({ where: { orderId: id, provider: "nequi", status: { in: ["CREATED", "PENDING"] } }, data: { status: "VOIDED" } });
      }
      await tx.order.update({ where: { id }, data: { status: input.status } });
      await tx.orderStatusHistory.create({ data: { orderId: id, actorId: user.id, fromStatus: order.status, toStatus: input.status, note: input.note } });
      await tx.auditLog.create({ data: { actorId: user.id, action: "ORDER_STATUS_CHANGED", entityType: "Order", entityId: id, before: { status: order.status }, after: { status: input.status }, metadata: { note: input.note } } });
      return NextResponse.json({ ok: true, status: input.status });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "CONFLICT", message: "El pedido cambió. Actualiza y vuelve a intentarlo." }, { status: 409 });
    return apiError(error);
  }
}
