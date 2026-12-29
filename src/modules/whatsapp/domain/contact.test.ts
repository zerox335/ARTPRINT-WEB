import { productInquiryMessage, whatsappContactUrl } from "./contact";

describe("WhatsApp product contact", () => {
  it("hides contact when the actual number is missing or invalid", () => {
    expect(whatsappContactUrl(undefined, "Hola")).toBeUndefined();
    expect(whatsappContactUrl("+573001234567", "Hola")).toBeUndefined();
  });

  it("encodes the selected product, variant, quantity and public product URL", () => {
    const message = productInquiryMessage({ name: "Mug & café", slug: "mug-magico", variant: "Negro", sku: "MUG-01", quantity: 3, appUrl: "https://artprint.example" });
    const url = new URL(whatsappContactUrl("573001234567", message)!);
    expect(url.hostname).toBe("wa.me");
    expect(url.pathname).toBe("/573001234567");
    expect(url.searchParams.get("text")).toContain("Mug & café");
    expect(url.searchParams.get("text")).toContain("Variante: Negro");
    expect(url.searchParams.get("text")).toContain("Cantidad: 3");
    expect(url.searchParams.get("text")).toContain("https://artprint.example/productos/mug-magico");
  });
});
