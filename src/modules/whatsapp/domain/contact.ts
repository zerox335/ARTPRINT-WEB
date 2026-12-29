/** Public contact links only. No API token or customer data is required. */
export function whatsappContactUrl(number: string | undefined, message: string): string | undefined {
  if (!number || !/^[1-9]\d{9,14}$/.test(number)) return undefined;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function productInquiryMessage(input: { name: string; slug: string; variant?: string; sku?: string; quantity: number; appUrl: string }): string {
  const url = new URL(`/productos/${encodeURIComponent(input.slug)}`, input.appUrl);
  return [
    "¡Hola, ArtPrint! Quiero consultar este producto:",
    input.name,
    input.variant ? `Variante: ${input.variant}` : undefined,
    input.sku ? `Referencia: ${input.sku}` : undefined,
    `Cantidad: ${input.quantity}`,
    url.toString(),
    "¿Me confirman el precio, la disponibilidad y el plazo?",
  ].filter(Boolean).join("\n");
}
