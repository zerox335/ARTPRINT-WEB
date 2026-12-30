"use client";
import { Plus, Trash2 } from "lucide-react";
import { defaultPolygon, shapeLabels, type MaskShape, type PrintMask } from "@/src/modules/catalog/domain/print-mask";
import type { VisualExclusion } from "./visual-area-calibrator";

export function MaskFields({ value, onChange, label }: { value: PrintMask; onChange: (value: PrintMask) => void; label: string }) {
  const shape = value.shape ?? (value.radius ? "ROUNDED" : "RECTANGLE");
  return <>
    <div className="form-grid"><label>{label}<select value={shape} onChange={e=>{const shape=e.target.value as MaskShape; onChange({...value,shape,points:shape==="POLYGON"?value.points??defaultPolygon:undefined});}}>{Object.entries(shapeLabels).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      {shape==="ROUNDED" && <label>Redondez (%)<input type="number" min={0} max={50} value={value.radius??15} onChange={e=>onChange({...value,radius:Math.min(50,Math.max(0,Number(e.target.value)))})}/></label>}
    </div>
    <div className="admin-coordinate-grid">{(["x","y","width","height"] as const).map((field,i)=><label key={field}>{["X","Y","Ancho","Alto"][i]}<span><input type="number" min={i<2?0:.1} max={field==="x"?100-value.width:field==="y"?100-value.height:field==="width"?100-value.x:100-value.y} step=".1" value={Math.round(value[field]*100)/100} onChange={e=>{const n=Number(e.target.value), max=field==="x"?100-value.width:field==="y"?100-value.height:field==="width"?100-value.x:100-value.y; onChange({...value,[field]:Math.min(max,Math.max(i<2?0:.1,n))});}}/><small>%</small></span></label>)}</div>
  </>;
}
export function ExclusionFields({ exclusions, onChange, max = 12 }: { exclusions: VisualExclusion[]; onChange: (next: VisualExclusion[])=>void; max?: number }) {
  return <div className="mask-exclusions"><p className="admin-control-label">Zonas protegidas (sin impresión)</p>{exclusions.map((item,i)=><div className="mask-exclusion-fields" key={item.key}><div className="mask-exclusion-heading"><strong>{item.name}</strong><button type="button" title="Quitar zona" onClick={()=>onChange(exclusions.filter(e=>e.key!==item.key))}><Trash2 size={16}/> Quitar</button></div><label className="admin-exclusion-name">Nombre<input value={item.name} onChange={e=>onChange(exclusions.map((v,j)=>j===i?{...v,name:e.target.value}:v))}/></label><MaskFields value={item} label="Forma protegida" onChange={next=>onChange(exclusions.map((v,j)=>j===i?{...v,...next}:v))}/></div>)}
    <button type="button" className="button button-secondary" disabled={exclusions.length>=max} onClick={()=>onChange([...exclusions,{key:crypto.randomUUID(),name:`Zona protegida ${exclusions.length+1}`,x:35,y:10,width:15,height:15,shape:"CIRCLE"}])}><Plus size={16}/> Añadir zona protegida</button>
  </div>;
}
