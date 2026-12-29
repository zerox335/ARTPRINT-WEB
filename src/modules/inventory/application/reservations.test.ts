import type { Prisma } from "@prisma/client";
import { aggregateQuantities, reserveInventory, settleInventory } from "./reservations";

describe("stock reservations", () => {
  it("aggregates duplicate variants and orders locks consistently", () => {
    expect(aggregateQuantities([{ variantId: "b", quantity: 1 }, { variantId: "a", quantity: 2 }, { variantId: "b", quantity: 3 }])).toEqual([{ variantId: "a", quantity: 2 }, { variantId: "b", quantity: 4 }]);
  });
  it("rejects insufficient stock before creating a reservation", async () => {
    const create = vi.fn();
    const tx = { productVariant: { findFirst: vi.fn().mockResolvedValue({ inventory: { id: "stock", tracked: true } }) }, $executeRaw: vi.fn().mockResolvedValue(0), inventoryReservation: { create } } as unknown as Prisma.TransactionClient;
    await expect(reserveInventory(tx, "order", [{ variantId: "a", quantity: 2 }])).rejects.toThrow("OUT_OF_STOCK");
    expect(create).not.toHaveBeenCalled();
  });
  it("settles only active reservations", async () => {
    const update = vi.fn();
    const tx = { $executeRaw: vi.fn().mockResolvedValue(1), inventoryReservation: { findMany: vi.fn().mockResolvedValue([{ inventoryId: "stock", quantity: 2 }]), update } } as unknown as Prisma.TransactionClient;
    await settleInventory(tx, "order", true);
    expect(update).toHaveBeenCalledWith({ where: { orderId_inventoryId: { orderId: "order", inventoryId: "stock" } }, data: { status: "CONSUMED" } });
  });
});
