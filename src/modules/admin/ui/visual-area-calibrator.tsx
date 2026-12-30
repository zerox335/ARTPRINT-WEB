"use client";

import Image from "next/image";
import { Move, Scaling, ScanLine } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { detectAlphaMask } from "@/src/modules/admin/domain/alpha-mask";
import { resizeVisualRect, type VisualResizeMode } from "@/src/modules/admin/domain/visual-calibration";
import { defaultPolygon, maskPath, scaleMask, validPolygon, type MaskPoint, type PrintMask } from "@/src/modules/catalog/domain/print-mask";

export type VisualExclusion = PrintMask & { key: string; id?: string; name: string };
type MaskTarget = "area" | string;
type DragState = { pointerId: number; target: MaskTarget; mode: VisualResizeMode | "vertex"; vertex?: number; startX: number; startY: number; rect: PrintMask };

export function VisualAreaCalibrator({ src, alt, width, height, area, onAreaChange, exclusions = [], onExclusionsChange }: { src: string; alt: string; width: number; height: number; area: PrintMask; onAreaChange: (value: PrintMask) => void; exclusions?: VisualExclusion[]; onExclusionsChange?: (value: VisualExclusion[]) => void }) {
  const previewRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [detection, setDetection] = useState("");
  const [detecting, setDetecting] = useState(false);
  const [suggestion,setSuggestion]=useState<ReturnType<typeof detectAlphaMask>>(null);
  const [selected, setSelected] = useState<MaskTarget>("area");
  const selectedTarget = selected === "area" || exclusions.some(e => e.key === selected) ? selected : "area";
  const masks = [{ ...area, key: "area", name: "Área imprimible" }, ...exclusions];

  async function detect(file?:File) {
    setDetecting(true);setSuggestion(null);setDetection("Analizando transparencia…");
    let localUrl:string|undefined;
    try {
      if(file&&(file.size>12*1024*1024||!["image/png","image/webp"].includes(file.type)))throw new Error("Usa un PNG o WEBP transparente de máximo 12 MB.");
      if(file)localUrl=URL.createObjectURL(file);
      const image=new window.Image();image.crossOrigin="anonymous";
      await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(new Error("No pude abrir la imagen."));image.src=localUrl??src;});
      if(Math.abs((image.naturalWidth/image.naturalHeight)/(width/height)-1)>.025)throw new Error("La plantilla debe tener las mismas proporciones y posición que la imagen base.");
      const factor=Math.min(1,256/Math.max(image.naturalWidth,image.naturalHeight)),w=Math.max(3,Math.round(image.naturalWidth*factor)),h=Math.max(3,Math.round(image.naturalHeight*factor));
      const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw new Error("El navegador no pudo analizar la imagen.");
      ctx.drawImage(image,0,0,w,h);const data=ctx.getImageData(0,0,w,h).data,alpha=new Uint8Array(w*h);
      for(let i=0;i<alpha.length;i++)alpha[i]=data[i*4+3]!;
      const result=detectAlphaMask(w,h,alpha);
      if(!result)throw new Error("No encontré un contorno transparente sencillo. Usa una plantilla con un área opaca continua y el exterior y huecos transparentes, o dibuja el contorno manualmente.");
      setSuggestion(result);setDetection(`Contorno sugerido y ${result.exclusions.length} huecos. Revisa antes de guardar; la detección solo interpreta transparencia, no reconoce materiales ni cámaras fotografiadas.`);
    }catch(error){setDetection(error instanceof Error?error.message:"No se pudo analizar la plantilla.");}finally{if(localUrl)URL.revokeObjectURL(localUrl);setDetecting(false);}
  }
  function update(target: MaskTarget, next: PrintMask) {
    const { x,y,width,height,shape,radius,points }=next;
    const geometry={x,y,width,height,shape,radius,points};
    if (target === "area") onAreaChange(geometry);
    else onExclusionsChange?.(exclusions.map(e => e.key === target ? { ...e, ...geometry } : e));
  }
  function startDrag(event: PointerEvent<HTMLElement>, target: MaskTarget, mode: DragState["mode"], rect: PrintMask, vertex?: number) {
    event.preventDefault(); event.stopPropagation();
    setSelected(target);
    dragRef.current = { pointerId: event.pointerId, target, mode, vertex, startX: event.clientX, startY: event.clientY, rect };
    previewRef.current?.setPointerCapture(event.pointerId);
  }
  function updateDrag(event: PointerEvent<HTMLDivElement>) {
    const active = dragRef.current, preview = previewRef.current;
    if (!active || !preview || active.pointerId !== event.pointerId) return;
    const bounds = preview.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const dx = (event.clientX-active.startX)/bounds.width*100, dy = (event.clientY-active.startY)/bounds.height*100;
    if (active.mode === "vertex" && active.vertex !== undefined) {
      const points = (active.rect.points ?? defaultPolygon).map((p,i) => i === active.vertex ? { x: Math.max(0,Math.min(100,p.x+dx/active.rect.width*100)), y: Math.max(0,Math.min(100,p.y+dy/active.rect.height*100)) } : p);
      if (validPolygon(points)) update(active.target,{ ...active.rect, points });
    } else if (active.mode !== "vertex") update(active.target, { ...active.rect, ...resizeVisualRect(active.rect,active.mode,dx,dy) });
  }
  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    if (previewRef.current?.hasPointerCapture(event.pointerId)) previewRef.current.releasePointerCapture(event.pointerId);
    dragRef.current = null;
  }
  function keyMove(event: KeyboardEvent, target: string, rect: PrintMask, vertex?: number) {
    if (event.target !== event.currentTarget) return;
    const points = rect.points ?? defaultPolygon;
    if (vertex !== undefined && (event.key === "Delete" || event.key === "Backspace")) {
      event.preventDefault(); event.stopPropagation();
      const next = points.filter((_,i)=>i!==vertex);
      if (validPolygon(next)) update(target,{ ...rect, points:next });
      return;
    }
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault(); event.stopPropagation();
    const step = event.shiftKey ? 2 : .5;
    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
    const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
    if (vertex === undefined) update(target,{ ...rect,...resizeVisualRect(rect,"move",dx,dy) });
    else {
      const next = points.map((p,i)=>i===vertex ? { x:Math.max(0,Math.min(100,p.x+dx)), y:Math.max(0,Math.min(100,p.y+dy)) } : p);
      if (validPolygon(next)) update(target,{ ...rect,points:next });
    }
  }
  function addVertex(target: string, rect: PrintMask, index: number) {
    const points = [...(rect.points ?? defaultPolygon)];
    if (points.length >= 64) return;
    const a = points[index]!, b = points[(index+1)%points.length]!;
    const midpoint: MaskPoint = {x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    points.splice(index+1,0,midpoint);
    if (validPolygon(points)) update(target,{...rect,points});
  }
  return <div className="visual-calibrator-shell">
    <div className="visual-calibrator-help"><Scaling size={17}/><span><strong>Calibrar máscara de recorte</strong>Selecciona una zona, arrástrala o usa sus esquinas. En contorno libre mueve los puntos; pulsa + entre dos puntos para añadir otro. Selecciona un punto y pulsa Supr para quitarlo.</span></div>
    <div className="mask-detect-actions"><button type="button" className="button button-secondary" disabled={detecting} onClick={()=>void detect()}><ScanLine size={16}/> Detectar transparencia</button><label className="button button-secondary mask-file-label">Importar máscara PNG<input type="file" accept="image/png,image/webp" disabled={detecting} onChange={e=>{const file=e.target.files?.[0];if(file)void detect(file);e.target.value="";}}/></label></div>
    {detection&&<p className="admin-detection-message" role="status">{detection}</p>}
    {suggestion&&<div className="mask-detect-actions"><button type="button" className="button button-gradient" onClick={()=>{onAreaChange(suggestion.area);onExclusionsChange?.(suggestion.exclusions.map((hole,i)=>({...hole,key:crypto.randomUUID(),name:`Hueco ${i+1}` })));setSuggestion(null);setSelected("area");setDetection("Máscara aplicada como borrador. Ajusta el contorno y guarda el producto cuando esté correcto.");}}>Aplicar sugerencia (reemplaza zonas)</button><button type="button" className="button button-secondary" onClick={()=>{setSuggestion(null);setDetection("");}}>Descartar</button></div>}
    <div className="admin-area-tabs mask-choice-tabs">{masks.map(mask=><button type="button" key={mask.key} className={selectedTarget===mask.key?"active":""} onClick={()=>setSelected(mask.key)}>{mask.name}</button>)}</div>
    <div ref={previewRef} className="admin-mockup-preview case-activation-preview visual-calibrator" style={{ aspectRatio: `${width}/${height}` }} onPointerMove={updateDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag}>
      <Image unoptimized src={src} alt={alt} fill sizes="520px" draggable={false}/>
      {masks.map(mask => {
        const isArea = mask.key==="area", active=selectedTarget===mask.key;
        const px=scaleMask(mask,width,height), points=mask.points??defaultPolygon;
        return <div key={mask.key} className={`visual-calibration-rect visual-calibration-${isArea?"area":"exclusion"} mask-outline${active?" mask-selected":""}`}
          style={{left:`${mask.x}%`,top:`${mask.y}%`,width:`${mask.width}%`,height:`${mask.height}%`}}
          role="group" tabIndex={0} aria-label={mask.name} onFocus={()=>setSelected(mask.key)} onKeyDown={e=>keyMove(e,mask.key,mask)} onPointerDown={e=>startDrag(e,mask.key,"move",mask)}>
          <svg viewBox={`0 0 ${px.width} ${px.height}`} preserveAspectRatio="none" aria-hidden="true"><path d={maskPath({...px,x:0,y:0})} fill="currentColor" fillOpacity=".15" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeDasharray="5 4"/></svg>
          {active && <><span className="visual-calibration-label"><Move size={12}/>{mask.name}</span>
            {(["nw","ne","sw","se"] as const).map(mode=><span key={mode} className={`visual-resize-handle handle-${mode}`} aria-hidden="true" onPointerDown={e=>startDrag(e,mask.key,mode,mask)}/>)}
            {mask.shape==="POLYGON" && points.map((p,i)=>{
              const next=points[(i+1)%points.length]!;
              return <span key={i}><button type="button" title="Mover punto (Supr para eliminar)" aria-label={`Punto ${i+1}`} className="mask-vertex" style={{left:`${p.x}%`,top:`${p.y}%`}} onPointerDown={e=>startDrag(e,mask.key,"vertex",mask,i)} onKeyDown={e=>keyMove(e,mask.key,mask,i)}/>{points.length<64 && <button type="button" className="mask-midpoint" title="Añadir punto" aria-label={`Añadir punto después de ${i+1}`} style={{left:`${(p.x+next.x)/2}%`,top:`${(p.y+next.y)/2}%`}} onPointerDown={e=>e.stopPropagation()} onClick={()=>addVertex(mask.key,mask,i)}>+</button>}</span>;
            })}
          </>}
        </div>;
      })}
    </div>
  </div>;
}
