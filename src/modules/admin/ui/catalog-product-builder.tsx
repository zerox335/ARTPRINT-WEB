"use client";

import Link from "next/link";
import { Eye, Save, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AdminImageUploader, type AdminUploadedAsset } from "@/src/modules/admin/ui/admin-image-uploader";
import type { MaskGeometry, PrintMask } from "@/src/modules/catalog/domain/print-mask";
import { VisualAreaCalibrator, type VisualExclusion } from "@/src/modules/admin/ui/visual-area-calibrator";

import { mockupViewLabels as viewLabels, type MockupView } from "@/src/modules/catalog/domain/mockup-views";
import { TextileViewButtons, TextileColorMaskEditor } from "./textile-mockup-controls";
import { textileTemplates, colorHexForName } from "@/src/modules/catalog/domain/textile-presets";
import { defaultTextileColorMask } from "@/src/modules/catalog/domain/mockup-views";
import { TextileFabricField } from "./textile-variant-presets";
type AreaDraft = MaskGeometry & { name: string; x: number; y: number; width: number; height: number; realWidthCm: number; realHeightCm: number; allowOverflow: boolean; exclusions: VisualExclusion[] };
type MockupDraft = { id: string; name: string; view: MockupView; asset?: AdminUploadedAsset; templateUrl?:string; colorMask?: PrintMask; area: AreaDraft };


function makeMockup(view: MockupView = "FRONT"): MockupDraft {
  return { id: crypto.randomUUID(), name: viewLabels[view], view, area: { name: viewLabels[view], x: 30, y: 20, width: 40, height: 55, realWidthCm: 20, realHeightCm: 28, allowOverflow: false, shape: "RECTANGLE", exclusions: [] } };
}

function categoryMatchesType(name: string, type: string) {
  const normalized = slugify(name);
  return type==="CASE" ? /carcasa|celular|case|funda/.test(normalized) : type==="TEXTILE" ? /textil|camiseta|ropa/.test(normalized) : type==="DRINKWARE" ? /mug|termo|vaso|taza|caramanola/.test(normalized) : type==="ACCESSORY" ? /accesorio|llavero|lapicero/.test(normalized) : false;
}

