"use client";
import { useId, useState } from "react";
import { textileColors, textileFabrics } from "@/src/modules/catalog/domain/textile-presets";

export function TextileFabricField({value, onChange, name}: {value?:string;onChange?:(value:string)=>void;name?:string}) {
  const listId=useId();
  return <label>Tipo de tela / gramaje<input name={name} list={listId} placeholder="Algodón 200 g/m²" {...(onChange ? {value:value??"",onChange:(e:React.ChangeEvent<HTMLInputElement>)=>onChange(e.target.value)} : {defaultValue:value})}/><datalist id={listId}>{textileFabrics.map(f=><option key={f} value={f}/>)}</datalist></label>;
}

export type TextilePresetCombination = {material:string; color:string; colorHex:string; size:string};
export function TextileVariantPresets({onAdd,disabled}: {onAdd:(variants:TextilePresetCombination[])=>void;disabled?:boolean}) {
  const [fabrics,setFabrics]=useState<string[]>([...textileFabrics.slice(0,2)]);
  const [colors,setColors]=useState<string[]>(textileColors.map(c=>c.name));
  const [sizes,setSizes]=useState("M");
  const sizeChoices=[...new Set(sizes.split(/[,;]+/).map(s=>s.trim().toUpperCase()).filter(Boolean))];
  const count=fabrics.length*colors.length*sizeChoices.length;
  return <details className="catalog-extra textile-presets"><summary>Añadir colores, tallas y telas en bloque</summary>
    <p className="editor-hint">Selecciona las combinaciones que vendes. Se crean sin existencias, con SKU independiente; no cambia el precio ni el stock de las variantes existentes.</p>
    <div className="form-grid">
      <div><strong>Tipo de tela</strong>{textileFabrics.map(f=><label className="check-field" key={f}><input type="checkbox" checked={fabrics.includes(f)} onChange={e=>setFabrics(current=>e.target.checked?[...current,f]:current.filter(v=>v!==f))}/>{f}</label>)}</div>
      <div><strong>Colores</strong>{textileColors.map(c=><label className="check-field" key={c.name}><input type="checkbox" checked={colors.includes(c.name)} onChange={e=>setColors(current=>e.target.checked?[...current,c.name]:current.filter(v=>v!==c.name))}/><span className="variant-swatch" style={{backgroundColor:c.hex}}/>{c.name}</label>)}</div>
      <label>Tallas separadas por coma<input value={sizes} maxLength={40} placeholder="S, M, L, XL" onChange={e=>setSizes(e.target.value)}/></label>
    </div>
    <button type="button" className="button button-secondary" disabled={disabled||count===0||count>100} onClick={()=>onAdd(fabrics.flatMap(material=>textileColors.filter(c=>colors.includes(c.name)).flatMap(c=>sizeChoices.map(size=>({material,color:c.name,colorHex:c.hex,size})))))}>Preparar {count} combinaciones</button>
    {count>100&&<p className="inline-alert">Selecciona menos combinaciones (máximo 100 por producto).</p>}
  </details>;
}
