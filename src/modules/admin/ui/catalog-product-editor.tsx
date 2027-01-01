"use client";

import Image from "next/image";
import Link from "next/link";
import { Eye, ImagePlus, Plus, Save, Shapes, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/src/shared/money";
import { useState, type FormEvent } from "react";
import { AdminImageUploader } from "@/src/modules/admin/ui/admin-image-uploader";
import type { MaskGeometry, PrintMask } from "@/src/modules/catalog/domain/print-mask";
import { VisualAreaCalibrator, type VisualExclusion } from "@/src/modules/admin/ui/visual-area-calibrator";

import { mockupViewLabels as viewLabels, defaultTextileColorMask, type MockupView } from "@/src/modules/catalog/domain/mockup-views";
import { TextileViewButtons, TextileColorMaskEditor } from "./textile-mockup-controls";
import { textileTemplates, textileCombinationKey, colorHexForName, shirtFabricPrice, MAX_CATALOG_VARIANTS } from "@/src/modules/catalog/domain/textile-presets";
import { TextileFabricField, TextileVariantPresets, type TextilePresetCombination } from "./textile-variant-presets";
type GalleryDraft = { key: string; url: string; assetId?: string; name: string; width: number; height: number };
type AreaDraft = MaskGeometry & { key: string; id?: string; name: string; x: number; y: number; width: number; height: number; realWidthCm: number; realHeightCm: number; allowOverflow: boolean; exclusions: VisualExclusion[] };
type MockupDraft = { key: string; id?: string; name: string; view: MockupView; imageUrl: string; assetId?: string; widthPx: number; heightPx: number; colorMask?: PrintMask; areas: AreaDraft[]; selectedAreaKey: string };
type VariantDraft = { key: string; id?: string; sku: string; name: string; color?: string; colorHex?: string; size?: string; material?: string; technique?: string; priceModifier: number; active: boolean; trackInventory: boolean; quantity: number; reserved?: number; inventoryVersion?: string };

export type AdminProductEditorData = {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  productType: "TEXTILE" | "CASE" | "DRINKWARE" | "ACCESSORY" | "OTHER";
  shortDescription: string;
  description: string;
  basePrice: number;
  costPrice?: number;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  featured: boolean;
  customizable: boolean;
  brand?: string;
  series?: string;
  deviceModel?: string;
  badge?: string;
  leadTime: string;
  techniques: string[];
  highlights: string[];
  readyMade: boolean;
  designTheme?: string;
  designTags: string[];
  gallery: GalleryDraft[];
  variants: VariantDraft[];
  mockups: MockupDraft[];
};


function optional(value: FormDataEntryValue | null) { const text = String(value ?? "").trim(); return text || undefined; }
function list(value: FormDataEntryValue | null) { return String(value ?? "").split(/[,\n]/).map((item) => item.trim()).filter(Boolean); }
function numeric(value: FormDataEntryValue | null, fallback = 0) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : fallback; }
function key() { return crypto.randomUUID(); }
function newArea(index: number): AreaDraft { const areaKey = key(); return { key: areaKey, name: index ? `Área ${index + 1}` : "Área principal", x: 30, y: 20, width: 40, height: 55, realWidthCm: 20, realHeightCm: 28, allowOverflow: false, shape: "RECTANGLE", exclusions: [] }; }
function newMockup(view: MockupView): MockupDraft { const area = { ...newArea(0), name: viewLabels[view] }; return { key: key(), name: viewLabels[view], view, imageUrl: "", widthPx: 1024, heightPx: 1024, areas: [area], selectedAreaKey: area.key }; }
function templateMockup(template: typeof textileTemplates[number], existing?:MockupDraft):MockupDraft {
  const area={...newArea(0),...template.area,name:template.name};
  return {...(existing??newMockup(template.view)),name:template.name,view:template.view,imageUrl:template.url,assetId:undefined,widthPx:template.width,heightPx:template.height,colorMask:defaultTextileColorMask(template.url),areas:[area],selectedAreaKey:area.key};
}
function newVariant(index: number, productSlug: string, textileBase?: VariantDraft): VariantDraft { return { key: key(), sku: `AP-${productSlug.toUpperCase().slice(0, 38)}-${key().slice(0, 8).toUpperCase()}`, name: textileBase ? `Color ${index + 1}` : `Variante ${index + 1}`, colorHex: "#ffffff", size: textileBase?.size, material: textileBase?.material, technique: textileBase?.technique, priceModifier: textileBase?.priceModifier ?? 0, active: !textileBase, trackInventory: Boolean(textileBase), quantity: 0 }; }

