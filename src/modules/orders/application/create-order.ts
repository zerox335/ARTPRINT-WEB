import { expireNequiReservations } from "@/src/modules/inventory/application/expire-reservations";
import { getStoreSettings } from "@/src/modules/settings/infrastructure/store-settings";
import type { ShippingSettings } from "@/src/modules/settings/domain/store-settings";
import type { PriceQuote } from "@/src/modules/pricing/domain/price-engine";
import { guestAssetHash } from "@/src/modules/files/application/asset-access";
import { reserveInventory, settleInventory } from "@/src/modules/inventory/application/reservations";
import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/src/infrastructure/database/prisma";
import { catalogRepository } from "@/src/modules/catalog/infrastructure/catalog-repository";
import { shippingTotalForMerchandise } from "@/src/modules/checkout/domain/checkout";
import { customizationSpecSchema, type CustomizationSpec } from "@/src/modules/customization/domain/customization";
import { paymentProvider } from "@/src/modules/payments/infrastructure/providers";
import { quoteProduct } from "@/src/modules/pricing/application/quote-product";
import { validateOrderDesign } from "@/src/modules/orders/domain/validate-order-design";
import { quoteRequestSchema } from "@/src/modules/pricing/domain/price-engine";
import { assertProductionEnv, env } from "@/src/shared/env";
import type { AuthenticatedUser } from "@/src/modules/identity/infrastructure/session";

export const createOrderSchema = z.object({
  idempotencyKey: z.string().uuid(),
  paymentMethod: z.literal("nequi").optional(),
  expectedGrandTotal: z.number().int().min(0).max(2_147_483_647),
  items: z.array(z.object({
    ...quoteRequestSchema.shape,
    customization: customizationSpecSchema.optional(),
  })).min(1).max(25),
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email().max(200),
    phone: z.string().trim().regex(/^\+?[0-9\s-]{7,20}$/),
  }),
  shipping: z.object({
    method: z.enum(["SHIPPING", "PICKUP"]),
    recipient: z.string().trim().min(2).max(100),
    line1: z.string().trim().min(5).max(160).optional(),
    line2: z.string().trim().max(160).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    department: z.string().trim().min(2).max(100).optional(),
    notes: z.string().trim().max(500).optional(),
  }).superRefine((shipping, context) => {
    if (shipping.method === "SHIPPING" && (!shipping.line1 || !shipping.city || !shipping.department)) {
      context.addIssue({ code: "custom", message: "Completa la dirección de entrega" });
    }
  }),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

async function canonicalCustomization(spec: CustomizationSpec | undefined, userId: string, guestHash?: string): Promise<CustomizationSpec | undefined> {
  if (!spec) return undefined;
  const imageElements = spec.elements.filter((element) => element.type === "IMAGE");
  const assetIds = [...new Set(imageElements.map((element) => element.assetId))];
  const assets = assetIds.length
    ? await prisma.uploadedAsset.findMany({ where: { id: { in: assetIds }, status: "READY", OR: [{ userId }, ...(guestHash ? [{ userId: null, guestTokenHash: guestHash }] : [])] } })
    : [];
  if (assets.length !== assetIds.length) throw new Error("INVALID_ASSET");
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  return {
    ...spec,
    elements: spec.elements.map((element) =>
      element.type === "IMAGE"
        ? { ...element, originalStorageKey: byId.get(element.assetId)?.storageKey ?? "" }
        : element,
    ),
  };
}

