"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { renderTextileBase } from "@/src/modules/customization/domain/textile-color";
import { Plus } from "lucide-react";
import type { PrintMask } from "@/src/modules/catalog/domain/print-mask";
import { missingTextileViews, mockupViewLabels, type MockupView } from "@/src/modules/catalog/domain/mockup-views";
import { VisualAreaCalibrator } from "./visual-area-calibrator";

export function TextileViewButtons({ mockups, disabled, onAdd }: { mockups: readonly { view: MockupView }[]; disabled?: boolean; onAdd: (view: MockupView) => void }) {
  const missing = missingTextileViews(mockups);
  return <div className="catalog-extra"><strong>Vistas de la camiseta</strong><p className="editor-hint">Añade solo las caras que puedas imprimir. Cada una tendrá su foto y área editable.</p><div className="option-cards">{missing.map(view => <button key={view} type="button" disabled={disabled} className="button button-secondary" onClick={() => onAdd(view)}><Plus size={16}/> Agregar {mockupViewLabels[view].toLocaleLowerCase("es")}</button>)}{!missing.length && <span>Las cuatro vistas están configuradas.</span>}</div></div>;
}

export function TextileColorMaskEditor({ src, width, height, mask, onChange }: { src: string; width: number; height: number; mask?: PrintMask; onChange: (mask?: PrintMask) => void }) {
  const [open,setOpen]=useState(false);
  const [color,setColor]=useState("#2c559b");
  const [preview,setPreview]=useState<{url?:string;unavailable?:boolean}>();
  useEffect(()=>{
    if(!open)return;
    const image=new window.Image();
    image.onload=()=>{
      const scale=Math.min(1,360/Math.max(width,height));
      const result=renderTextileBase(image,Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)),color,mask);
      setPreview(result.applied ? {url:result.canvas.toDataURL("image/png")} : {unavailable:true});
    };
    image.onerror=()=>setPreview({unavailable:true});
    image.src=src;
    return ()=>{image.onload=null;image.onerror=null;};
  },[open,src,width,height,color,mask]);
  return <details className="catalog-extra" onToggle={event=>setOpen(event.currentTarget.open)}><summary>Contorno del color de la camiseta {mask ? "· configurado" : "· opcional"}</summary>
    <p className="editor-hint">Usa una camiseta blanca sin fondo para colorearla automáticamente. Si tiene fondo, dibuja el contorno completo del tejido (no solo el área de impresión). Así el fondo conserva su color.</p>
    <label className="check-field"><input type="checkbox" checked={Boolean(mask)} onChange={event => onChange(event.target.checked ? { x: 5, y: 5, width: 90, height: 90, shape: "RECTANGLE" } : undefined)}/> Definir contorno del tejido</label>
    <label>Probar color (solo vista previa)<input type="color" value={color} onChange={event=>setColor(event.target.value)}/></label>
    {open && preview?.url && <Image unoptimized src={preview.url} alt="Simulación del color de la camiseta" width={Math.max(1,Math.round(360*width/Math.max(width,height)))} height={Math.max(1,Math.round(360*height/Math.max(width,height)))} style={{maxWidth:"100%",height:"auto"}}/>}
    {open && preview?.unavailable && <p className="editor-hint">Esta foto tiene fondo. Activa y dibuja el contorno para simular el color.</p>}
    {mask && <VisualAreaCalibrator src={src} alt="Contorno del tejido para el cambio de color" width={width} height={height} area={mask} onAreaChange={onChange} areaLabel="Contorno del tejido"/>}
  </details>;
}
