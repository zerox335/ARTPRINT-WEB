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

const handoff = "Te paso con una persona de Art Print Barranca para revisar tu solicitud. No voy a confirmar precios especiales, pagos ni fechas hasta que un asesor los verifique.";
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
  return ["Estas opciones de Art Print Barranca podrían servirte:", ...distinct.map((product) => `• ${product.name}: ${productUrl(product, deps.appUrl)}`), "Dime cuál te interesa, su variante (talla, color o modelo) y la cantidad."].join("\n");
}

function designIdea(message: string, product?: ProductView): string {
  if (/\b(cumple|cumpleanos)\b/.test(message)) return "Para su cumpleaños, ¿qué tal su apodo y una frase que siempre dice? ¿Prefieres algo divertido o emotivo?";
  if (/\b(aniversario|pareja|novia|novio)\b/.test(message)) return "Podríamos combinar una fecha especial con una foto de los dos. ¿Qué momento te gustaría recordar?";
  if (/\b(empresa|equipo|negocio|corporativo)\b/.test(message)) return "Podríamos combinar el logo con las iniciales de cada persona. ¿Es para tu equipo o para agradecer a tus clientes?";
  const name = normalized(product?.name ?? "");
  if (/carcasa|funda/.test(name)) return "¿Qué modelo exacto tienes? Podemos ubicar una foto o tus iniciales sin cubrir la cámara.";
  if (/mug|taza|pocillo/.test(name)) return "¿Para quién es el mug? Para acompañar el café, ¿te gusta más una foto o una frase que solo ustedes entiendan?";
  if (/camiseta|camisa/.test(name)) return "¿Es para una celebración en grupo o para ti? Podemos combinar un diseño con un apodo. ¿Qué talla buscas?";
  if (/termo|botella/.test(name)) return "¿Lo usarán en la oficina o para entrenar? Podemos destacar un nombre o las iniciales en su color favorito.";
  if (/llavero/.test(name)) return "¿Es un recuerdo para invitados o un regalo personal? Una fecha corta o unas iniciales se leen bien en un espacio pequeño.";
  if (/cojin/.test(name)) return "¿A quién quieres sorprender? Podemos combinar una foto de su mascota o de la familia con una dedicatoria.";
  return "¿Para quién es y qué celebran? Podemos partir de una foto o una frase especial.";
}

async function priceReply(candidate: Candidate, quantity: number, deps: Dependencies, message: string): Promise<ReplyPlan> {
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
  return { text: [title, `Precio base para ${quantity} unidad(es): ${formatMoney(quote.total)} COP${quote.discountPercent ? ` (descuento ${quote.discountPercent}%)` : ""}.`, stock, "El diseño adicional y envío se cotizan aparte. No es una reserva ni una venta.", link, designIdea(message, product), "Respuesta automática de Art Print Barranca. Si necesitas una cotización especial, escribe ASESOR."].join("\n"), variantId: variant.id, quantity };
}

export async function planReply(input: Input, deps: Dependencies): Promise<ReplyPlan> {
  if (input.kind !== "text" || !input.text.trim()) return { text: "Recibimos tu mensaje. Un asesor de Art Print Barranca revisará los archivos o detalles; el asistente no procesa fotos, audios ni pedidos del catálogo.", handoff: true };
  const command = messageCommand(input.text);
  if (command === "STOP") return {};
  if (command === "RESUME") return { text: "Asistente activado. ¿Qué producto personalizado buscas? Si prefieres una persona, escribe ASESOR." };
  if (command === "HUMAN") return { text: handoff, handoff: true };
  if (command === "AI_YES") return { text: deps.aiEnabled ? "Gracias. Ya puedes consultar con ayuda de IA. Te responderé con datos del catálogo de Art Print Barranca. ¿Qué producto buscas?" : "Por ahora la IA no está conectada, pero puedo ayudarte con el catálogo y un asesor." };
  if (command === "AI_NO") return { text: "Listo, no enviaré tus consultas a la IA. Puedes seguir consultando el catálogo o escribir ASESOR." };

  const clean = normalized(input.text);
  if (/\b(pago|pague|transferencia|comprobante|reembolso|devolucion|reclamo|seguimiento|estado de (?:mi|el) pedido|cedula|tarjeta|cuenta bancaria|contraseña|direccion de entrega|datos personales)\b/.test(clean)) {
    return { text: handoff, handoff: true };
  }
  if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey)[!.\s]*$/.test(clean)) {
    return { text: `¡Hola! Soy el asistente automático de Art Print Barranca. ¿Buscas un regalo, algo para ti o detalles para tu negocio? Cuéntame para quién es y qué celebran. ${new URL("/catalogo", deps.appUrl)}. Escribe ASESOR para hablar con una persona o STOP para dejar de recibir respuestas.${deps.aiEnabled && !input.aiAllowed ? " Si deseas ayuda adicional con IA de OpenAI, escribe ACEPTO IA. Privacidad: " + new URL("/privacidad", deps.appUrl) : ""}` };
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
  if (selected) return priceReply(selected, quantity ?? (selected.variant.id === input.lastVariantId ? input.lastQuantity : undefined) ?? 1, deps, clean);
  if (explicitSku && !exactSku.length) return { text: "Esa referencia no está publicada actualmente. " + handoff, handoff: true };
  if (/\b(?:diseno a medida|mi foto|mi logo|una foto|un logo|envio|domicilio|cotizacion especial|regalo empresarial|mayorista|personalizar con)\b/.test(clean)) return { text: handoff, handoff: true };
  if (choices.length === 1 && choices[0]) return priceReply(choices[0], quantity ?? 1, deps, clean);
  // An exact product name can show its options without sending data to AI.
  if (choices[0] && new Set(choices.map((c) => c.product.id)).size === 1) {
    const product = choices[0].product;
    return { text: [`${product.name}. Elige una de estas variantes:`, ...choices.slice(0, 6).map(({ variant }) => `• ${variant.name} — ref. ${variant.sku}`), productUrl(product, deps.appUrl), designIdea(clean, product), "Envíame la referencia y las unidades."].join("\n") };
  }
  if (deps.aiEnabled && input.aiAllowed) {
    let intent: Intent | undefined;
    try { intent = await deps.classify(input.text, choices.map(({ product, variant }) => ({ sku: variant.sku, name: `${product.name} - ${variant.name}` }))); } catch { /* Safe catalog fallback on model failure. */ }
    if (intent?.intent === "PRODUCT") {
      const candidate = choices.find(({ variant }) => variant.sku === intent?.sku);
      if (candidate) return { ...await priceReply(candidate, quantity ?? 1, deps, clean), aiUsed: true };
    }
    if (intent?.intent === "HUMAN" || intent?.intent === "CUSTOM") return { text: handoff, handoff: true, aiUsed: true };
  }
  const text = choices.length
    ? productChoices(choices, deps) + "\n" + designIdea(clean)
    : designIdea(clean) + "\nCatálogo: " + new URL("/catalogo", deps.appUrl) + "\nEscribe ASESOR para hablar con una persona.";
  return { text: text + (deps.aiEnabled && !input.aiAllowed ? "\nSi quieres que la IA de OpenAI te ayude a identificar opciones, escribe ACEPTO IA. Privacidad: " + new URL("/privacidad", deps.appUrl) : "") };
}
