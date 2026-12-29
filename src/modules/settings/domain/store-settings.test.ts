import { defaultStoreSettings, storeSettingsSchema } from "./store-settings";
import { shippingTotalForMerchandise } from "@/src/modules/checkout/domain/checkout";
import { calculateQuote } from "@/src/modules/pricing/domain/price-engine";

describe("editable store prices and shipping", () => {
  it("validates editable contact and discriminates invalid pricing values", () => {
    expect(storeSettingsSchema.parse(defaultStoreSettings)).toEqual(defaultStoreSettings);
    expect(storeSettingsSchema.safeParse({ ...defaultStoreSettings, whatsappNumber: "+573001234567" }).success).toBe(false);
    expect(storeSettingsSchema.safeParse({ ...defaultStoreSettings, shipping: { standard: -1, freeMinimum: 100 } }).success).toBe(false);
    expect(storeSettingsSchema.safeParse({ ...defaultStoreSettings, volumeTiers: [{ minimum: 5, discountPercent: 99 }] }).success).toBe(false);
  });
  it("calculates configured shipping and disables free shipping when empty", () => {
    expect(shippingTotalForMerchandise(100000, "SHIPPING", { standard: 12000, freeMinimum: null })).toBe(12000);
    expect(shippingTotalForMerchandise(100000, "SHIPPING", { standard: 12000, freeMinimum: 90000 })).toBe(0);
  });
  it("honors a lower variant price without allowing a zero-cost variant", () => {
    const context = { productId: "p", productName: "Taza", variantId: "v", sku: "SKU", basePrice: 30000, variantModifier: -5000, areaPrices: {}, techniqueModifiers: defaultStoreSettings.techniqueModifiers, personalizedTextPrice: 3000, volumeTiers: [] };
    const request = { variantId: "v", quantity: 1, technique: "DTF", areas: [] };
    expect(calculateQuote(context, request).total).toBe(25000);
    expect(() => calculateQuote({ ...context, variantModifier: -30000 }, request)).toThrow("INVALID_VARIANT_PRICE");
  });
});
