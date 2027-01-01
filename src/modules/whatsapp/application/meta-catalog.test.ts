import { metaCatalogCsv } from "./meta-catalog";
import type { ProductView } from "@/src/modules/catalog/domain/catalog";

const product = {
  id: "product-1", slug: "taza", name: "Taza, especial", description: 'Ideal para "regalos"', imageUrl: "/products/taza.webp", basePrice: 20000, techniques: ["UV"],
  variants: [{ id: "v1", sku: "AP-01", name: "Blanca", priceModifier: 1000, available: true }, { id: "v2", sku: "AP-02", name: "Negra", priceModifier: 0, available: false }],
} as ProductView;
describe("Meta catalog", () => {
  it("exports SKU, live stock, matching COP price, selected variant and escaped fields", () => {
    const csv = metaCatalogCsv([product], "https://shop.example");
    expect(csv).toContain('"AP-01","Taza, especial - Blanca","Ideal para ""regalos""","in stock","new","25000.00 COP","https://shop.example/productos/taza?variant=v1"');
    expect(csv).toContain('"out of stock","new","24000.00 COP"');
    expect(csv).toContain("https://shop.example/products/taza.webp");
  });
  it("refuses a development URL and ignores non-catalog images", () => {
    expect(() => metaCatalogCsv([product], "http://localhost:3000")).toThrow();
    expect(metaCatalogCsv([{ ...product, imageUrl: "https://external.example/image.png" }], "https://shop.example")).not.toContain("AP-01");
  });
});
