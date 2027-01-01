import type { ProductView } from "@/src/modules/catalog/domain/catalog";
import { productInquiryMessage } from "@/src/modules/whatsapp/domain/contact";
import { planReply } from "./reply-plan";

const product = {
  id: "mug", slug: "mug-magico", name: "Mug mágico", categoryName: "Mugs", shortDescription: "Taza sublimada para regalos",
  techniques: ["Sublimación"], variants: [{ id: "v1", sku: "MUG-01", name: "Negro", available: true, availableQuantity: 8 }],
} as ProductView;
const product2 = { ...product, id: "mug2", slug: "mug-blanco", name: "Mug blanco", variants: [{ id: "v2", sku: "MUG-02", name: "Blanco", available: true }] } as ProductView;

const quote = vi.fn().mockResolvedValue({ total: 60000, discountPercent: 0 });
const classify = vi.fn();
const listProducts = vi.fn().mockResolvedValue([product, product2]);
const deps = { appUrl: "https://artprint.example", aiEnabled: true, quote, listProducts, classify };

beforeEach(() => { vi.clearAllMocks(); listProducts.mockResolvedValue([product, product2]); classify.mockResolvedValue(undefined); quote.mockResolvedValue({ total: 60000, discountPercent: 0 }); });

describe("WhatsApp replies use real catalog and quote", () => {
  it("uses SKU and quantity from the store button; no AI call or order", async () => {
    const text = productInquiryMessage({ name: product.name, slug: product.slug, variant: "Negro", sku: "MUG-01", quantity: 3, appUrl: deps.appUrl });
    const result = await planReply({ text, kind: "text", aiAllowed: false }, deps);
    expect(result.variantId).toBe("v1");
    expect(quote).toHaveBeenCalledWith({ variantId: "v1", quantity: 3, technique: "Sublimación", areas: [] });
    expect(result.text).toContain("60.000");
    expect(result.text).toContain("Disponibles al consultar: 8");
    expect(classify).not.toHaveBeenCalled();
  });
  it("does not promise availability or a quote if requested quantity exceeds stock", async () => {
    const result = await planReply({ text: "Referencia: MUG-01\nCantidad: 10", kind: "text", aiAllowed: true }, deps);
    expect(result.handoff).toBe(true);
    expect(result.text).toContain("Disponibles: 8");
    expect(quote).not.toHaveBeenCalled();
  });
  it("never calls AI before explicit consent", async () => {
    const result = await planReply({ text: "busco un regalo", kind: "text", aiAllowed: false }, deps);
    expect(classify).not.toHaveBeenCalled();
    expect(result.text).toContain("ACEPTO IA");
  });
  it("accepts an AI-selected SKU only from the matched catalog candidates", async () => {
    classify.mockResolvedValue({ intent: "PRODUCT", sku: "MUG-02" });
    const result = await planReply({ text: "mugs para regalo", kind: "text", aiAllowed: true }, deps);
    expect(result.variantId).toBe("v2");
    expect(result.text).toContain("Existencias por confirmar");
    expect(result.aiUsed).toBe(true);
    classify.mockResolvedValue({ intent: "PRODUCT", sku: "FAKE" });
    const invalid = await planReply({ text: "mugs para regalo", kind: "text", aiAllowed: true }, deps);
    expect(invalid.variantId).toBeUndefined();
    expect(invalid.text).not.toContain("FAKE");
  });
  it("hands off private payment queries and non-text messages without consulting AI", async () => {
    expect((await planReply({ text: "¿Ya llegó mi pago?", kind: "text", aiAllowed: true }, deps)).handoff).toBe(true);
    expect((await planReply({ text: "", kind: "image", aiAllowed: true }, deps)).handoff).toBe(true);
    expect(classify).not.toHaveBeenCalled();
    expect(listProducts).not.toHaveBeenCalled();
  });
  it("quotes a follow-up quantity only for the selected variant", async () => {
    const result = await planReply({ text: "y 4", kind: "text", aiAllowed: false, lastVariantId: "v1", lastQuantity: 3 }, deps);
    expect(result.quantity).toBe(4);
    expect(quote).toHaveBeenCalledWith(expect.objectContaining({ variantId: "v1", quantity: 4 }));
  });
});

it.each([
  ["Hola", "Art Print Barranca"],
  ["MUG-01", "café"],
  ["MUG-01 para cumpleaños", "apodo"],
  ["MUG-01 para mi empresa", "iniciales"],
  ["MUG-01 para aniversario", "fecha especial"],
])("offers a relevant sales question for %s without AI", async (text, idea) => {
  const result = await planReply({ text, kind: "text", aiAllowed: false }, deps);
  expect(result.text).toContain(idea);
  expect(result.text).toContain("¿");
  expect(classify).not.toHaveBeenCalled();
  if (text.includes("MUG-01")) expect(result.text).toContain("60.000");
});
