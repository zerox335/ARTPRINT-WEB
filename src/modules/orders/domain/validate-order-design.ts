import type { ProductView } from "@/src/modules/catalog/domain/catalog";
import type { CustomizationSpec } from "@/src/modules/customization/domain/customization";
import type { QuoteRequest } from "@/src/modules/pricing/domain/price-engine";

/** Verify that the paid print areas actually correspond to the submitted design. */
export function validateOrderDesign(
  product: Pick<ProductView, "id" | "customizable" | "printAreas" | "techniques">,
  request: Pick<QuoteRequest, "technique" | "areas">,
  customization?: CustomizationSpec,
): void {
  if (!product.techniques.includes(request.technique)) throw new Error("INVALID_DESIGN");
  if (customization && (!product.customizable || customization.productId !== product.id)) throw new Error("INVALID_DESIGN");
  const expected = new Map<string, { count: number; text: boolean }>();
  for (const element of customization?.elements ?? []) {
    const area = product.printAreas.find((candidate) => candidate.id === element.printAreaId);
    if (!area) throw new Error("INVALID_DESIGN");
    const info = expected.get(area.key) ?? { count: 0, text: false };
    expected.set(area.key, { count: info.count + 1, text: info.text || element.type === "TEXT" });
  }
  const seen = new Set<string>();
  for (const area of request.areas) {
    const info = expected.get(area.areaKey);
    if (seen.has(area.areaKey) || !info || info.count !== area.elementCount || info.text !== area.hasPersonalizedText) throw new Error("INVALID_DESIGN");
    seen.add(area.areaKey);
  }
  if (seen.size !== expected.size) throw new Error("INVALID_DESIGN");
}
