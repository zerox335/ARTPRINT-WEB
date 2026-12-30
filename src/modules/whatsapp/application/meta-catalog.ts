import { variantBasePrice } from "@/src/modules/pricing/domain/catalog-price";
import type { ProductView } from "@/src/modules/catalog/domain/catalog";
import { defaultStoreSettings } from "@/src/modules/settings/domain/store-settings";

function csvField(value: string) {
  // Keep spreadsheet users safe if the feed is opened manually.
  const safe = /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function metaCatalogCsv(products: ProductView[], appUrl: string, modifiers: Record<string, number> = defaultStoreSettings.techniqueModifiers) {
  const base = new URL(appUrl);
  if (base.protocol !== "https:") throw new Error("Meta catalog requires a public HTTPS URL");
  const rows = [["id", "title", "description", "availability", "condition", "price", "link", "image_link", "brand", "item_group_id"]];
  for (const product of products) {
    const image = new URL(product.imageUrl, base);
    if (image.origin !== base.origin || !["/products/", "/brand/", "/api/catalog-images/"].some((prefix) => image.pathname.startsWith(prefix))) continue;
    for (const variant of product.variants) {
      const price = variantBasePrice(product, variant, modifiers);
      if (!Number.isSafeInteger(price) || price <= 0) continue;
      const url = new URL(`/productos/${encodeURIComponent(product.slug)}`, base);
      url.searchParams.set("variant", variant.id);
      rows.push([variant.sku, `${product.name} - ${variant.name}`.slice(0, 150), product.description.slice(0, 5000), variant.available ? "in stock" : "out of stock", "new", `${price}.00 COP`, url.href, image.href, "Art Print Barranca", product.id]);
    }
  }
  return rows.map((row) => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}
