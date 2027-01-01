"use client";

import type { ProductVariantView } from "@/src/modules/catalog/domain/catalog";
import { orderShirtSizes, orderShirtFabrics } from "@/src/modules/catalog/domain/textile-presets";
import { variantLabel } from "@/src/modules/catalog/domain/mockup-views";

const fabric = (variant:ProductVariantView) => variant.material || "Tela sin especificar";
const color = (variant:ProductVariantView) => variant.color || "Color estándar";
const size = (variant:ProductVariantView) => variant.size || "Única";
const distinct = <T,>(values:T[]) => [...new Set(values)];

export function VariantOptions({ variants, selected, onSelect, textile = false, inquiry = false }: { variants: ProductVariantView[]; selected: string; onSelect: (id: string)=>void; textile?:boolean; inquiry?:boolean }) {
  if (!textile) return <div className="option-cards" role="group" aria-label="Variante">
    {variants.map(variant=><button key={variant.id} type="button" className={variant.id===selected ? "option-card selected" : "option-card"} aria-pressed={variant.id===selected} disabled={!variant.available && !inquiry} onClick={()=>onSelect(variant.id)}>
      {variant.colorHex && /^#[0-9a-f]{6}$/i.test(variant.colorHex) && <span className="variant-swatch" style={{backgroundColor:variant.colorHex}} aria-hidden="true"/>}
      {variant.name}{!variant.available && !inquiry ? " · Agotado" : ""}
    </button>)}
  </div>;
  const current = variants.find(v=>v.id===selected) ?? variants.find(v=>v.available) ?? variants[0];
  if (!current) return <p>No hay variantes configuradas.</p>;
  // Keep the nearest existing SKU when an attribute changes. Never synthesize a SKU or stock.
  const choose = (candidates:ProductVariantView[]) => {
    const exact=candidates.find(v=>color(v)===color(current)&&size(v)===size(current) && v.available)
      ?? candidates.find(v=>color(v)===color(current)&&size(v)===size(current))
      ?? candidates.find(v=>size(v)===size(current)&&v.available)
      ?? candidates.find(v=>size(v)===size(current))
      ?? candidates.find(v=>v.available) ?? candidates[0];
    if(exact)onSelect(exact.id);
  };
  const fabricVariants=variants.filter(v=>fabric(v)===fabric(current));
  const colorVariants=fabricVariants.filter(v=>color(v)===color(current));
  return <div className="textile-options">
    <label className="textile-select-label">Tipo de tela / gramaje
      <select value={fabric(current)} onChange={e=>choose(variants.filter(v=>fabric(v)===e.target.value))}>
        {orderShirtFabrics(distinct(variants.map(fabric))).map(value=><option key={value}>{value}</option>)}
      </select>
    </label>
    <div className="textile-color-size">
    <div className="option-group"><div className="option-label"><strong>Color</strong><span>{color(current)}</span></div><div className="option-cards" role="group" aria-label="Color">
      {distinct(fabricVariants.map(color)).map(value=>{
        const matching=fabricVariants.filter(v=>color(v)===value);
        const hex=matching.find(v=>v.colorHex)?.colorHex;
        return <button key={value} type="button" className={value===color(current)?"option-card selected":"option-card"} aria-pressed={value===color(current)} onClick={()=>choose(matching)} title={matching.some(v=>v.available)?value:value+" · Sin stock"}>
          {hex&&/^#[0-9a-f]{6}$/i.test(hex)&&<span className="variant-swatch" style={{backgroundColor:hex}} aria-hidden="true"/>}{value}
        </button>;
      })}
    </div></div>
    <div className="option-group"><div className="option-label"><strong>Talla</strong></div><div className="option-cards" role="group" aria-label="Talla">
      {orderShirtSizes(distinct(colorVariants.map(size))).map(value=><button key={value} type="button" className={value===size(current)?"option-card selected":"option-card"} aria-pressed={value===size(current)} onClick={()=>choose(colorVariants.filter(v=>size(v)===value))}>{value}</button>)}
    </div></div>
    </div>
    {colorVariants.filter(v=>size(v)===size(current)).length>1&&<label className="textile-select-label">Variante<select value={current.id} onChange={event=>onSelect(event.target.value)}>{colorVariants.filter(v=>size(v)===size(current)).map(v=><option key={v.id} value={v.id}>{variantLabel(v)}</option>)}</select></label>}
    {!current.available && <small role="status">Solo vista previa · sin existencias para esta combinación.</small>}
  </div>;
}