function NumberField({ label, value, suffix = "%", min = 0, max = 100, onChange }: { label: string; value: number; suffix?: string; min?: number; max?: number; onChange: (value: number) => void }) {
  return <label>{label}<span><input type="number" value={value} min={min} max={max} step="0.1" onChange={(event) => onChange(Number(event.target.value))} /><small>{suffix}</small></span></label>;
}

export function CatalogProductEditor({ initial, categories }: { initial: AdminProductEditorData; categories: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [status, setStatus] = useState(initial.status);
  const [price, setPrice] = useState(String(initial.basePrice || ""));
  const [savedSlug, setSavedSlug] = useState("");
  const [productType,setProductType]=useState(initial.productType);
  const finalPrices = productType === "TEXTILE" || initial.id.startsWith("ap27-");
  const [gallery, setGallery] = useState(initial.gallery);
  const [variants, setVariants] = useState(initial.variants);
  const [variantFabricFilter, setVariantFabricFilter] = useState("");
  const [variantSizeFilter, setVariantSizeFilter] = useState("");
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkStock, setBulkStock] = useState("");
  const [variantPage, setVariantPage] = useState(0);
  const fabrics = [...new Set(variants.map(v=>v.material ?? "").filter(Boolean))];
  const sizes = [...new Set(variants.map(v=>v.size ?? "").filter(Boolean))];
  const visibleVariants = productType === "TEXTILE" ? variants.filter(v=>(!variantFabricFilter || v.material===variantFabricFilter) && (!variantSizeFilter || v.size===variantSizeFilter)) : variants;
  const bulkStockTargets = visibleVariants.filter(variant => variant.active);
  const pageSize=24;
  const pageCount=Math.max(1,Math.ceil(visibleVariants.length/pageSize));
  const activePage=Math.min(variantPage,pageCount-1);
  const pageVariants=productType==="TEXTILE"?visibleVariants.slice(activePage*pageSize,(activePage+1)*pageSize):visibleVariants;
  const [mockups, setMockups] = useState<MockupDraft[]>(() => initial.mockups.map(mockup => ({...mockup, colorMask: mockup.colorMask ?? (initial.productType === "TEXTILE" ? defaultTextileColorMask(mockup.imageUrl) : undefined)})));
  const [busy, setBusy] = useState(false);
  const [pendingUploads, setPendingUploads] = useState(0);
  const changeUploads = (delta: number) => setPendingUploads(n => Math.max(0, n + delta));
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);

  function updateVariant(variantKey: string, updates: Partial<VariantDraft>) { setVariants((current) => current.map((variant) => variant.key === variantKey ? { ...variant, ...updates } : variant)); }
  function updateMockup(mockupKey: string, update: (mockup: MockupDraft) => MockupDraft) { setMockups((current) => current.map((mockup) => mockup.key === mockupKey ? update(mockup) : mockup)); }
  function updateArea(mockupKey: string, areaKey: string, update: (area: AreaDraft) => AreaDraft) { updateMockup(mockupKey, (mockup) => ({ ...mockup, areas: mockup.areas.map((area) => area.key === areaKey ? update(area) : area) })); }

  function applyBulkStock() {
    const quantity = Number(bulkStock);
    if (!bulkStock.trim() || !Number.isSafeInteger(quantity) || quantity < 0 || quantity > 10000000 || !bulkStockTargets.length) return;
    if (bulkStockTargets.some(variant => (variant.reserved ?? 0) > quantity)) {
      setMessage("La cantidad es inferior a las reservas de alguna variante. Ajusta el inventario sin afectar pedidos existentes.");
      setSaved(false);
      return;
    }
    const keys = new Set(bulkStockTargets.map(variant => variant.key));
    setVariants(current => current.map(variant => keys.has(variant.key) ? { ...variant, quantity, trackInventory: true } : variant));
    setMessage(`Inventario preparado: ${quantity} unidades físicas para ${keys.size} variantes activas. Guarda los cambios.`);
    setSaved(false);
  }

  function addTextilePresets(combinations:TextilePresetCombination[]) {
    const keys=new Set(variants.map(textileCombinationKey));
    const added:VariantDraft[]=[];
    for(const combo of combinations){
      const identity=textileCombinationKey(combo);
      if(keys.has(identity))continue;
      keys.add(identity);
      added.push({...newVariant(variants.length+added.length,initial.slug,variants[0]),...combo,name:[combo.color,combo.size,combo.material].join(" / "),active:true,trackInventory:true,quantity:0,priceModifier:(shirtFabricPrice(combo.material) ?? Number(price))-Number(price),technique:combo.material.toLocaleLowerCase("es").includes("algodón")?"DTF":undefined});
    }
    if(variants.length+added.length>MAX_CATALOG_VARIANTS){setMessage("Hay un máximo de 250 variantes por producto. Elige menos combinaciones.");setSaved(false);return;}
    setVariantFabricFilter("");setVariantSizeFilter("");setVariantPage(0);setVariants(current=>[...current,...added]);setMessage(added.length? "Combinaciones preparadas. Revisa precio, técnica y stock antes de guardar.":"Esas combinaciones ya existen.");setSaved(false);
  }
  function loadTextileTemplates() {
    setMockups(current=>{
      const next=[...current];
      for(const template of textileTemplates){
        const i=next.findIndex(view=>view.view===template.view);
        if(i<0)next.push(templateMockup(template));
        else if(!next[i]!.imageUrl)next[i]=templateMockup(template,next[i]);
      }
      return next;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || pendingUploads > 0) return; setBusy(true); setMessage(""); setSaved(false);
    try {
      if (!gallery.length) throw new Error("El producto necesita al menos una fotografía");
      if (!variants.length) throw new Error("El producto necesita al menos una variante");
      if (mockups.some((mockup) => !mockup.imageUrl && !mockup.assetId)) throw new Error("Cada vista necesita una imagen base");
      const form = new FormData(event.currentTarget);
      const payload = {
        name: String(form.get("name")), slug: String(form.get("slug")), categoryId: String(form.get("categoryId")), productType: String(form.get("productType")),
        shortDescription: String(form.get("shortDescription")), description: String(form.get("description")), basePrice: numeric(form.get("basePrice")), costPrice: optional(form.get("costPrice")) ? numeric(form.get("costPrice")) : undefined,
        status: String(form.get("status")), featured: form.get("featured") === "on", customizable: form.get("customizable") === "on",
        brand: optional(form.get("brand")), series: optional(form.get("series")), deviceModel: optional(form.get("deviceModel")), badge: optional(form.get("badge")), leadTime: String(form.get("leadTime")), techniques: list(form.get("techniques")), highlights: list(form.get("highlights")),
        readyMade: form.get("readyMade") === "on", designTheme: optional(form.get("designTheme")), designTags: list(form.get("designTags")),
        gallery: gallery.map((image) => image.assetId ? { assetId: image.assetId } : { url: image.url }),
        variants: variants.map((variant) => { const { key: draftKey, ...payload } = variant; void draftKey; return payload; }),
        mockups: mockups.map((mockup) => ({ id: mockup.id, name: mockup.name, view: mockup.view, ...(mockup.assetId ? { assetId: mockup.assetId } : { url: mockup.imageUrl }), widthPx: mockup.widthPx, heightPx: mockup.heightPx, colorMask: productType === "TEXTILE" ? mockup.colorMask : undefined, printAreas: [mockup.areas.find(area=>area.key===mockup.selectedAreaKey)??mockup.areas[0]!].map((area) => { const { key: areaKey, exclusions, ...areaPayload } = area; void areaKey; return { ...areaPayload, allowOverflow:false, exclusions: exclusions.map((exclusion) => { const { key: exclusionKey, ...exclusionPayload } = exclusion; void exclusionKey; return exclusionPayload; }) }; }) })),
      };
      const response = await fetch(`/api/admin/products/${encodeURIComponent(initial.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const body = await response.json() as { product?: { slug: string }; message?: string; issues?: Array<{ path: string; message: string }> };
      if (!response.ok || !body.product) throw new Error(body.issues?.[0] ? `${body.issues[0].path}: ${body.issues[0].message}` : body.message ?? "No pudimos guardar los cambios");
      setSavedSlug(payload.status === "ACTIVE" ? body.product.slug : ""); setMessage(body.message ?? "Producto actualizado"); setSaved(true); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "No pudimos guardar los cambios"); }
    finally { setBusy(false); }
  }

  return <form className="catalog-builder" onSubmit={submit}>
    <section id="editar-producto" className="builder-section"><div className="builder-section-title"><span>01</span><div><h2>Producto y publicación</h2><p>Edita la información comercial y decide dónde se muestra.</p></div></div><div className="form-grid">
      <label>Tipo<select name="productType" value={productType} onChange={event=>setProductType(event.target.value as AdminProductEditorData["productType"])}><option value="TEXTILE">Camiseta o textil</option><option value="CASE">Carcasa</option><option value="DRINKWARE">Mug, vaso o termo</option><option value="ACCESSORY">Accesorio</option><option value="OTHER">Otro</option></select></label>
      <label>Nombre<input name="name" required minLength={3} defaultValue={initial.name} /></label>
<label>Categoría<select name="categoryId" defaultValue={initial.categoryId}>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label>
      <label>Precio de venta<input name="basePrice" type="number" min={status === "ACTIVE" ? 1000 : 0} required={status === "ACTIVE"} placeholder="Precio en COP" value={price} onChange={event=>setPrice(event.target.value)} /></label><label>Costo interno<input name="costPrice" type="number" min="0" defaultValue={initial.costPrice} /></label><label>Estado<select name="status" value={status} onChange={event=>setStatus(event.target.value as typeof status)}><option value="ACTIVE">Publicado</option><option value="DRAFT">Borrador</option><option value="ARCHIVED">Archivado</option></select></label><label>Tiempo de entrega<input name="leadTime" defaultValue={initial.leadTime} /></label>
      {productType === "CASE" && <>      <label>Marca<input name="brand" defaultValue={initial.brand} /></label><label>Serie<input name="series" defaultValue={initial.series} /></label><label>Modelo o referencia<input name="deviceModel" defaultValue={initial.deviceModel} /></label></>}
      </div>
      <div aria-live="polite" style={{marginBlock: 16}}>
        <strong>{status === "ACTIVE" ? "Visible en la tienda al guardar" : "Privado · no aparece en la tienda"}</strong>
        {Number(price) < 1000 && <p>Puedes guardar un borrador sin precio. Para publicar, ingresa al menos $1.000 COP.</p>}
        {!variants.some(v => v.active) ? <p>Activa al menos una variante para publicar.</p> :
          !variants.some(v => v.active && (!v.trackInventory || v.quantity > (v.reserved ?? 0))) &&
          <p>Sin unidades disponibles. Revisa las cantidades en el paso 03 antes de vender.</p>}
      </div>
      <details className="catalog-extra"><summary>Descripciones para clientes, enlace y clasificación</summary><div className="form-grid"><label>URL del producto<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={initial.slug} /></label>      <label className="full-field">Descripción corta<input name="shortDescription" required minLength={10} maxLength={220} defaultValue={initial.shortDescription} /></label><label className="full-field">Descripción completa<textarea name="description" required minLength={20} rows={4} defaultValue={initial.description} /></label>
{productType !== "CASE" && <>      <label>Marca<input name="brand" defaultValue={initial.brand} /></label><label>Serie<input name="series" defaultValue={initial.series} /></label><label>Modelo o referencia<input name="deviceModel" defaultValue={initial.deviceModel} /></label></>}<label>Insignia<input name="badge" defaultValue={initial.badge} /></label><label>Técnicas<input name="techniques" defaultValue={initial.techniques.join(", ")} /></label><label>Características<input name="highlights" defaultValue={initial.highlights.join(", ")} /></label>
      </div></details><div className="form-grid"><label className="check-field"><input name="featured" type="checkbox" defaultChecked={initial.featured} /> Destacar en la tienda</label><label className="check-field"><input name="customizable" type="checkbox" defaultChecked={initial.customizable} /> Permitir personalización</label>
    </div></section>

    <details className="builder-section ready-made-admin catalog-extra"><summary>Diseños listos (opcional)</summary><div className="builder-section-title"><span>02</span><div><h2>Diseño listo para elegir</h2><p>Marca productos terminados, como diseños anime, cumpleaños o parejas.</p></div></div><div className="form-grid"><label className="check-field full-field"><input name="readyMade" type="checkbox" defaultChecked={initial.readyMade} /> Mostrar este producto en la pestaña Diseños listos</label><label>Tema<input name="designTheme" defaultValue={initial.designTheme} placeholder="Anime" /></label><label>Etiquetas<input name="designTags" defaultValue={initial.designTags.join(", ")} placeholder="dragón, juvenil, colores vivos" /></label></div></details>

    <section className="builder-section"><div className="builder-section-title"><span>03</span><div><h2>Variantes e inventario</h2><p>{productType === "TEXTILE" ? "Selecciona tela, color y talla. Cada combinación tiene precio y existencias propios." : "Edita tallas, colores, capacidades, materiales, precios y existencias."}</p></div></div>{productType === "TEXTILE" && <div className="form-grid textile-admin-filter"><label>Filtrar por tela<select value={variantFabricFilter} onChange={e=>{setVariantFabricFilter(e.target.value);setBulkPrice("");setVariantPage(0);}}><option value="">Todas las telas</option>{fabrics.map(f=><option key={f}>{f}</option>)}</select></label><label>Filtrar por talla<select value={variantSizeFilter} onChange={e=>{setVariantSizeFilter(e.target.value);setVariantPage(0);}}><option value="">Todas las tallas</option>{sizes.map(s=><option key={s}>{s}</option>)}</select></label>{variantFabricFilter && <><label>Precio de toda esta tela (COP)<input type="number" min="1000" value={bulkPrice} placeholder="Ej. 60000" onChange={e=>setBulkPrice(e.target.value)} /></label><button className="button button-secondary" type="button" disabled={busy || Number(bulkPrice)<1000 || !Number.isSafeInteger(Number(bulkPrice))} onClick={()=>{setVariants(current=>current.map(v=>v.material===variantFabricFilter?{...v,priceModifier:Number(bulkPrice)-Number(price)}:v));setMessage("Precio aplicado a todas las tallas y colores de esta tela. Guarda los cambios.");setSaved(false);}}>Aplicar precio a esta tela</button></>}<label>Unidades físicas por variante<input type="number" min="0" max="10000000" step="1" value={bulkStock} placeholder="Ej. 10" onChange={e=>setBulkStock(e.target.value)}/></label><button className="button button-secondary" type="button" disabled={busy || !bulkStock.trim() || !Number.isSafeInteger(Number(bulkStock)) || Number(bulkStock)<0 || Number(bulkStock)>10000000 || !bulkStockTargets.length} onClick={applyBulkStock}>Aplicar inventario a {bulkStockTargets.length} variantes activas</button><small>La cantidad se aplica a todas las variantes activas de los filtros, no solo a esta página. Las ocultas no cambian.</small><small>{visibleVariants.length} de {variants.length} variantes</small></div>}<div className="admin-variant-list">{pageVariants.map((variant, index) => <details key={variant.key} className="admin-variant-editor" open={variants.length<=3 ? true : undefined}><summary className="admin-mockup-head"><span>{variant.name} · {formatMoney(Number(price)+variant.priceModifier)} COP · {variant.active ? variant.trackInventory ? Math.max(0,variant.quantity-(variant.reserved??0))+" disponibles" : "Sin control de stock" : "Oculta"}</span></summary><div className="admin-mockup-head"><div><span>Variante {index + 1 + (productType === "TEXTILE" ? activePage*pageSize : 0)}</span><h3>{variant.name}</h3></div>{variants.length > 1 && <button type="button" onClick={() => setVariants((current) => current.filter((item) => item.key !== variant.key))}><Trash2 size={16} /> Quitar</button>}</div><div className="form-grid"><label>SKU<input value={variant.sku} onChange={(event) => updateVariant(variant.key, { sku: event.target.value.toUpperCase() })} /></label><label>{productType === "CASE" ? "Tipo de carcasa" : "Nombre de variante"}<input value={variant.name} onChange={(event) => updateVariant(variant.key, { name: event.target.value })} /></label><label>Color<input value={variant.color ?? ""} onChange={(event) => updateVariant(variant.key, { color: event.target.value || undefined, ...(productType === "TEXTILE" && colorHexForName(event.target.value) ? {colorHex:colorHexForName(event.target.value)} : {}), ...(productType === "TEXTILE" && !variant.id ? { name: [event.target.value, variant.size].filter(Boolean).join(" / ") || "Nuevo color" } : {}) })} /></label><label>Color visual<input type="color" value={variant.colorHex ?? "#ffffff"} onChange={(event) => updateVariant(variant.key, { colorHex: event.target.value })} /></label>{productType !== "CASE" && <label>{productType === "TEXTILE" ? "Talla" : productType === "DRINKWARE" ? "Capacidad" : "Tamaño / medida"}<input value={variant.size ?? ""} onChange={(event) => updateVariant(variant.key, { size: event.target.value || undefined, ...(productType === "TEXTILE" && !variant.id ? { name: [variant.color, event.target.value].filter(Boolean).join(" / ") || "Nueva talla" } : {}) })} /></label>}{productType === "TEXTILE" ? <TextileFabricField value={variant.material} onChange={value=>{const target=shirtFabricPrice(value);updateVariant(variant.key,{material:value||undefined,...(target!==undefined?{priceModifier:target-Number(price)}:{})});}}/> : <label>Material<input value={variant.material ?? ""} onChange={(event) => updateVariant(variant.key, { material: event.target.value || undefined })} /></label>}<label>Técnica<input value={variant.technique ?? ""} onChange={(event) => updateVariant(variant.key, { technique: event.target.value || undefined })} /></label><label>{finalPrices ? "Precio final (COP)" : "Ajuste de precio"}<input type="number" min={finalPrices ? 0 : undefined} value={finalPrices ? Number(price)+variant.priceModifier : variant.priceModifier} onChange={(event) => updateVariant(variant.key, { priceModifier: Number(event.target.value)-(finalPrices ? Number(price) : 0) })} /></label><label>Unidades físicas{variant.trackInventory && <small>{variant.reserved ?? 0} reservadas · {Math.max(0, variant.quantity - (variant.reserved ?? 0))} disponibles</small>}<input type="number" min={variant.reserved ?? 0} value={variant.quantity} onChange={(event) => updateVariant(variant.key, { quantity: Number(event.target.value) })} /></label><label className="check-field"><input type="checkbox" checked={variant.active} onChange={(event) => updateVariant(variant.key, { active: event.target.checked })} /> Disponible</label><label className="check-field"><input type="checkbox" checked={variant.trackInventory} onChange={(event) => updateVariant(variant.key, { trackInventory: event.target.checked })} /> Controlar inventario</label></div></details>)}</div>{productType==="TEXTILE" && pageCount>1 && <div className="catalog-pagination"><button className="button button-secondary" type="button" disabled={activePage===0} onClick={()=>setVariantPage(activePage-1)}>Anterior</button><span>Página {activePage+1} de {pageCount}</span><button className="button button-secondary" type="button" disabled={activePage+1>=pageCount} onClick={()=>setVariantPage(activePage+1)}>Siguiente</button></div>}<button className="button button-secondary" type="button" disabled={busy || variants.length >= MAX_CATALOG_VARIANTS} onClick={() => {setVariantFabricFilter("");setVariantSizeFilter("");setVariantPage(Math.floor(variants.length/pageSize));setVariants((current) => [...current, newVariant(current.length, initial.slug, productType === "TEXTILE" ? current[0] : undefined)]);}}><Plus size={17} /> {productType === "TEXTILE" ? "Agregar color / talla" : "Agregar variante"}</button>{productType === "TEXTILE" && <TextileVariantPresets disabled={busy||variants.length>=MAX_CATALOG_VARIANTS} onAdd={addTextilePresets}/>}</section>

    <section className="builder-section"><div className="builder-section-title"><span>04</span><div><h2>1. Foto de referencia</h2><p>La portada comercial es independiente del mockup editable.</p></div></div>
      <AdminImageUploader disabled={busy} onUploadChange={changeUploads} label="Foto de referencia" hint="Conversión y optimización automática." value={gallery[0] ? {...gallery[0], id: gallery[0].assetId ?? gallery[0].key, mimeType: ""} : undefined} onUploaded={asset=>setGallery(current=>[{key:key(),assetId:asset.id,url:asset.url,name:asset.name,width:asset.width,height:asset.height},...current.slice(1)])}/>
      {gallery.length > 1 && <details className="catalog-extra"><summary>Imágenes adicionales existentes ({gallery.length - 1})</summary><div className="admin-gallery-list">{gallery.slice(1).map(image=><div key={image.key}><Image unoptimized src={image.url} alt={image.name} width={image.width} height={image.height}/><button type="button" onClick={()=>setGallery(current=>current.filter(item=>item.key!==image.key))} aria-label="Quitar imagen adicional"><Trash2 size={15}/></button></div>)}</div></details>}
    </section>

    <section id="editar-mockup" className="builder-section"><div className="builder-section-title"><span>05</span><div><h2>2. Mockup personalizable</h2><p>Configura la superficie completa que el cliente puede personalizar y el recorte que debe quedar libre.</p></div></div>{productType === "TEXTILE" && <div className="catalog-extra"><button type="button" className="button button-secondary" disabled={busy||pendingUploads>0} onClick={loadTextileTemplates}><ImagePlus size={16}/> Completar con vistas de camiseta base</button><p className="editor-hint">Solo completa las vistas que falten o no tengan imagen. Conserva tus fotos y áreas ya calibradas.</p></div>}<div className="admin-mockup-list">{mockups.map((mockup, mockupIndex) => {
      const selectedArea = mockup.areas.find((area) => area.key === mockup.selectedAreaKey) ?? mockup.areas[0]!;
      return <article className="admin-mockup-editor" key={mockup.key}><div className="admin-mockup-head"><div><span>Vista {mockupIndex + 1}</span><h3>{mockup.name}</h3></div>{mockups.length > 1 && <button type="button" onClick={() => setMockups((current) => current.filter((item) => item.key !== mockup.key))}><Trash2 size={16} /> Quitar vista</button>}</div><div className="admin-mockup-grid"><div>
        <AdminImageUploader disabled={busy} onUploadChange={changeUploads} label={mockup.imageUrl ? "Reemplazar imagen base" : "Cargar imagen base"} hint={productType === "TEXTILE" ? "Sube la foto blanca y centrada correspondiente a esta vista. Preferiblemente sin fondo." : "Usa el producto vacío y centrado."} value={mockup.imageUrl ? {id:mockup.assetId??mockup.key,url:mockup.imageUrl,name:mockup.name,mimeType:"",width:mockup.widthPx,height:mockup.heightPx}:undefined} onUploaded={(asset) => updateMockup(mockup.key, (current) => ({ ...current, assetId: asset.id, imageUrl: asset.url, widthPx: asset.width, heightPx: asset.height, colorMask: undefined }))} />
        {mockup.imageUrl && <VisualAreaCalibrator key={selectedArea.key} src={mockup.imageUrl} alt={`Previsualización de ${mockup.name}`} width={mockup.widthPx} height={mockup.heightPx} area={selectedArea} onAreaChange={(next) => updateArea(mockup.key, selectedArea.key, (area) => ({ ...area, ...next }))} exclusions={selectedArea.exclusions} onExclusionsChange={(exclusions)=>updateArea(mockup.key,selectedArea.key,area=>({...area,exclusions}))} />}
        {productType === "TEXTILE" && mockup.imageUrl && <TextileColorMaskEditor src={mockup.imageUrl} width={mockup.widthPx} height={mockup.heightPx} mask={mockup.colorMask} onChange={colorMask=>updateMockup(mockup.key,current=>({...current,colorMask}))}/>}
      </div><div className="admin-area-controls">{(productType!=="CASE"||mockups.length>1)&&<div className="form-grid"><label>Nombre de vista<input value={mockup.name} onChange={(event) => updateMockup(mockup.key, (current) => ({ ...current, name: event.target.value }))} /></label><label>Orientación<select value={mockup.view} onChange={(event) => updateMockup(mockup.key, (current) => ({ ...current, view: event.target.value as MockupView }))}>{Object.entries(viewLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>}
        {mockup.areas.length>1&&<label className="legacy-mask-choice">Área editable que conservarás<select value={selectedArea.key} onChange={event=>updateMockup(mockup.key,current=>({...current,selectedAreaKey:event.target.value}))}>{mockup.areas.map(area=><option key={area.key} value={area.key}>{area.name}</option>)}</select><small>Al guardar, las otras áreas de esta misma vista dejarán de ofrecerse a nuevos clientes.</small></label>}
        <p className="admin-control-label">Tamaño real de impresión</p>
        <div className="admin-coordinate-grid"><NumberField label="Ancho real" suffix="cm" max={300} value={selectedArea.realWidthCm} onChange={value=>updateArea(mockup.key,selectedArea.key,area=>({...area,realWidthCm:value}))}/><NumberField label="Alto real" suffix="cm" max={300} value={selectedArea.realHeightCm} onChange={value=>updateArea(mockup.key,selectedArea.key,area=>({...area,realHeightCm:value}))}/></div>

      </div></div></article>;
    })}</div>{productType === "TEXTILE" ? <TextileViewButtons mockups={mockups} disabled={busy || pendingUploads > 0 || mockups.length >= 12} onAdd={view => setMockups(current=>current.some(item=>item.view===view)?current:[...current,newMockup(view)])}/> : !mockups.length && <button className="button button-secondary" type="button" onClick={() => setMockups(current=>[...current,(productType==="CASE" ? {...newMockup("BACK"),name:"Posterior"} : newMockup(productType==="DRINKWARE" ? "WRAP" : "FRONT"))])}><ImagePlus size={17} /> Agregar vista</button>}</section>

    <div className="builder-submit"><div>{message && <p className={saved ? "admin-success" : "inline-alert"}>{message}</p>}{saved && savedSlug && <Link href={`/productos/${savedSlug}`} target="_blank"><Eye size={16} /> Ver producto</Link>}</div><div><Link className="button button-secondary" href="/admin/productos">Volver</Link><button className="button button-gradient" disabled={busy || pendingUploads > 0}><Save size={17} /> {pendingUploads > 0 ? "Esperando imágenes…" : busy ? "Guardando…" : status === "DRAFT" ? "Guardar borrador" : status === "ACTIVE" && initial.status !== "ACTIVE" ? "Publicar en la tienda" : "Guardar cambios"}</button></div></div>
    <p className="builder-security"><Shapes size={16} /> Los cambios afectan las vistas que utilizarán los clientes nuevos. Los pedidos existentes conservan su diseño guardado.</p>
  </form>;
}
