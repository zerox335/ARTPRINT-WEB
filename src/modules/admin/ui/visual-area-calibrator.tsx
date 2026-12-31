"use client";

import Image from "next/image";
import { Move, Pencil, Shield, Check, Undo2, X } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { maskFromDrawing, resizeVisualRect, type VisualResizeMode } from "@/src/modules/admin/domain/visual-calibration";
import { defaultPolygon, maskPath, scaleMask, validPolygon, shapeLabels, type MaskShape, type MaskPoint, type PrintMask } from "@/src/modules/catalog/domain/print-mask";

export type VisualExclusion = PrintMask & { key: string; id?: string; name: string };
type MaskTarget = "area" | string;
type DragState = { pointerId: number; target: MaskTarget; mode: VisualResizeMode | "vertex"; vertex?: number; startX: number; startY: number; rect: PrintMask };

export function VisualAreaCalibrator({ src, alt, width, height, area, onAreaChange, exclusions = [], onExclusionsChange, areaLabel = "Área editable" }: { src: string; alt: string; width: number; height: number; area: PrintMask; onAreaChange: (value: PrintMask) => void; exclusions?: VisualExclusion[]; onExclusionsChange?: (value: VisualExclusion[]) => void; areaLabel?: string }) {
  const previewRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [mode,setMode]=useState<"area"|"protected">("area");
  const [drawing,setDrawing]=useState<MaskPoint[]|null>(null);
  const [drawError,setDrawError]=useState("");
  const protectedMask=exclusions[0];
  const activeMask=mode==="area"?area:protectedMask;
  const selectedTarget=mode==="area"?"area":protectedMask?.key;
  const masks=[{...area,key:"area",name:areaLabel},...exclusions.map(e=>({...e,name:"Zona protegida"}))];

  function selectMode(next:"area"|"protected"){
    setMode(next);setDrawing(null);setDrawError("");
    if(next==="protected"&&!exclusions.length)onExclusionsChange?.([{key:crypto.randomUUID(),name:"Cámara / zona protegida",x:area.x+area.width*.08,y:area.y+area.height*.05,width:area.width*.28,height:area.height*.22,shape:"ROUNDED",radius:20}]);
  }
  function chooseShape(shape:MaskShape){
    if(!activeMask||!selectedTarget)return;
    if(shape==="POLYGON"){setDrawing([]);setDrawError("");return;}
    const geometry={...activeMask,shape,points:undefined};
    if(mode==="protected"&&exclusions.length>1){
      onExclusionsChange?.([{...geometry,key:protectedMask!.key,name:"Cámara / zona protegida"}]);
    }else update(selectedTarget,geometry);
  }
  function drawPoint(event:PointerEvent<HTMLDivElement>){
    if(drawing===null||!previewRef.current||event.button!==0)return;
    event.preventDefault();
    const rect=previewRef.current.getBoundingClientRect();
    const point={x:Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)),y:Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100))};
    if(drawing.length>=3){
      const first=drawing[0]!;
      if(Math.hypot((point.x-first.x)*rect.width/100,(point.y-first.y)*rect.height/100)<7){finishDrawing();return;}
    }
    if(drawing.length<64){setDrawing([...drawing,point]);setDrawError("");}
  }
  function finishDrawing(){
    if(drawing===null)return;
    const geometry=maskFromDrawing(drawing);
    if(!geometry){setDrawError("Marca al menos 3 puntos formando un contorno sin cruces.");return;}
    if(mode==="area")onAreaChange(geometry);
    else onExclusionsChange?.([{...geometry,key:protectedMask?.key??crypto.randomUUID(),id:protectedMask?.id,name:"Cámara / zona protegida"}]);
    setDrawing(null);setDrawError("");
  }
  function update(target: MaskTarget, next: PrintMask) {
    const { x,y,width,height,shape,radius,points }=next;
    const geometry={x,y,width,height,shape,radius,points};
    if (target === "area") onAreaChange(geometry);
    else onExclusionsChange?.(exclusions.map(e => e.key === target ? { ...e, ...geometry } : e));
  }
  function startDrag(event: PointerEvent<HTMLElement>, target: MaskTarget, mode: DragState["mode"], rect: PrintMask, vertex?: number) {
    event.preventDefault(); event.stopPropagation();
    setMode(target==="area"?"area":"protected");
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
      const points=(active.rect.points??defaultPolygon).map((p,i)=>({
        x:Math.max(0,Math.min(100,active.rect.x+p.x*active.rect.width/100+(i===active.vertex?dx:0))),
        y:Math.max(0,Math.min(100,active.rect.y+p.y*active.rect.height/100+(i===active.vertex?dy:0))),
      }));
      const geometry=maskFromDrawing(points);
      if(geometry)update(active.target,geometry);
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
  return <div className="visual-calibrator-shell simple-mask-editor">
    <div className="mask-mode-tabs" aria-label="Editar máscara">
      <button type="button" className={mode==="area"?"active":""} aria-pressed={mode==="area"} disabled={drawing!==null} onClick={()=>selectMode("area")}><Move size={17}/> {areaLabel}</button>
      {onExclusionsChange && <button type="button" className={mode==="protected"?"active protected":""} aria-pressed={mode==="protected"} disabled={drawing!==null} onClick={()=>selectMode("protected")}><Shield size={17}/> {exclusions.length?"Cámara protegida":"Proteger cámara"}</button>}
    </div>
    {drawing===null ? <>
      <div className="mask-simple-controls">
        <label>Forma<select value={activeMask?.shape??"RECTANGLE"} disabled={mode==="protected"&&exclusions.length>1} onChange={e=>chooseShape(e.target.value as MaskShape)}>{Object.entries(shapeLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <button type="button" className="button button-secondary" onClick={()=>{setDrawing([]);setDrawError("");}}><Pencil size={16}/> Dibujar contorno</button>
      </div>
      {mode==="protected"&&exclusions.length>0&&<button type="button" className="mask-remove-protection" onClick={()=>{onExclusionsChange?.([]);setMode("area");}}><X size={14}/> Quitar protección</button>}
      {mode==="protected"&&exclusions.length>1&&<p className="editor-hint">Se conservan los recortes anteriores. Dibuja un nuevo contorno para reemplazarlos por una sola zona.</p>}
      <p className="mask-short-help">Arrastra la zona y ajusta sus esquinas. Para una forma irregular, pulsa Dibujar contorno.{activeMask?.shape==="POLYGON"?" Puedes mover cada punto o añadir otro con +.":""}</p>
    </> : <>
      <p className="mask-short-help">Marca puntos alrededor de la forma. Pulsa el primer punto o Terminar para cerrar.</p>
      <div className="mask-simple-controls">
        <button type="button" className="button button-gradient" disabled={drawing.length<3} onClick={finishDrawing}><Check size={16}/> Terminar</button>
        <button type="button" className="button button-secondary" disabled={!drawing.length} onClick={()=>{setDrawing(drawing.slice(0,-1));setDrawError("");}}><Undo2 size={16}/> Deshacer</button>
        <button type="button" className="button button-secondary" onClick={()=>{setDrawing(null);setDrawError("");}}>Cancelar</button>
      </div>
      {drawError&&<p className="inline-alert" role="alert">{drawError}</p>}
    </>}
    <div ref={previewRef} className={`admin-mockup-preview case-activation-preview visual-calibrator${drawing!==null?" drawing-mask":""}`} style={{aspectRatio:`${width}/${height}`}} onPointerMove={updateDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} onPointerDown={drawPoint}>
      <Image unoptimized src={src} alt={alt} fill sizes="520px" draggable={false}/>
      {masks.map(mask => {
        const isArea = mask.key==="area", active=drawing===null&&selectedTarget===mask.key&&(isArea||exclusions.length===1);
        const px=scaleMask(mask,width,height), points=mask.points??defaultPolygon;
        return <div key={mask.key} className={`visual-calibration-rect visual-calibration-${isArea?"area":"exclusion"} mask-outline${active?" mask-selected":" mask-inactive"}`}
          style={{left:`${mask.x}%`,top:`${mask.y}%`,width:`${mask.width}%`,height:`${mask.height}%`}}
          role="group" tabIndex={active?0:-1} aria-label={mask.name} onKeyDown={e=>{if(active)keyMove(e,mask.key,mask);}} onPointerDown={e=>{if(drawing===null&&active)startDrag(e,mask.key,"move",mask);}}>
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
      {drawing!==null&&<svg className={`mask-drawing-overlay ${mode==="protected"?"protected":""}`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
        {drawing.length>0&&<polyline points={drawing.map(p=>`${p.x*width/100},${p.y*height/100}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
        {drawing.map((p,i)=><circle key={i} cx={p.x*width/100} cy={p.y*height/100} r={Math.min(width,height)*(i===0?.013:.008)} fill="currentColor" stroke="#fff" strokeWidth="1" vectorEffect="non-scaling-stroke"/>)}
      </svg>}
    </div>
  </div>;
}
