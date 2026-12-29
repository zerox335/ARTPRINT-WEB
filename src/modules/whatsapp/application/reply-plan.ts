import type { ProductVariantView, ProductView } from "@/src/modules/catalog/domain/catalog";
import type { QuoteRequest, PriceQuote } from "@/src/modules/pricing/domain/price-engine";
import type { Intent } from "@/src/modules/whatsapp/infrastructure/ai-intent";
import { formatMoney } from "@/src/shared/money";
import { messageCommand, normalized } from "@/src/modules/whatsapp/domain/incoming";

type Candidate = { product: ProductView; variant: ProductVariantView };
export type ReplyPlan = { text?: string; handoff?: boolean; variantId?: string; quantity?: number; aiUsed?: boolean };
type Dependencies = {
  appUrl: string;
  aiEnabled: boolean;
  listProducts: () => Promise<ProductView[]>;
  quote: (request: QuoteRequest) => Promise<PriceQuote>;
  classify: (text: string, candidates: { sku: string; name: string }[]) => Promise<Intent | undefined>;
};
type Input = { text: string; kind: string; aiAllowed: boolean; lastVariantId?: string | null; lastQuantity?: number | null };

const handoff = "Te paso con una persona de ArtPrint para revisar tu solicitud. No voy a confirmar precios especiales, pagos ni fechas hasta que un asesor los verifique.";
const wordsToIgnore = new Set(["hola", "artprint", "quiero", "precio", "precios", "vale", "cuanto", "cuanta", "tienes", "tienen", "comprar", "para", "como", "producto", "productos", "unidad", "unidades", "personalizado", "personalizada", "personalizacion", "disponibilidad", "disponibles", "favor", "puedes", "tengo", "necesito", "cotizacion"]);
const aliases: Record<string, string[]> = { taza: ["mug","taza","vaso"], mug: ["mug","taza"], pocillo: ["mug","taza"], forro: ["carcasa","funda","case"], funda: ["carcasa","funda","case"], camisa: ["camiseta", "textil"], cuadro: ["cuadro","retablo","mdf"], botella: ["termo","botella","caramanola"], llavero: ["llavero"] };

function tokens(text: string): string[] {
  return normalized(text).replace(/https?:\/\/\S+/g, " ").split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !wordsToIgnore.has(word) && !/^\d+$/.test(word)).map((word) => word.endsWith("s") && word.length > 4 ? word.slice(0,-1) : word).slice(0, 18);
}

function explicitQty(text: string): number | undefined {
  const clean = normalized(text);
  const match = clean.match(/\bcantidad\s*:\s*(\d{1,5})\b/) ?? clean.match(/\b(\d{1,5})\s*(?:unidades?|uds?\.?|mugs?|tazas?|camisetas?|termos?|carcasas?|llaveros?|vasos?|retablos?|cuadros?)\b/) ?? clean.match(/^(?:y\s+)?(\d{1,5})\s*(?:\?|$)/);
  if (!match) return;
  return Number(match[1]);
}

function productUrl(product: ProductView, base: string, variant?: ProductVariantView) {
  const url = new URL(`/productos/${encodeURIComponent(product.slug)}`, base);
  if (variant) url.searchParams.set("variant", variant.id);
  return url.toString();
}

function rankCandidates(all: Candidate[], text: string): Candidate[] {
  const parts = tokens(text);
  return all.map((candidate) => {
    const product = normalized([candidate.product.name, candidate.product.slug, candidate.product.categoryName, candidate.product.shortDescription].join(" "));
    const variant = normalized([candidate.variant.name, candidate.variant.color, candidate.variant.size, candidate.variant.material].filter(Boolean).join(" "));
    const score = parts.reduce((sum, word) => {
      const options = aliases[word] ?? [word];
      return sum + (options.some((term) => product.includes(term)) ? 3 : 0) + (options.some((term) => variant.includes(term)) ? 2 : 0);
    }, 0);
    return { candidate, score };
  }).filter((entry) => entry.score > 0).sort((a,b) => b.score - a.score || Number(b.candidate.variant.available) - Number(a.candidate.variant.available)).slice(0,16).map((entry) => entry.candidate);
}