function slugify(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function list(value: FormDataEntryValue | null) {
  return String(value ?? "").split(/[,\n]/).map((item) => item.trim()).filter(Boolean);
}

function optional(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  return text || undefined;
}

function number(value: FormDataEntryValue | null, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function AreaNumber({ label, value, suffix = "%", min = 0, max = 100, onChange }: { label: string; value: number; suffix?: string; min?: number; max?: number; onChange: (value: number) => void }) {
  return <label>{label}<span><input type="number" value={value} min={min} max={max} step="0.1" onChange={(event) => onChange(Number(event.target.value))} /><small>{suffix}</small></span></label>;
}

export function CatalogProductBuilder({ categories, reference }: { categories: Array<{ id: string; name: string }>; reference?: { slug: string; brand: string; series: string; model: string } }) {
  const router = useRouter();
  const [textileColor,setTextileColor]=useState("#ffffff");
  const [name, setName] = useState(reference ? `Carcasa ${reference.model}` : "");
  const [slug, setSlug] = useState(reference ? `carcasa-${reference.slug}` : "");
  const [slugEdited, setSlugEdited] = useState(Boolean(reference));
  const [productType, setProductType] = useState(reference ? "CASE" : "");
  const [customizable, setCustomizable] = useState(true);
  const [gallery, setGallery] = useState<AdminUploadedAsset[]>([]);
  const [mockups, setMockups] = useState<MockupDraft[]>(() => [reference ? {...makeMockup(), name:"Posterior", view:"BACK"} : makeMockup()]);
  const [busy, setBusy] = useState(false);
  const [pendingUploads, setPendingUploads] = useState(0);
  const changeUploads = (delta: number) => setPendingUploads(n => Math.max(0, n + delta));
  const [message, setMessage] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const [created, setCreated] = useState<{ id: string; slug: string; status: string }>();
  const [categoryId, setCategoryId] = useState(reference ? categories.find(category=>categoryMatchesType(category.name,"CASE"))?.id ?? "" : "");
  const [readyMade, setReadyMade] = useState(false);

  function updateMockup(id: string, update: (mockup: MockupDraft) => MockupDraft) {
    setMockups((current) => current.map((mockup) => mockup.id === id ? update(mockup) : mockup));
  }

  function loadTextileTemplates() {
    setMockups(current=>{
      const next=[...current];
      for(const t of textileTemplates){
        const i=next.findIndex(v=>v.view===t.view);
        if(i>=0&&next[i]!.asset)continue;
        const preset={...makeMockup(t.view),name:t.name,templateUrl:t.url,asset:{id:t.url,url:t.url,name:t.name,mimeType:"image/webp",width:t.width,height:t.height},colorMask:defaultTextileColorMask(t.url),area:{...t.area,name:t.name,allowOverflow:false,exclusions:[]}};
        if(i<0)next.push(preset);else next[i]=preset;
      }
      return next;
    });
  }

  function addToGallery(asset: AdminUploadedAsset) {
    setGallery([asset]);
  }

  function reset() {
    setPublishing(false);setTextileColor("#ffffff");
    setFormVersion(v => v + 1);
    setCategoryId(""); setReadyMade(false); setName(""); setSlug(""); setSlugEdited(false); setProductType(""); setCustomizable(true); setGallery([]); setMockups([makeMockup()]); setMessage(""); setCreated(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || pendingUploads > 0) return;
    setBusy(true); setMessage(""); setCreated(undefined);
    try {
      if (!gallery.length) throw new Error("Sube la foto de referencia del producto");
      if (customizable && mockups.some((mockup) => !mockup.asset)) throw new Error("Cada vista personalizable necesita su imagen de mockup");
      const form = new FormData(event.currentTarget);
      if (!productType) throw new Error("Selecciona el tipo de producto");
      const payload = {
        name,
        slug,
        categoryId: String(form.get("categoryId")),
        productType,
        shortDescription: optional(form.get("shortDescription")) ?? `${name.trim()} · ArtPrint`,
        description: optional(form.get("description")) ?? `${name.trim()}. Consulta las opciones disponibles en ArtPrint.`,
        basePrice: number(form.get("basePrice")),
        costPrice: optional(form.get("costPrice")) ? number(form.get("costPrice")) : undefined,
        status: String(form.get("status")),
        featured: form.get("featured") === "on",
        customizable,
        brand: optional(form.get("brand")),
        series: optional(form.get("series")),
        deviceModel: optional(form.get("deviceModel")),
        badge: optional(form.get("badge")),
        leadTime: String(form.get("leadTime")),
        techniques: list(form.get("techniques")),
        highlights: list(form.get("highlights")),
        readyMade: form.get("readyMade") === "on",
        designTheme: optional(form.get("designTheme")),
        designTags: list(form.get("designTags")),
        variant: {
          sku: optional(form.get("sku")) ?? `AP-${slug.slice(0, 57).toUpperCase()}`,
          name: optional(form.get("variantName")) ?? "Estándar",
          color: optional(form.get("color")),
          colorHex: productType === "TEXTILE" || optional(form.get("color")) ? optional(form.get("colorHex")) : undefined,
          size: optional(form.get("size")),
          material: optional(form.get("material")),
          technique: optional(form.get("variantTechnique")),
          priceModifier: number(form.get("priceModifier")),
          trackInventory: form.get("trackInventory") === "on",
          quantity: number(form.get("quantity")),
        },
        galleryAssetIds: gallery.map((asset) => asset.id),
        mockups: customizable ? mockups.map((mockup) => ({
          ...(mockup.templateUrl ? {templateUrl:mockup.templateUrl} : {assetId:mockup.asset!.id}),
          name: mockup.name,
          view: mockup.view,
          widthPx: mockup.asset!.width,
          heightPx: mockup.asset!.height,
          colorMask: productType === "TEXTILE" ? mockup.colorMask : undefined,
          printAreas: [{
            name: mockup.area.name,
            x: mockup.area.x,
            y: mockup.area.y,
            width: mockup.area.width,
            height: mockup.area.height,
            realWidthCm: mockup.area.realWidthCm,
            realHeightCm: mockup.area.realHeightCm,
            allowOverflow: false,
            shape: mockup.area.shape, radius: mockup.area.radius, points: mockup.area.points,
            exclusions: mockup.area.exclusions.map(({key, ...exclusion})=>{void key; return exclusion;}),
          }],
        })) : [],
      };
      const response = await fetch("/api/admin/products", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const body = await response.json() as { product?: { id: string; slug: string; status: string }; message?: string; issues?: Array<{ path: string; message: string }> };
      if (!response.ok || !body.product) throw new Error(body.issues?.[0] ? `${body.issues[0].path}: ${body.issues[0].message}` : body.message ?? "No pudimos crear el producto");
      setMessage(body.product.status === "ACTIVE" ? "Producto publicado" : "Borrador privado guardado. Puedes seguir editándolo antes de publicar.");
      setCreated(body.product);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No pudimos crear el producto");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form key={formVersion} className="catalog-builder" onSubmit={submit}>
      <section className="builder-section"><h2>Nuevo producto</h2><div className="form-grid">          <label>Tipo de producto<select required value={productType} onChange={(event) => {const type=event.target.value;setProductType(type);setCategoryId(categories.find(category=>categoryMatchesType(category.name,type))?.id??"");setMockups(current=>(current.some(item=>!item.templateUrl)||type==="TEXTILE"?current.filter(item=>type==="TEXTILE"||!item.templateUrl):[makeMockup()]).filter((item,index)=>type==="TEXTILE"||index===0).map((item,index)=>index===0?{...item,name:type==="CASE"?"Posterior":type==="DRINKWARE"?"Envolvente":"Frente",view:type==="CASE"?"BACK":type==="DRINKWARE"?"WRAP":"FRONT"}:item));}}><option value="">Selecciona qué vas a vender</option><option value="TEXTILE">Camiseta o textil</option><option value="CASE">Carcasa de celular</option><option value="DRINKWARE">Mug, vaso o termo</option><option value="ACCESSORY">Accesorio</option><option value="OTHER">Otro producto</option></select></label></div></section>
      {productType && <>
      <section className="builder-section">
        <div className="builder-section-title"><span>01</span><div><h2>Información comercial</h2><p>Lo que verá el cliente en el catálogo y en la ficha.</p></div></div>
        <div className="form-grid">
          <label>Nombre del producto<input required minLength={3} value={name} onChange={(event) => { const nextName = event.target.value; setName(nextName); if (!slugEdited) setSlug(slugify(nextName)); }} placeholder={productType==="CASE"?"Carcasa Samsung Galaxy A55":productType==="DRINKWARE"?"Mug blanco 11 oz":productType==="TEXTILE"?"Camiseta blanca":"Nombre del producto"} /></label>


          <label>Categoría<select name="categoryId" required value={categoryId} onChange={event=>setCategoryId(event.target.value)}><option value="">Selecciona categoría</option>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label>
          <label>Precio de venta (COP)<input name="basePrice" required={publishing} type="number" min={publishing ? 1000 : 0} placeholder="Opcional en borrador" step="1" /></label>
          <label>Costo interno (COP)<input name="costPrice" type="number" min="0" step="1" /></label>
          <label>Estado<select name="status" value={publishing ? "ACTIVE" : "DRAFT"} onChange={e=>setPublishing(e.target.value === "ACTIVE")}><option value="ACTIVE">Publicado</option><option value="DRAFT">Borrador privado</option></select></label>
        </div><details className="catalog-extra"><summary>Más información (opcional)</summary><div className="form-grid">
          <label>URL / slug<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={(event) => { setSlugEdited(true); setSlug(slugify(event.target.value)); }} placeholder="carcasa-samsung-galaxy-a55" /></label>
          <label>Tiempo de entrega<input name="leadTime" required defaultValue="3–6 días hábiles" /></label>
          <label className="full-field">Descripción corta<input name="shortDescription" maxLength={220} placeholder="Resumen comercial para tarjetas y buscadores" /></label>
          <label className="full-field">Descripción completa<textarea name="description" rows={4} placeholder="Materiales, acabados, usos y recomendaciones…" /></label>
          <label>Técnicas disponibles<input name="techniques" required defaultValue="Sublimación" placeholder="DTF, Sublimación, UV" /></label>
          <label>Insignia opcional<input name="badge" placeholder="Nuevo, Más vendido…" /></label>
          <label className="full-field">Características destacadas<textarea name="highlights" rows={2} placeholder="Una característica por línea o separadas por coma" /></label>

          <label className="check-field"><input name="featured" type="checkbox" /> Destacar en la tienda</label>
          <label className="check-field"><input name="readyMade" type="checkbox" checked={readyMade} onChange={e=>setReadyMade(e.target.checked)} /> Mostrar en Diseños listos</label>
          {readyMade && <><label>Tema<input required name="designTheme" /></label><label>Etiquetas<input name="designTags" /></label></>}
        </div></details><div className="form-grid">
          <label className="check-field"><input type="checkbox" checked={customizable} onChange={(event) => setCustomizable(event.target.checked)} /> Permitir personalización</label>
        </div>
      </section>

      <section className="builder-section">
        <div className="builder-section-title"><span>02</span><div><h2>Características e inventario</h2><p>Solo los datos correspondientes al producto seleccionado.</p></div></div>
        <div className="form-grid">
          {productType === "CASE" && <><label>Marca<input name="brand" defaultValue={reference?.brand} required={productType === "CASE"} placeholder="Samsung, Apple, ArtPrint…" /></label>
          <label>Serie<input name="series" defaultValue={reference?.series} placeholder="Galaxy A, iPhone 15, Camiseta Premium…" /></label>
          <label>Modelo o referencia<input name="deviceModel" defaultValue={reference?.model} required={productType === "CASE"} placeholder="Galaxy A55, iPhone 15…" /></label><label>Tipo de carcasa<input required name="variantName" placeholder="TPU, rígida, 2D…" /></label></>}

          {productType === "TEXTILE" ? <TextileFabricField name="material"/> : <label>Material<input name="material" placeholder="TPU, algodón, cerámica…" /></label>}
          <label>Color<input name="color" placeholder="Blanco" onChange={event=>{const hex=colorHexForName(event.target.value);if(hex)setTextileColor(hex);}} /></label>{productType === "TEXTILE" && <label>Color visual<input name="colorHex" type="color" value={textileColor} onChange={event=>setTextileColor(event.target.value)}/></label>}

          {productType !== "CASE" && <label>{productType === "TEXTILE" ? "Talla" : productType === "DRINKWARE" ? "Capacidad" : "Tamaño o medida (opcional)"}<input name="size" placeholder={productType === "TEXTILE" ? "M" : productType === "DRINKWARE" ? "11 oz" : "20 × 30 cm"}/></label>}

          <label>Unidades disponibles<input name="quantity" type="number" defaultValue="0" min="0" step="1" /></label>
          <label className="check-field full-field"><input name="trackInventory" type="checkbox" defaultChecked /> Controlar inventario</label>
        </div><details className="catalog-extra"><summary>Identificación y precio de variante</summary><div className="form-grid"><label>SKU (automático si lo dejas vacío)<input name="sku" pattern="[A-Za-z0-9_-]+" maxLength={60}/></label>{productType !== "CASE" && <label>Nombre de variante<input name="variantName" defaultValue="Estándar"/></label>}{productType !== "TEXTILE" && <label>Color visual<input name="colorHex" type="color" defaultValue="#ffffff"/></label>}<label>Técnica<input name="variantTechnique" defaultValue="Sublimación"/></label><label>Ajuste de precio<input name="priceModifier" type="number" defaultValue="0"/></label></div></details>
      </section>

      <section className="builder-section">
        <div className="builder-section-title"><span>03</span><div><h2>1. Foto de referencia</h2><p>La imagen que verá el cliente en el catálogo.</p></div></div>
        <AdminImageUploader disabled={busy} onUploadChange={changeUploads} label="Foto de referencia" hint="Selecciona tu imagen; se convertirá y optimizará automáticamente." value={gallery[0]} onUploaded={addToGallery} onRemove={()=>setGallery([])} />

      </section>

      {customizable && <section className="builder-section">
        <div className="builder-section-title"><span>04</span><div><h2>2. Mockup personalizable</h2><p>Ajusta la zona completa de impresión y protege la cámara o el asa cuando sea necesario.</p></div></div>
        {productType === "TEXTILE" && <div className="catalog-extra"><button type="button" className="button button-secondary" disabled={busy||pendingUploads>0} onClick={loadTextileTemplates}>Completar con vistas de camiseta base</button><p className="editor-hint">Añade las cuatro imágenes listas para colorear sin reemplazar tus fotos.</p></div>}
        <div className="admin-mockup-list">
          {mockups.map((mockup, index) => <article className="admin-mockup-editor" key={mockup.id}>
            <div className="admin-mockup-head"><div><span>Vista {index + 1}</span><h3>{mockup.name}</h3></div>{mockups.length > 1 && <button type="button" onClick={() => setMockups((current) => current.filter((item) => item.id !== mockup.id))}><Trash2 size={16} /> Quitar vista</button>}</div>
            <div className="admin-mockup-grid">
              <div>
                <AdminImageUploader disabled={busy} onUploadChange={changeUploads} label="Imagen base del mockup" hint={productType === "TEXTILE" ? "Sube la camiseta blanca correspondiente a esta vista, preferiblemente sin fondo." : "Usa el producto vacío, visto de frente a la cámara."} value={mockup.asset} onUploaded={(asset) => { updateMockup(mockup.id, (current) => ({ ...current, asset, templateUrl:undefined, colorMask: undefined })); }} onRemove={() => updateMockup(mockup.id, (current) => ({ ...current, asset: undefined, templateUrl:undefined }))} />
                {mockup.asset && <VisualAreaCalibrator src={mockup.asset.url} alt={`Previsualización de ${mockup.name}`} width={mockup.asset.width} height={mockup.asset.height} area={mockup.area} onAreaChange={next=>updateMockup(mockup.id,current=>({...current,area:{...current.area,...next}}))} exclusions={mockup.area.exclusions} onExclusionsChange={exclusions=>updateMockup(mockup.id,current=>({...current,area:{...current.area,exclusions}}))} />}
                {productType === "TEXTILE" && mockup.asset && <TextileColorMaskEditor src={mockup.asset.url} width={mockup.asset.width} height={mockup.asset.height} mask={mockup.colorMask} onChange={colorMask=>updateMockup(mockup.id,current=>({...current,colorMask}))}/>}
              </div>
              <div className="admin-area-controls">
                {(productType!=="CASE"||mockups.length>1)&&<details className="catalog-extra"><summary>Orientación de la vista</summary><div className="form-grid"><label>Nombre de vista<input value={mockup.name} onChange={(event) => updateMockup(mockup.id, (current) => ({ ...current, name: event.target.value }))} /></label><label>Orientación<select value={mockup.view} onChange={(event) => updateMockup(mockup.id, (current) => ({ ...current, view: event.target.value as MockupView, name: current.name || viewLabels[event.target.value as MockupView] }))}>{Object.entries(viewLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label></div></details>}
                <p className="admin-control-label">Tamaño real de impresión</p>
                <div className="admin-coordinate-grid"><AreaNumber label="Ancho real" value={mockup.area.realWidthCm} suffix="cm" min={.1} max={300} onChange={value=>updateMockup(mockup.id,current=>({...current,area:{...current.area,realWidthCm:value}}))}/><AreaNumber label="Alto real" value={mockup.area.realHeightCm} suffix="cm" min={.1} max={300} onChange={value=>updateMockup(mockup.id,current=>({...current,area:{...current.area,realHeightCm:value}}))}/></div>

              </div>
            </div>
          </article>)}
        </div>
        {productType === "TEXTILE" && <TextileViewButtons mockups={mockups} disabled={busy || pendingUploads > 0} onAdd={view => setMockups(current=>current.some(item=>item.view===view)?current:[...current,makeMockup(view)])}/>}
      </section>}

      <div className="builder-submit"><div>{message && <p className={created ? "admin-success" : "inline-alert"} aria-live="polite">{message}</p>}{created && (created.status === "ACTIVE" ? <Link href={`/productos/${created.slug}`} target="_blank"><Eye size={16} /> Ver producto publicado</Link> : <Link className="admin-table-link" href={`/admin/productos/${created.id}`}>Editar borrador</Link>)}</div><div>{created && <button className="button button-secondary" type="button" onClick={reset}>Crear otro</button>}<button className="button button-gradient" disabled={busy || pendingUploads > 0 || Boolean(created)}><Save size={17} /> {pendingUploads > 0 ? "Esperando imágenes…" : busy ? "Guardando catálogo…" : created ? "Guardado" : publishing ? "Publicar en la tienda" : "Guardar borrador"}</button></div></div>
      </>}
      <p className="builder-security"><Sparkles size={16} /> Las imágenes se validan por contenido, dimensiones y tamaño. El precio y la publicación se verifican nuevamente en el servidor.</p>
    </form>
  );
}
