import { validateOrderDesign } from "./validate-order-design";
import type { CustomizationSpec } from "@/src/modules/customization/domain/customization";
import type { ProductView } from "@/src/modules/catalog/domain/catalog";
import type { QuoteRequest } from "@/src/modules/pricing/domain/price-engine";

const product: Pick<ProductView, "id" | "customizable" | "printAreas" | "techniques"> = {
  id: "shirt", customizable: true, techniques: ["DTF"], printAreas: [
    { id: "front", key: "front-main", name: "Frente", view: "FRONT", x: 0, y: 0, width: 100, height: 100, realWidthCm: 20, realHeightCm: 20 },
  ],
};
const design: CustomizationSpec = {
  version: 1, productId: "shirt", activeView: "FRONT", preview: { width: 600, height: 675 },
  elements: [{ id: "text", printAreaId: "front", x: 10, y: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, rotation: 0, layerIndex: 0, type: "TEXT", content: "Hola", fontFamily: "Arial", fill: "#000000", align: "center" }],
};
const request: Pick<QuoteRequest, "technique" | "areas"> = {
  technique: "DTF", areas: [{ areaKey: "front-main", size: "MEDIUM", elementCount: 1, hasPersonalizedText: true }],
};
describe("order design validation", () => {
  it("accepts a design with accurately quoted areas and a basic product", () => {
    expect(() => validateOrderDesign(product, request, design)).not.toThrow();
    expect(() => validateOrderDesign(product, { ...request, areas: [] })).not.toThrow();
  });
  it("rejects omitted areas and omitted text charges", () => {
    expect(() => validateOrderDesign(product, { ...request, areas: [] }, design)).toThrow("INVALID_DESIGN");
    expect(() => validateOrderDesign(product, { ...request, areas: [{ ...request.areas[0]!, hasPersonalizedText: false }] }, design)).toThrow("INVALID_DESIGN");
  });
  it("rejects unsupported techniques, duplicate areas and foreign print areas", () => {
    expect(() => validateOrderDesign(product, { ...request, technique: "UV" }, design)).toThrow("INVALID_DESIGN");
    expect(() => validateOrderDesign(product, { ...request, areas: [...request.areas, ...request.areas] }, design)).toThrow("INVALID_DESIGN");
    expect(() => validateOrderDesign(product, request, { ...design, elements: [{ ...design.elements[0]!, printAreaId: "other" }] })).toThrow("INVALID_DESIGN");
  });
});
