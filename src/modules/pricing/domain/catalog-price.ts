import type { ProductView, ProductVariantView } from "@/src/modules/catalog/domain/catalog";
export function variantBasePrice(product: ProductView, variant: ProductVariantView, modifiers: Record<string, number>): number {
  return product.basePrice + variant.priceModifier + (modifiers[(product.categorySlug === "textiles" ? variant.technique : undefined) ?? product.techniques[0] ?? "DTF"] ?? 0);
}
export function minimumCatalogPrice(product: ProductView, modifiers: Record<string, number>): number {
  const available = product.variants.filter((variant) => variant.available);
  const prices = (available.length ? available : product.variants).map((variant) => variantBasePrice(product, variant, modifiers)).filter((price) => price > 0);
  return prices.length ? Math.min(...prices) : product.basePrice;
}