function orderNumber(): string {
  const date = new Date().toISOString().slice(2, 10).replaceAll("-", "");
  return `AP-${date}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export class PriceChangedError extends Error {
  constructor(public readonly quotes: PriceQuote[], public readonly shippingSettings: ShippingSettings) { super("PRICE_CHANGED"); }
}

export async function createOrder(raw: CreateOrderInput, user: AuthenticatedUser) {
  const input = createOrderSchema.parse(raw);
  const manual = input.paymentMethod === "nequi";
  assertProductionEnv(manual ? "nequi" : env.PAYMENT_PROVIDER);
  const existing = await prisma.order.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: { payments: true } });
  if (existing) {
    if (existing.userId !== user.id) throw new Error("FORBIDDEN");
    if (existing.status === "CANCELLED") throw new Error("ORDER_CANCELLED");
    if (existing.grandTotal !== input.expectedGrandTotal) throw new Error("EXISTING_ORDER_TOTAL");
    return { order: existing, checkoutUrl: existing.payments[0]?.checkoutUrl ?? null, reused: true };
  }

  await expireNequiReservations();
  const settings = await getStoreSettings();
  if (manual && !settings.nequiNumber) throw new Error("NEQUI_NOT_CONFIGURED");
  const guestHash = await guestAssetHash();
  const pricedItems = await Promise.all(
    input.items.map(async (item) => {
      const [quote, product, customization] = await Promise.all([
        quoteProduct(item, settings),
        catalogRepository.findByVariantId(item.variantId),
        canonicalCustomization(item.customization, user.id, guestHash),
      ]);
      if (!product) throw new Error("Product not found");
      const variant = product.variants.find((candidate) => candidate.id === item.variantId);
      if (!variant) throw new Error("Variant not found");
      validateOrderDesign(product, item, customization);
      return { item, quote, product, variant, customization };
    }),
  );

  const subtotal = pricedItems.reduce((sum, item) => sum + item.quote.subtotal, 0);
  const discountTotal = pricedItems.reduce((sum, item) => sum + item.quote.discountTotal, 0);
  const merchandiseTotal = subtotal - discountTotal;
  const shippingTotal = shippingTotalForMerchandise(merchandiseTotal, input.shipping.method, settings.shipping);
  const grandTotal = merchandiseTotal + shippingTotal;
  if (grandTotal !== input.expectedGrandTotal) throw new PriceChangedError(pricedItems.map((item) => item.quote), settings.shipping);
  const number = orderNumber();
  const provider = manual ? null : paymentProvider();
  const reference = `${number}-${randomBytes(4).toString("hex")}`;

  const { order, payment } = await prisma.$transaction(async (tx) => {
    const createdOrder = await tx.order.create({
      data: {
        number,
        stockManaged: true,
        ...(manual ? { reservationExpiresAt: new Date(Date.now()+env.NEQUI_RESERVATION_HOURS*3600000) } : {}),
        userId: user.id,
        status: "PENDING_PAYMENT",
        subtotal,
        discountTotal,
        taxTotal: 0,
        shippingTotal,
        grandTotal,
        customerSnapshot: input.customer,
        shippingSnapshot: input.shipping,
        notes: input.shipping.notes,
        idempotencyKey: input.idempotencyKey,
        items: {
          create: pricedItems.map(({ item, quote, product, variant, customization }) => ({
            productId: product.id,
            variantId: variant.id,
            skuSnapshot: variant.sku,
            productSnapshot: { id: product.id, name: product.name, slug: product.slug, categorySlug: product.categorySlug, categoryName: product.categoryName, imageUrl: product.imageUrl, technique: item.technique, basePrice: product.basePrice, ...(customization ? { printLayoutVersion: 1, printAreas: product.printAreas.filter(area=>customization.elements.some(element=>element.printAreaId===area.id)) } : {}) },
            variantSnapshot: variant,
            customizationSnapshot: customization ?? undefined,
            quantity: item.quantity,
            unitPrice: quote.unitPrice,
            lineTotal: quote.total,
          })),
        },
        statusHistory: {
          create: { actorId: user.id, fromStatus: "PENDING_PAYMENT", toStatus: "PENDING_PAYMENT", note: "Pedido creado" },
        },
      },
      include: { items: true },
    });
    // Claim guest uploads atomically; a second account cannot reuse them.
    const assetIds = [...new Set(pricedItems.flatMap(({ customization }) => customization?.elements.flatMap((element) => element.type === "IMAGE" ? [element.assetId] : []) ?? []))];
    if (assetIds.length) {
      if (guestHash) await tx.uploadedAsset.updateMany({ where: { id: { in: assetIds }, userId: null, guestTokenHash: guestHash, status: "READY" }, data: { userId: user.id, guestTokenHash: null } });
      if (await tx.uploadedAsset.count({ where: { id: { in: assetIds }, userId: user.id, status: "READY" } }) !== assetIds.length) throw new Error("INVALID_ASSET");
    }
    await reserveInventory(tx, createdOrder.id, pricedItems.map(({ item }) => item));
    const createdPayment = await tx.payment.create({
      data: { orderId: createdOrder.id, provider: provider?.name ?? "nequi", providerReference: reference, status: manual ? "PENDING" : "CREATED", amount: grandTotal,
        ...(manual ? { checkoutUrl: `/checkout/resultado?order=${encodeURIComponent(number)}`, rawResponse: { recipient: settings.nequiNumber } } : {}),
      },
    });
    await tx.businessEvent.create({ data: { name: "checkout_started", userId: user.id, entityType: "Order", entityId: createdOrder.id, properties: { total: grandTotal, itemCount: pricedItems.length } } });
    return { order: createdOrder, payment: createdPayment };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  if (!provider) return { order, checkoutUrl: payment.checkoutUrl, reused: false };

  try {
    const checkout = await provider.createCheckout({
      orderId: order.id,
      orderNumber: order.number,
      reference,
      amountCop: order.grandTotal,
      customerEmail: input.customer.email,
      description: `Pedido ArtPrint ${order.number}`,
      returnUrl: `${env.NEXT_PUBLIC_APP_URL}/checkout/resultado?order=${encodeURIComponent(order.number)}`,
      webhookUrl: `${env.NEXT_PUBLIC_APP_URL}/api/payments/webhooks/${provider.name}`,
    });
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: payment.id }, data: { checkoutUrl: checkout.checkoutUrl, rawResponse: checkout.raw as Prisma.InputJsonValue } });
      await tx.payment.updateMany({ where: { id: payment.id, status: "CREATED" }, data: { status: "PENDING", providerPaymentId: checkout.providerPaymentId } });
    });
    return { order, checkoutUrl: checkout.checkoutUrl, reused: false };
  } catch (error) {
    await prisma.$transaction(async (tx) => {
      const changed = await tx.payment.updateMany({ where: { id: payment.id, status: "CREATED" }, data: { status: "ERROR", rawResponse: { message: error instanceof Error ? error.message : "Provider error" } } });
      if (changed.count) {
        await settleInventory(tx, order.id, false);
        await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
        await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: "PENDING_PAYMENT", toStatus: "CANCELLED", note: "No se pudo iniciar el pago" } });
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    throw error;
  }
}
