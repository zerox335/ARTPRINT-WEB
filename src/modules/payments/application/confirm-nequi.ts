import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/src/infrastructure/database/prisma";
import { settleInventory } from "@/src/modules/inventory/application/reservations";

export const nequiConfirmationSchema = z.object({
  reference: z.string().trim().min(3).max(100).regex(/^[a-zA-Z0-9 -]+$/).transform(value => value.toUpperCase().replace(/[ -]/g, "")),
  amount: z.number().int().positive(),
  verified: z.literal(true),
}).refine(data => data.reference.length >= 3, { path: ["reference"], message: "Ingresa la referencia real del movimiento." });

export class NequiConfirmationError extends Error {}

/** The route checks the administrator's session before calling this transaction. */
export async function confirmNequiPayment(orderId: string, actorId: string, input: z.infer<typeof nequiConfirmationSchema>) {
  return prisma.$transaction(async tx => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { payments: true } });
    if (!order) throw new NequiConfirmationError("Pedido no encontrado.");
    const payment = order.payments.find(item => item.provider === "nequi");
    if (!payment || payment.currency !== "COP" || payment.amount !== order.grandTotal || input.amount !== order.grandTotal) {
      throw new NequiConfirmationError("El valor recibido debe coincidir exactamente con el total del pedido Nequi.");
    }
    if (payment.status === "APPROVED" && payment.providerPaymentId === input.reference && order.status !== "PENDING_PAYMENT" && order.status !== "CANCELLED") return { status: order.status, alreadyConfirmed: true };
    if (order.status !== "PENDING_PAYMENT" || payment.status !== "PENDING" || order.payments.some(item => item.status === "APPROVED")) {
      throw new NequiConfirmationError("Este pedido ya no está pendiente de pago por Nequi.");
    }
    const duplicate = await tx.payment.findFirst({ where: { provider: "nequi", providerPaymentId: input.reference, id: { not: payment.id } }, select: { id: true } });
    if (duplicate) throw new NequiConfirmationError("Esta referencia de Nequi ya fue utilizada en otro pedido.");
    // The partial unique index also prevents two concurrent confirmations from using the same reference.
    const updated = await tx.payment.updateMany({ where: { id: payment.id, status: "PENDING" }, data: { status: "APPROVED", providerPaymentId: input.reference, approvedAt: new Date() } });
    if (updated.count !== 1) throw new NequiConfirmationError("El pago cambió. Actualiza la página.");
    if (order.stockManaged) await settleInventory(tx, order.id, true);
    const changed = await tx.order.updateMany({ where: { id: order.id, status: "PENDING_PAYMENT" }, data: { status: "PAID" } });
    if (changed.count !== 1) throw new NequiConfirmationError("El pedido cambió. Actualiza la página.");
    await tx.orderStatusHistory.create({ data: { orderId: order.id, actorId, fromStatus: "PENDING_PAYMENT", toStatus: "PAID", note: "Pago Nequi verificado manualmente por administración." } });
    await tx.auditLog.create({ data: { actorId, action: "NEQUI_PAYMENT_CONFIRMED", entityType: "Order", entityId: order.id, before: { status: "PENDING_PAYMENT" }, after: { status: "PAID", paymentId: payment.id, reference: input.reference, amount: input.amount } } });
    await tx.businessEvent.create({ data: { name: "payment_approved", userId: order.userId, entityType: "Order", entityId: order.id, properties: { provider: "nequi", amount: input.amount, manual: true } } });
    return { status: "PAID", alreadyConfirmed: false };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
