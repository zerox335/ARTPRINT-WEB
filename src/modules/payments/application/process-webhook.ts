import { Prisma } from "@prisma/client";
import { prisma } from "@/src/infrastructure/database/prisma";
import { settleInventory } from "@/src/modules/inventory/application/reservations";
import { paymentProvider } from "@/src/modules/payments/infrastructure/providers";
import type { PaymentProviderName, VerifiedPaymentEvent, WebhookInput } from "@/src/modules/payments/domain/payment-provider";

export async function processPaymentWebhook(providerName: PaymentProviderName, input: WebhookInput) {
  const event = await paymentProvider(providerName).verifyWebhook(input);
  if (!event.valid) return { accepted: false, reason: "INVALID_SIGNATURE" } as const;
  return recordVerifiedPayment(providerName, event);
}

// Only called with verified provider data or an authorized development sandbox.
export async function recordVerifiedPayment(providerName: PaymentProviderName, event: VerifiedPaymentEvent) {
  try {
    const paymentFound = await prisma.$transaction(async (tx) => {
      const payment = event.reference ? await tx.payment.findFirst({
        where: { provider: providerName, providerReference: event.reference },
        include: { order: true },
      }) : null;
      await tx.paymentEvent.create({
        data: {
          paymentId: payment?.id, provider: providerName, providerEventId: event.eventId,
          eventType: event.eventType, signatureValid: true, payload: event.raw as Prisma.InputJsonValue, processedAt: new Date(),
        },
      });
      if (!payment || !event.status) return Boolean(payment);
      const review = async (reason: string) => {
        await tx.businessEvent.create({ data: { name: "payment_review_required", userId: payment.order.userId, entityType: "Order", entityId: payment.orderId, properties: { provider: providerName, reason, paymentId: event.providerPaymentId ?? null } } });
        await tx.orderStatusHistory.create({ data: { orderId: payment.orderId, fromStatus: payment.order.status, toStatus: payment.order.status, note: `Revisión manual de pago: ${reason}` } });
      };
      if (!event.providerPaymentId || event.amountCop !== payment.amount || event.currency !== payment.currency) {
        await review("importe, moneda o identificación no coinciden");
        return true;
      }
      // Once money is confirmed, older notifications must not regress the payment.
      if (payment.status === "APPROVED") {
        if (event.providerPaymentId !== payment.providerPaymentId && event.status === "APPROVED") await review("posible segundo cobro");
        else if (event.status === "VOIDED") await review("reversión o contracargo");
        return true;
      }
      if (event.status === "PENDING" && ["DECLINED", "VOIDED", "ERROR", "REFUNDED"].includes(payment.status)) return true;
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: event.status, providerPaymentId: event.providerPaymentId, approvedAt: event.status === "APPROVED" ? new Date() : undefined },
      });
      if (event.status === "APPROVED") {
        if (payment.order.status !== "PENDING_PAYMENT") {
          await review("pago recibido después de cancelar o cerrar el pedido");
          return true;
        }
        // Orders from before the reservation migration have no guaranteed stock.
        if (!payment.order.stockManaged && await tx.orderItem.count({ where: { orderId: payment.orderId, variant: { inventory: { tracked: true } } } })) {
          await review("pedido anterior al control de inventario");
          return true;
        }
        await settleInventory(tx, payment.orderId, true);
        await tx.order.update({ where: { id: payment.orderId }, data: { status: "PAID" } });
        await tx.orderStatusHistory.create({ data: { orderId: payment.orderId, fromStatus: "PENDING_PAYMENT", toStatus: "PAID", note: `Pago confirmado por ${providerName}` } });
        await tx.businessEvent.create({ data: { name: "payment_approved", userId: payment.order.userId, entityType: "Order", entityId: payment.orderId, properties: { provider: providerName, amount: payment.amount } } });
      } else if (["DECLINED", "ERROR", "VOIDED"].includes(event.status)) {
        if (payment.order.status === "PENDING_PAYMENT") {
          await settleInventory(tx, payment.orderId, false);
          await tx.order.update({ where: { id: payment.orderId }, data: { status: "CANCELLED" } });
          await tx.orderStatusHistory.create({ data: { orderId: payment.orderId, fromStatus: "PENDING_PAYMENT", toStatus: "CANCELLED", note: "Pago rechazado o anulado. Existencias liberadas." } });
        }
        await tx.businessEvent.create({ data: { name: "payment_failed", userId: payment.order.userId, entityType: "Order", entityId: payment.orderId, properties: { provider: providerName, status: event.status } } });
      }
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return { accepted: true, duplicate: false, paymentFound } as const;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const duplicate = await prisma.paymentEvent.findFirst({ where: { provider: providerName, providerEventId: event.eventId }, select: { paymentId: true } });
      if (duplicate) return { accepted: true, duplicate: true, paymentFound: Boolean(duplicate.paymentId) } as const;
    }
    throw error;
  }
}
