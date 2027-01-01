import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;
type Line = { variantId: string; quantity: number };

export function aggregateQuantities(lines: Line[]): Line[] {
  const quantities = new Map<string, number>();
  for (const line of lines) quantities.set(line.variantId, (quantities.get(line.variantId) ?? 0) + line.quantity);
  return [...quantities].sort(([a], [b]) => a.localeCompare(b)).map(([variantId, quantity]) => ({ variantId, quantity }));
}

// Called within the same serializable transaction as order creation.
export async function reserveInventory(tx: Tx, orderId: string, lines: Line[]) {
  for (const { variantId, quantity } of aggregateQuantities(lines)) {
    const variant = await tx.productVariant.findFirst({ where: { id: variantId, active: true, product: { status: "ACTIVE", category: { active: true } } }, include: { inventory: true } });
    if (!variant) throw new Error("OUT_OF_STOCK");
    const stock = variant.inventory;
    if (!stock?.tracked) continue;
    const changed = await tx.$executeRaw`UPDATE "Inventory" SET "reserved" = "reserved" + ${quantity}, "updatedAt" = NOW() WHERE "id" = ${stock.id} AND "tracked" = TRUE AND "quantity" - "reserved" >= ${quantity}`;
    if (changed !== 1) throw new Error("OUT_OF_STOCK");
    await tx.inventoryReservation.create({ data: { orderId, inventoryId: stock.id, quantity } });
  }
}

export async function settleInventory(tx: Tx, orderId: string, consume: boolean) {
  const reservations = await tx.inventoryReservation.findMany({ where: { orderId, status: "ACTIVE" }, orderBy: { inventoryId: "asc" } });
  for (const reservation of reservations) {
    const { inventoryId, quantity } = reservation;
    const changed = await tx.$executeRaw`UPDATE "Inventory" SET "reserved" = "reserved" - ${quantity}, "quantity" = "quantity" - ${consume ? quantity : 0}, "updatedAt" = NOW() WHERE "id" = ${inventoryId} AND "reserved" >= ${quantity} AND "quantity" >= ${consume ? quantity : 0}`;
    if (changed !== 1) throw new Error("INVENTORY_INCONSISTENT");
    await tx.inventoryReservation.update({ where: { orderId_inventoryId: { orderId, inventoryId } }, data: { status: consume ? "CONSUMED" : "RELEASED" } });
  }
}