function productChoices(candidates: Candidate[], deps: Dependencies) {
  const distinct = [...new Map(candidates.map((candidate) => [candidate.product.id, candidate.product])).values()].slice(0, 4);
  if (!distinct.length) return `Mira nuestro catálogo de productos personalizados: ${new URL("/catalogo", deps.appUrl)}. Envíame el nombre, modelo y cantidad que buscas, o escribe ASESOR.`;
  return ["Estas opciones de ArtPrint podrían servirte:", ...distinct.map((product) => `• ${product.name}: ${productUrl(product, deps.appUrl)}`), "Dime cuál te interesa, su variante (talla, color o modelo) y la cantidad."].join("\n");
}

async function priceReply(candidate: Candidate, quantity: number, deps: Dependencies): Promise<ReplyPlan> {
  const { product, variant } = candidate;
  const title = `${product.name} — ${variant.name} (ref. ${variant.sku})`;
  const link = productUrl(product, deps.appUrl, variant);
  if (quantity < 1 || quantity > 1000) return { text: handoff, handoff: true, variantId: variant.id };
  if (!variant.available || (variant.availableQuantity !== undefined && variant.availableQuantity < quantity)) {
    return { text: `${title}\nNo hay suficientes unidades para ${quantity} en este momento.${variant.availableQuantity !== undefined ? ` Disponibles: ${variant.availableQuantity}.` : ""}\n${link}\nTe paso con un asesor para confirmar alternativas.`, handoff: true, variantId: variant.id, quantity };
  }
  let quote: PriceQuote;
  try {
    quote = await deps.quote({ variantId: variant.id, quantity, technique: product.techniques[0] ?? "DTF", areas: [] });
  } catch {
    return { text: "No pude verificar el precio o las existencias en este momento. " + handoff, handoff: true, variantId: variant.id, quantity };
  }
  const stock = variant.availableQuantity === undefined ? "Existencias por confirmar con un asesor." : `Disponibles al consultar: ${variant.availableQuantity}.`;
  return { text: [title, `Precio base para ${quantity} unidad(es): ${formatMoney(quote.total)} COP${quote.discountPercent ? ` (descuento ${quote.discountPercent}%)` : ""}.`, stock, "El diseño adicional y envío se cotizan aparte. No es una reserva ni una venta.", link, "Respuesta automática de ArtPrint. Si necesitas una cotización especial, escribe ASESOR."].join("\n"), variantId: variant.id, quantity };
}

