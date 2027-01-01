"use client";

import { whatsappContactUrl } from "@/src/modules/whatsapp/domain/contact";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronRight, LockKeyhole, Minus, Plus, ShoppingBag } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/src/modules/cart/ui/cart-provider";
import { VariantOptions } from "@/components/variant-options";
import { mockupViewLabels, textileViews, variantLabel } from "@/src/modules/catalog/domain/mockup-views";
import type { ProductView } from "@/src/modules/catalog/domain/catalog";
import { primaryPrintAreas } from "@/src/modules/customization/domain/image-fit";
import type { CustomizationSpec } from "@/src/modules/customization/domain/customization";
import type { PriceQuote, QuoteRequest } from "@/src/modules/pricing/domain/price-engine";
import { formatMoney } from "@/src/shared/money";

const DesignEditor = dynamic(() => import("@/src/modules/customization/ui/design-editor"), { ssr: false, loading: () => <div className="editor-loading">Preparando editor…</div> });

export function ProductCustomizer({ whatsappNumber, product, initialVariantId, initialQuantity, editLineId, previewOnly = false }: { whatsappNumber?: string; product: ProductView; initialVariantId?: string; initialQuantity?: number; editLineId?: string; previewOnly?: boolean }) {
  const router = useRouter();
  const { addLine, lines, ready, replaceLine } = useCart();
  const editLine = useMemo(() => editLineId ? lines.find((line) => line.id === editLineId && line.productId === product.id) : undefined, [editLineId, lines, product.id]);
  const hydratedEdit = useRef(false);
  const printAreas=useMemo(()=>{
    const result=primaryPrintAreas(product.printAreas,editLine?.customization?.elements.map(e=>e.printAreaId));
    if (product.categorySlug !== "textiles") return result;
    const order = (view: string) => { const rank=(textileViews as readonly string[]).indexOf(view); return rank < 0 ? textileViews.length : rank; };
    return result.sort((a,b)=>order(a.view)-order(b.view));
  },[product.printAreas,product.categorySlug,editLine]);
  const editorProduct=useMemo(()=>({...product,printAreas}),[product,printAreas]);
  const inquiry = product.id.startsWith("ap27-");
  const [variantId, setVariantId] = useState(product.variants.some((item) => item.id === initialVariantId && (item.available || inquiry || product.categorySlug === "textiles")) ? initialVariantId! : product.variants.find(item=>item.available)?.id ?? (inquiry || product.categorySlug === "textiles" ? product.variants[0]?.id : undefined) ?? "");
  const [quantity, setQuantity] = useState(Math.max(1, Math.min(1000, Math.floor(initialQuantity || 1))));
  const [selectedTechnique, setTechnique] = useState(product.techniques[0] ?? "DTF");
  const [activeAreaId, setActiveAreaId] = useState(printAreas[0]?.id ?? "");
  const [size, setSize] = useState<"SMALL" | "MEDIUM" | "LARGE">("MEDIUM");
  const [elements, setElements] = useState<CustomizationSpec["elements"]>([]);
  const [preview, setPreview] = useState<CustomizationSpec["preview"]>({ width: 600, height: 675 });
  const [designInstructions, setDesignInstructions] = useState("");
  const [receivedQuote, setQuote] = useState<PriceQuote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const variant = product.variants.find((item) => item.id === variantId);
  const onRequest = inquiry && variant && !variant.available;
  const chat = onRequest && whatsappContactUrl(whatsappNumber,
    [`Hola ArtPrint, quiero cotizar ${quantity} × ${product.name} (${variant.name}, ${variant.sku}).`,
     "¿Me confirman precio y disponibilidad?"].join(" "));
  const variantTechnique = product.categorySlug === "textiles" ? variant?.technique : undefined;
  const technique=variantTechnique ?? selectedTechnique;
  const activeArea = printAreas.find((item) => item.id === activeAreaId) ?? printAreas[0];
  const draftKey = `artprint:v01:draft:${editLineId ?? product.id}`;
  const handleEditorChange = useCallback((snapshot: { elements: CustomizationSpec["elements"]; previewDataUrl?: string; width: number; height: number }) => {
    setElements(snapshot.elements);
    setPreview({ dataUrl: snapshot.previewDataUrl, width: snapshot.width, height: snapshot.height });
  }, []);
  const areas = useMemo<QuoteRequest["areas"]>(() => printAreas.flatMap((area) => { const count = elements.filter((element) => element.printAreaId === area.id).length; return count ? [{ areaKey: area.key, size, elementCount: count, hasPersonalizedText: elements.some((element) => element.printAreaId === area.id && element.type === "TEXT") }] : []; }), [elements, printAreas, size]);
  const quoteFingerprint = [product.id, variantId, quantity, technique, ...areas.map((area) => `${area.areaKey}:${area.size}:${area.hasPersonalizedText ? 1 : 0}`)].join("|");
  const quote = variant?.available && receivedQuote?.fingerprint === quoteFingerprint ? receivedQuote : null;
  const configuredViews=printAreas.filter(area=>elements.some(element=>element.printAreaId===area.id));
  const isPhoneCase = product.categorySlug === "carcasas";
  const isTextile = product.categorySlug === "textiles";

  useEffect(() => {
    if (!editLine || hydratedEdit.current) return;
    hydratedEdit.current = true;
    queueMicrotask(() => {
      setVariantId(editLine.variant.id);
      setQuantity(editLine.quantity);
      setTechnique(editLine.technique);
      setDesignInstructions(editLine.customization?.instructions ?? "");
      const firstArea = editLine.areas[0];
      if (firstArea?.size) setSize(firstArea.size);
    });
  }, [editLine]);

  useEffect(() => {
    if (!variantId || !variant?.available) return;
    const controller = new AbortController();
    fetch("/api/pricing/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ variantId, quantity, technique, areas }), signal: controller.signal })
      .then(async (response) => { const data = await response.json() as { quote?: PriceQuote; message?: string }; if (!response.ok || !data.quote) throw new Error(data.message ?? "No pudimos cotizar"); return data.quote; })
      .then((next) => { setQuote(next); setQuoteError(""); })
      .catch((error: Error) => { if (error.name !== "AbortError") { setQuote(null); setQuoteError(error.message); } });
    return () => controller.abort();
  }, [variantId, quantity, technique, areas, variant?.available]);

  function addCustomized() {
    if (!quote || !variant?.available || !activeArea || !elements.length) return;
    const customization: CustomizationSpec = { version: 1, productId: product.id, ...(designInstructions.trim() ? { instructions: designInstructions.trim() } : {}), activeView: activeArea.view, elements, preview };
    const line = { productId: product.id, productSlug: product.slug, productName: product.name, imageUrl: product.imageUrl, variant: { id: variant.id, name: isTextile ? variantLabel(variant) : variant.name, sku: variant.sku }, quantity, technique, areas, customization, quote };
    if (editLine) replaceLine(editLine.id, { ...line, id: editLine.id });
    else addLine(line);
    window.localStorage.removeItem(draftKey);
    router.push("/carrito");
  }

  if (editLineId && !ready) return <div className="page-loader"><span /><p>Recuperando tu diseño…</p></div>;
  if (editLineId && ready && !editLine) return <div className="empty-state container"><h1>No encontramos ese diseño</h1><p>Puede haber sido eliminado del carrito.</p></div>;
  if (!activeArea) return <div className="empty-state"><h1>Este producto aún no tiene áreas configuradas</h1></div>;
  return (
    <div className={`customizer-layout container${isPhoneCase ? " case-customizer-layout" : ""}`}>
      <section className="customizer-workspace">
        <div className="customizer-heading"><div><p className="eyebrow">Estudio ArtPrint</p><h1>Personaliza tu producto</h1></div></div>
        {isTextile && <div className="summary-section textile-variant-picker"><strong>Tela, color y talla</strong>{variant && <p className="product-price textile-base-price" aria-live="polite">Precio base <strong>{formatMoney(product.basePrice+variant.priceModifier)}</strong> <small>COP</small></p>}<VariantOptions variants={product.variants} selected={variantId} onSelect={setVariantId} textile/></div>}
        {printAreas.length>1&&<div className="view-tabs" role="tablist" aria-label="Vista del producto">{printAreas.map((area) => <button role="tab" aria-selected={area.id === activeArea.id} className={area.id === activeArea.id ? "active" : ""} key={area.id} onClick={() => setActiveAreaId(area.id)}>{elements.some(e=>e.printAreaId===area.id)&&<CheckCircle2 size={13} aria-label="Con diseño"/>} {isTextile ? (area.view === "CUSTOM" ? area.mockupName ?? area.name : mockupViewLabels[area.view]) : area.name}</button>)}</div>}
        <DesignEditor key={editLine?.id ?? product.id} product={editorProduct} area={activeArea} variantColor={variant?.colorHex} initialElements={editLine?.customization?.elements} draftKey={draftKey} previewOnly={previewOnly} onChange={handleEditorChange} />
      </section>
      <aside className="customizer-summary">
        <div className="summary-card"><p className="summary-kicker">Configuración</p><h2>{product.name}</h2>{!isTextile && product.variants.length>1 && <div className="summary-section"><label>Variante</label><VariantOptions inquiry={inquiry} variants={product.variants} selected={variantId} onSelect={setVariantId}/></div>}{(variantTechnique || product.techniques.length>1)&&<div className="summary-section"><label htmlFor="technique">Técnica</label><select id="technique" value={technique} disabled={Boolean(variantTechnique)} onChange={(event) => setTechnique(event.target.value)}>{(variantTechnique?[variantTechnique]:product.techniques).map((item) => <option key={item}>{item}</option>)}</select></div>}<div className="summary-section summary-quantity"><label>Cantidad</label><div className="quantity-control"><button onClick={() => setQuantity((value) => Math.max(1, value - 1))}><Minus size={15} /></button><input type="number" value={quantity} min="1" max="1000" aria-label="Cantidad" onChange={(event) => setQuantity(Math.max(1, Math.min(1000, Math.floor(Number(event.target.value) || 1))))} /><button onClick={() => setQuantity((value) => Math.min(1000, value + 1))}><Plus size={15} /></button></div></div>{!onRequest && <div className="summary-section design-instructions"><label htmlFor="design-instructions">Nota para el pedido (opcional)</label><textarea id="design-instructions" value={designInstructions} maxLength={1000} rows={4} onChange={(event) => setDesignInstructions(event.target.value)} placeholder="Escribe una indicación si la necesitas." /><small>{designInstructions.length}/1000 · El equipo verá esta nota junto con tu diseño.</small></div>}</div>
        {configuredViews.length>0&&<div className="summary-card"><h2>Revisa tu diseño</h2><p>{configuredViews.length} {configuredViews.length===1?"vista personalizada":"vistas personalizadas"}. Toca cada una para revisarla antes de agregar.</p><div className="view-review-list">{configuredViews.map(area=><button type="button" className="button button-secondary" key={area.id} onClick={()=>{setActiveAreaId(area.id);document.querySelector(".view-tabs")?.scrollIntoView({behavior:"smooth",block:"center"});}}><CheckCircle2 size={15}/>{area.mockupName??area.name}</button>)}</div></div>}
        {onRequest ? <div className="summary-card">
          <h2>Por encargo · {formatMoney((product.basePrice+variant.priceModifier)*quantity)} COP aprox.</h2>
          <p>La vista es ilustrativa. Descárgala y adjúntala junto con la foto original en WhatsApp. El enlace solo envía los datos del producto.</p>
          {elements.length>0 && preview?.dataUrl && <a className="button button-secondary" download={variant.sku+".jpg"} href={preview.dataUrl}>Descargar vista previa</a>}
          {chat && <a className="button button-gradient" href={chat} target="_blank" rel="noreferrer">Cotizar por WhatsApp</a>}
        </div> : <div className="summary-card price-card"><div className="price-heading"><span>Cotización en tiempo real</span><LockKeyhole size={16} /></div>{quote ? <><div className="price-lines">{quote.lines.filter((line) => line.kind !== "DISCOUNT").map((line) => <div key={line.code}><span>{line.label}</span><span>{formatMoney(line.amount)}</span></div>)}{quote.discountTotal > 0 && <div className="discount-line"><span>Descuento volumen</span><span>−{formatMoney(quote.discountTotal)}</span></div>}</div><div className="price-total"><div><span>Total</span><small>IVA incluido si aplica</small></div><strong>{formatMoney(quote.total)}</strong></div></> : <div className="price-skeleton">{variant?.available ? "Actualizando precio…" : "Combinación sin existencias"}</div>}{quoteError && <p className="inline-alert">{quoteError}</p>}<button className="button button-gradient button-block" disabled={!quote||!variant?.available||!elements.length} onClick={addCustomized}><ShoppingBag size={18} /> {editLine ? "Guardar cambios" : "Agregar al carrito"} <ChevronRight size={17} /></button><div className="summary-trust"><span><CheckCircle2 size={15} /> Diseño guardado automáticamente</span></div></div>}
      </aside>
      {!onRequest && <div className="mobile-customizer-bar"><div><span>{editLine ? "Guardar diseño" : "Total"}</span><strong>{quote ? formatMoney(quote.total) : variant?.available ? "Calculando…" : "Sin stock"}</strong></div><button className="button button-gradient" disabled={!quote||!variant?.available||!elements.length} onClick={addCustomized}><ShoppingBag size={17} /> {editLine ? "Guardar" : "Agregar"}</button></div>}
    </div>
  );
}
