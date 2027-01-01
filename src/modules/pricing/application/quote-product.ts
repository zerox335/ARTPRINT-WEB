import { getStoreSettings } from "@/src/modules/settings/infrastructure/store-settings";
import type { StoreSettings } from "@/src/modules/settings/domain/store-settings";
import { catalogRepository } from "@/src/modules/catalog/infrastructure/catalog-repository";
import {
  calculateQuote,
  type PriceQuote,
  type QuoteRequest,
} from "@/src/modules/pricing/domain/price-engine";

export async function quoteProduct(request: QuoteRequest, suppliedSettings?: StoreSettings): Promise<PriceQuote> {
  const settings = suppliedSettings ?? await getStoreSettings();
  const product = await catalogRepository.findByVariantId(request.variantId);
  if (!product) throw new Error("Product variant not found");
  const variant = product.variants.find((item) => item.id === request.variantId);
  if (!variant || !variant.available || (variant.availableQuantity !== undefined && request.quantity > variant.availableQuantity)) throw new Error("OUT_OF_STOCK");
  if (product.categorySlug === "textiles" && variant.technique && request.technique !== variant.technique) throw new Error("INVALID_TECHNIQUE");
  const areaPrices = Object.fromEntries(
    product.printAreas.map((area) => [
      area.key,
      area.key.includes("sleeve")
        ? settings.sleeve
        : settings.area,
    ]),
  );

  return calculateQuote(
    {
      productId: product.id,
      productName: product.name,
      variantId: variant.id,
      sku: variant.sku,
      basePrice: product.basePrice,
      variantModifier: variant.priceModifier,
      areaPrices,
      techniqueModifiers: settings.techniqueModifiers,
      personalizedTextPrice: settings.personalizedTextPrice,
      volumeTiers: settings.volumeTiers,
    },
    request,
  );
}
