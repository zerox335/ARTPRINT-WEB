"use client";

import Link from "next/link";
import { Check, MessageCircle, Minus, Plus, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/src/modules/cart/ui/cart-provider";
import { VariantOptions } from "./variant-options";
import { TextileColorPreview } from "./textile-color-preview";
import { variantLabel } from "@/src/modules/catalog/domain/mockup-views";
import type { ProductView } from "@/src/modules/catalog/domain/catalog";
import type { PriceQuote } from "@/src/modules/pricing/domain/price-engine";
import { productInquiryMessage, whatsappContactUrl } from "@/src/modules/whatsapp/domain/contact";
import { formatMoney } from "@/src/shared/money";

export function ProductConfigurator({ product, whatsappNumber, appUrl, initialVariantId }: { product: ProductView; whatsappNumber?: string; appUrl: string; initialVariantId?: string }) {
  const firstVariant = product.variants.find((variant) => variant.id === initialVariantId) ?? product.variants.find((variant) => variant.available) ?? (product.categorySlug === "textiles" ? product.variants[0] : undefined);
  const [variantId, setVariantId] = useState(firstVariant?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [receivedQuote, setQuote] = useState<PriceQuote | null>(null);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);
  const { addLine } = useCart();
  const variant = useMemo(() => product.variants.find((item) => item.id === variantId), [product.variants, variantId]);
  const isTextile = product.categorySlug === "textiles";
  const technique = (isTextile ? variant?.technique : undefined) ?? product.techniques[0] ?? "DTF";
  const front=product.printAreas.find(area=>area.view==="FRONT") ?? product.printAreas[0];
  const quote = receivedQuote?.fingerprint === [product.id, variantId, quantity, technique].join("|") ? receivedQuote : null;
  const whatsapp = whatsappContactUrl(whatsappNumber, productInquiryMessage({ name: product.name, slug: product.slug, variant: variant ? (isTextile ? variantLabel(variant) : variant.name) : undefined, sku: variant?.sku, quantity, appUrl }));

  useEffect(() => {
    if (!variantId || !variant?.available) return;
    const controller = new AbortController();
    fetch("/api/pricing/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ variantId, quantity, technique, areas: [] }), signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error("No pudimos actualizar el precio"); return response.json() as Promise<{ quote: PriceQuote }>; })
      .then((data) => { setQuote(data.quote); setError(""); })
      .catch((caught: unknown) => { if ((caught as Error).name !== "AbortError") { setQuote(null); setError((caught as Error).message); } });
    return () => controller.abort();
  }, [variantId, quantity, technique, variant?.available]);

  function addBasicProduct() {
    if (!quote || !variant?.available) return;
    addLine({ productId: product.id, productSlug: product.slug, productName: product.name, imageUrl: product.imageUrl, variant: { id: variant.id, name: isTextile ? variantLabel(variant) : variant.name, sku: variant.sku }, quantity, technique, areas: [], quote });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2500);
  }

  return (
    <div>
      {isTextile && variant && <p className="product-price" aria-live="polite">Precio base <strong>{formatMoney(product.basePrice + variant.priceModifier)}</strong> <small>COP</small></p>}
      {isTextile&&front&&variant?.colorHex&&<TextileColorPreview area={front} color={variant.colorHex} productName={product.name}/>}
      <div className="option-group"><div className="option-label"><span>{isTextile ? "Elige tela, color y talla" : "Elige una variante"}</span><span>{variant?.sku}</span></div><VariantOptions variants={product.variants} selected={variantId} onSelect={setVariantId} textile={isTextile}/></div>
      <div className="option-group"><div className="option-label"><span>Cantidad</span><span>{quote?.discountPercent ? "Descuento por volumen aplicado" : "Cotización por cantidad"}</span></div><div className="quantity-control"><button onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Restar unidad"><Minus size={15} /></button><input aria-label="Cantidad" type="number" min="1" max="1000" value={quantity} onChange={(event) => setQuantity(Math.max(1, Math.min(1000, Math.floor(Number(event.target.value) || 1))))} /><button onClick={() => setQuantity((value) => Math.min(1000, value + 1))} aria-label="Sumar unidad"><Plus size={15} /></button></div></div>
      {quote && <div className="quote-inline"><span>{quantity} {quantity === 1 ? "unidad" : "unidades"}{quote.discountPercent ? ` · ${quote.discountPercent}% de descuento` : ""}</span><strong>{formatMoney(quote.total)}</strong></div>}
      {!variant?.available && <p className="inline-alert">Esta variante no tiene existencias disponibles.</p>}
      {error && <p className="inline-alert" role="alert">{error}</p>}
      <div className="product-actions"><button className="button button-secondary" onClick={addBasicProduct} disabled={!quote || !variant?.available}>{added ? <><Check size={18} /> Agregado</> : product.readyMade ? "Agregar diseño listo" : "Agregar sin diseño"}</button>{product.customizable && (variant?.available || isTextile && variant) && <Link className="button button-gradient" href={`/personalizar/${product.slug}?variant=${variantId}&quantity=${quantity}`}><Sparkles size={18} /> {!variant?.available ? "Ver personalización" : product.readyMade ? "Añadir personalización" : "Personalizar ahora"}</Link>}{whatsapp && <a className="button button-secondary" style={{ gridColumn: "1 / -1" }} href={whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Consultar por WhatsApp</a>}</div>
      <div className="feature-list"><div><ShieldCheck size={18} /><span>Pago confirmado solo por webhook seguro</span></div><div><Check size={18} /><span>Prueba de diseño antes de producción</span></div><div><Truck size={18} /><span>{product.leadTime} tras aprobación</span></div></div>
    </div>
  );
}
