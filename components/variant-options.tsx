"use client";

import type { ProductVariantView } from "@/src/modules/catalog/domain/catalog";
import { variantLabel } from "@/src/modules/catalog/domain/mockup-views";

export function VariantOptions({ variants, selected, onSelect, textile = false }: { variants: ProductVariantView[]; selected: string; onSelect: (id: string)=>void; textile?:boolean }) {
  return <div className="option-cards" role="group" aria-label={textile ? "Color y talla" : "Variante"}>
    {variants.map(variant=><button key={variant.id} type="button" className={variant.id===selected ? "option-card selected" : "option-card"} aria-pressed={variant.id===selected} disabled={!variant.available} onClick={()=>onSelect(variant.id)}>
      {variant.colorHex && /^#[0-9a-f]{6}$/i.test(variant.colorHex) && <span className="variant-swatch" style={{backgroundColor:variant.colorHex}} aria-hidden="true"/>}
      {textile ? variantLabel(variant) : variant.name}{!variant.available ? " · Agotado" : ""}
    </button>)}
  </div>;
}