export async function planReply(input: Input, deps: Dependencies): Promise<ReplyPlan> {
  if (input.kind !== "text" || !input.text.trim()) return { text: "Recibimos tu mensaje. Un asesor de ArtPrint revisará los archivos o detalles; el asistente no procesa fotos, audios ni pedidos del catálogo.", handoff: true };
  const command = messageCommand(input.text);
  if (command === "STOP") return {};
  if (command === "RESUME") return { text: "Asistente activado. ¿Qué producto personalizado buscas? Si prefieres una persona, escribe ASESOR." };
  if (command === "HUMAN") return { text: handoff, handoff: true };
  if (command === "AI_YES") return { text: deps.aiEnabled ? "Gracias. Ya puedes consultar con ayuda de IA. Te responderé con datos del catálogo de ArtPrint. ¿Qué producto buscas?" : "Por ahora la IA no está conectada, pero puedo ayudarte con el catálogo y un asesor." };
  if (command === "AI_NO") return { text: "Listo, no enviaré tus consultas a la IA. Puedes seguir consultando el catálogo o escribir ASESOR." };

  const clean = normalized(input.text);
  if (/\b(pago|pague|transferencia|comprobante|reembolso|devolucion|reclamo|seguimiento|estado de (?:mi|el) pedido|cedula|tarjeta|cuenta bancaria|contraseña|direccion de entrega|datos personales)\b/.test(clean)) {
    return { text: handoff, handoff: true };
  }
  if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey)[!.\s]*$/.test(clean)) {
    return { text: `¡Hola! Soy el asistente automático de ArtPrint. Dime qué producto buscas y cuántas unidades necesitas. ${new URL("/catalogo", deps.appUrl)}. Escribe ASESOR para hablar con una persona o STOP para dejar de recibir respuestas.${deps.aiEnabled && !input.aiAllowed ? " Si deseas ayuda adicional con IA de OpenAI, escribe ACEPTO IA. Privacidad: " + new URL("/privacidad", deps.appUrl) : ""}` };
  }
  if (/^(gracias|muchas gracias|listo|ok|perfecto)[!.\s]*$/.test(clean)) return { text: "¡Con gusto! Si necesitas algo más, estoy aquí." };

  const products = await deps.listProducts();
  const all = products.flatMap((product) => product.variants.map((variant) => ({ product, variant })));
  const explicitSku = input.text.match(/(?:^|\n)\s*(?:referencia|sku)\s*:\s*([a-z0-9_-]{1,100})/i)?.[1];
  const exactSku = explicitSku ? all.filter(({ variant }) => variant.sku.toLowerCase() === explicitSku.toLowerCase()) : all.filter(({ variant }) => normalized(input.text).split(/[^a-z0-9_-]+/).includes(normalized(variant.sku)));
  let choices = rankCandidates(all, input.text);
  let linkedProduct: ProductView | undefined;
  for (const urlText of input.text.match(/https?:\/\/[^\s]+/g) ?? []) {
    try {
      const url = new URL(urlText);
      if (url.origin !== new URL(deps.appUrl).origin) continue;
      const slug = url.pathname.match(/^\/productos\/([^/]+)\/?$/)?.[1];
      if (!slug) continue;
      linkedProduct = products.find((product) => product.slug === decodeURIComponent(slug));
      if (linkedProduct) break;
    } catch { /* ignore malformed external input */ }
  }
  if (linkedProduct) choices = all.filter(({ product }) => product.id === linkedProduct?.id).slice(0, 16);
  const quantity = explicitQty(input.text);
  const selected = exactSku.length === 1 && (!linkedProduct || exactSku[0]?.product.id === linkedProduct.id) ? exactSku[0] :
    linkedProduct?.variants.length === 1 ? choices[0] :
    /^(?:y\s+)?(?:\d+\s*(?:unidades?|uds?)?|cuanto vale|precio|disponible|hay stock|cuanto cuesta)[?!.\s]*$/.test(clean) ? all.find(({ variant }) => variant.id === input.lastVariantId) : undefined;
  if (selected) return priceReply(selected, quantity ?? (selected.variant.id === input.lastVariantId ? input.lastQuantity : undefined) ?? 1, deps);
  if (explicitSku && !exactSku.length) return { text: "Esa referencia no está publicada actualmente. " + handoff, handoff: true };
  if (/\b(?:diseno a medida|mi foto|mi logo|una foto|un logo|envio|domicilio|cotizacion especial|regalo empresarial|mayorista|personalizar con)\b/.test(clean)) return { text: handoff, handoff: true };
  if (choices.length === 1 && choices[0]) return priceReply(choices[0], quantity ?? 1, deps);
  // An exact product name can show its options without sending data to AI.
  if (choices[0] && new Set(choices.map((c) => c.product.id)).size === 1) {
    const product = choices[0].product;
    return { text: [`${product.name}. Elige una de estas variantes:`, ...choices.slice(0, 6).map(({ variant }) => `• ${variant.name} — ref. ${variant.sku}`), productUrl(product, deps.appUrl), "Envíame la referencia y las unidades."].join("\n") };
  }
  if (deps.aiEnabled && input.aiAllowed) {
    let intent: Intent | undefined;
    try { intent = await deps.classify(input.text, choices.map(({ product, variant }) => ({ sku: variant.sku, name: `${product.name} - ${variant.name}` }))); } catch { /* Safe catalog fallback on model failure. */ }
    if (intent?.intent === "PRODUCT") {
      const candidate = choices.find(({ variant }) => variant.sku === intent?.sku);
      if (candidate) return { ...await priceReply(candidate, quantity ?? 1, deps), aiUsed: true };
    }
    if (intent?.intent === "HUMAN" || intent?.intent === "CUSTOM") return { text: handoff, handoff: true, aiUsed: true };
  }
  const text = productChoices(choices, deps);
  return { text: text + (deps.aiEnabled && !input.aiAllowed ? "\nSi quieres que la IA de OpenAI te ayude a identificar opciones, escribe ACEPTO IA. Privacidad: " + new URL("/privacidad", deps.appUrl) : "") };
}
