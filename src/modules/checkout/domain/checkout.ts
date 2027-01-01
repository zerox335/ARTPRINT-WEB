import { defaultStoreSettings, type ShippingSettings } from "@/src/modules/settings/domain/store-settings";
import type { CartLine } from "@/src/modules/cart/domain/cart";

export const FREE_SHIPPING_MINIMUM = defaultStoreSettings.shipping.freeMinimum ?? 150_000;
export const STANDARD_SHIPPING_TOTAL = defaultStoreSettings.shipping.standard;
export type DeliveryMethod = "SHIPPING" | "PICKUP";

export function shippingTotalForMerchandise(merchandiseTotal: number, method: DeliveryMethod = "SHIPPING", shipping: ShippingSettings = defaultStoreSettings.shipping): number {
  if (method === "PICKUP") return 0;
  return shipping.freeMinimum !== null && merchandiseTotal >= shipping.freeMinimum ? 0 : shipping.standard;
}

export function checkoutItemsFromCart(lines: readonly CartLine[]) {
  return lines.map((line) => ({
    variantId: line.variant.id,
    quantity: line.quantity,
    technique: line.technique,
    areas: line.areas,
    customization: line.customization,
  }));
}
