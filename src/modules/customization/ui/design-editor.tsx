"use client";

import { uploadImageFile } from "@/src/modules/files/application/upload-client";
import Konva from "konva";
import NextImage from "next/image";
import { Group, Image as KonvaImage, Layer, Path, Stage, Text, Transformer } from "react-konva";
import { ImagePlus, Minus, Plus, RefreshCw, Trash2, Type, Undo2, RotateCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PrintAreaView, ProductView } from "@/src/modules/catalog/domain/catalog";
import { coverImage, centerImage } from "@/src/modules/customization/domain/image-fit";
import { designCanvasSize } from "@/src/modules/customization/domain/print-layout";
import { maskPath, scaleMask } from "@/src/modules/catalog/domain/print-mask";
import { renderTextileBase, renderTextileShading } from "@/src/modules/customization/domain/textile-color";
import type { CustomizationSpec } from "@/src/modules/customization/domain/customization";
import { renderPreview } from "./design-preview";

type EditorElement =
  | { id: string; type: "TEXT"; printAreaId: string; x: number; y: number; width: number; height: number; scaleX: number; scaleY: number; rotation: number; layerIndex: number; content: string; fontFamily: "Inter" | "Arial" | "Georgia" | "Courier New" | "Trebuchet MS"; fill: string; align: "left" | "center" | "right" }
  | { id: string; type: "IMAGE"; printAreaId: string; x: number; y: number; width: number; height: number; scaleX: number; scaleY: number; rotation: number; layerIndex: number; assetId: string; originalStorageKey: string; sourceUrl: string };

type EditorSnapshot = {
  elements: CustomizationSpec["elements"];
  previewDataUrl?: string;
  width: number;
  height: number;
};

function persistedElements(elements: readonly EditorElement[]): CustomizationSpec["elements"] {
  return elements.map((element) => element.type === "IMAGE"
    ? Object.fromEntries(Object.entries(element).filter(([key]) => key !== "sourceUrl")) as CustomizationSpec["elements"][number]
    : element);
}

function hydrateElements(elements: readonly CustomizationSpec["elements"][number][]): EditorElement[] {
  return elements.map((element) => element.type === "IMAGE"
    ? { ...element, sourceUrl: `/api/uploads/${encodeURIComponent(element.assetId)}` }
    : element);
}

function useHtmlImage(src?: string) {
  const [loaded, setLoaded] = useState<{src:string;image:HTMLImageElement} | null>(null);
  useEffect(() => {
    if (!src) return;
    const next = new window.Image();
    next.crossOrigin = "anonymous";
    next.onload = () => setLoaded({src,image:next});
    next.src = src;
    return () => { next.onload = null; };
  }, [src]);
  return loaded?.src===src ? loaded?.image??null : null;
}

function localImageSize(sourceUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error("No pudimos leer esta imagen. Prueba con otro archivo PNG, JPG o WEBP"));
    image.src = sourceUrl;
  });
}

function EditorImage({ element, selected, onSelect, onChange, onSelectedNode, onDimensions }: { element: Extract<EditorElement, { type: "IMAGE" }>; selected: boolean; onSelect: () => void; onChange: (updates: Partial<EditorElement>) => void; onSelectedNode: (node: Konva.Node)=>void; onDimensions: (id:string,width:number,height:number)=>void }) {
  const image = useHtmlImage(element.sourceUrl);
  useEffect(()=>{if(image)onDimensions(element.id,image.naturalWidth,image.naturalHeight);},[image,element.id,onDimensions]);
  const nodeRef = useRef<Konva.Image>(null);
  useEffect(() => { if (selected && image && nodeRef.current) onSelectedNode(nodeRef.current); }, [image, selected, onSelectedNode]);
  return <>{image && <KonvaImage ref={nodeRef} image={image} {...element} draggable onClick={onSelect} onTap={onSelect} onDragEnd={(event) => onChange({ x: event.target.x(), y: event.target.y() })} onTransformEnd={() => { const node = nodeRef.current; if (node) onChange({ x: node.x(), y: node.y(), scaleX: Math.min(20,Math.max(.01,node.scaleX())), scaleY: Math.min(20,Math.max(.01,node.scaleY())), rotation: ((node.rotation()+180)%360+360)%360-180 }); }} />}</>;
}

function EditorText({ element, selected, onSelect, onChange, onSelectedNode }: { element: Extract<EditorElement, { type: "TEXT" }>; selected: boolean; onSelect: () => void; onChange: (updates: Partial<EditorElement>) => void; onSelectedNode: (node: Konva.Node)=>void }) {
  const nodeRef = useRef<Konva.Text>(null);
  useEffect(() => { if (selected && nodeRef.current) onSelectedNode(nodeRef.current); }, [selected, onSelectedNode]);
  return <><Text ref={nodeRef} {...element} text={element.content} fontSize={30} fontStyle="bold" verticalAlign="middle" draggable onClick={onSelect} onTap={onSelect} onDragEnd={(event) => onChange({ x: event.target.x(), y: event.target.y() })} onTransformEnd={() => { const node = nodeRef.current; if (node) onChange({ x: node.x(), y: node.y(), scaleX: Math.min(20,Math.max(.01,node.scaleX())), scaleY: Math.min(20,Math.max(.01,node.scaleY())), rotation: ((node.rotation()+180)%360+360)%360-180 }); }} /></>;
}

// Nested intersections subtract the union of holes, even when they overlap.
function MaskGroups({clips,children}:{clips:Path2D[];children:ReactNode}) {
  return clips.reduceRight<ReactNode>((inner,path,index)=><Group clipFunc={()=>[path,index===0?"nonzero":"evenodd"]}>{inner}</Group>,children);
}
function loadPreviewImage(src:string):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{const image=new window.Image();image.crossOrigin="anonymous";image.onload=()=>resolve(image);image.onerror=reject;image.src=src;});}
export default function DesignEditor({ product, area, variantColor, initialElements = [], draftKey, previewOnly = false, onChange }: { product: ProductView; area: PrintAreaView; variantColor?: string; initialElements?: CustomizationSpec["elements"]; draftKey: string; previewOnly?: boolean; onChange: (snapshot: EditorSnapshot) => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const localObjectUrls = useRef<string[]>([]);
  const previewImages=useRef(new Map<string,Promise<HTMLImageElement>>());
  const getPreviewImage=useCallback((src:string)=>{
    const cache=previewImages.current;
    const existing=cache.get(src);if(existing)return existing;
    if(cache.size>=16)cache.delete(cache.keys().next().value!);
    const pending=loadPreviewImage(src).catch(error=>{cache.delete(src);throw error;});
    cache.set(src,pending);return pending;
  },[]);
  const [availableWidth, setAvailableWidth] = useState(600);
  const {width,height}=designCanvasSize(area);
  const stageScale = Math.min(1, availableWidth / width);
  const transformerRef = useRef<Konva.Transformer>(null);
  const attachTransformer = useCallback((node: Konva.Node) => {
    transformerRef.current?.nodes([node]);
    transformerRef.current?.getLayer()?.batchDraw();
  }, []);
  const [history, setHistory] = useState<{past:EditorElement[][];present:EditorElement[]}>(() => {
    const initial=():EditorElement[]=>{
    if (initialElements.length) return hydrateElements(initialElements.filter(element=>product.printAreas.some(a=>a.id===element.printAreaId)));
    try {
      const saved = window.localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved) as { elements?: CustomizationSpec["elements"] };
        if (parsed.elements?.length) return hydrateElements(parsed.elements.filter(element=>product.printAreas.some(a=>a.id===element.printAreaId)));
      }
    } catch {
      window.localStorage.removeItem(draftKey);
    }
    return [];
    };return {past:[],present:initial()};
  });
  const elements=history.present;
  const [sourceDimensions,setSourceDimensions]=useState<Record<string,{width:number;height:number}>>({});
  const rememberDimensions=useCallback((id:string,w:number,h:number)=>setSourceDimensions(current=>current[id]?.width===w&&current[id]?.height===h?current:{...current,[id]:{width:w,height:h}}),[]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const isDrinkware = product.categorySlug === "mugs-termos";

  const applyElements = (update:(previous:EditorElement[])=>EditorElement[]) => setHistory(current=>({past:[...current.past.slice(-19),current.present],present:update(current.present)}));
  function undo(){setHistory(current=>current.past.length?{past:current.past.slice(0,-1),present:current.past.at(-1)!}:current);setSelectedId(null);}


  useEffect(() => {
    if (!wrapRef.current) return;
    const observer = new ResizeObserver(([entry]) => { if (entry) setAvailableWidth(Math.max(1,Math.min(600, Math.floor(entry.contentRect.width)))); });
    observer.observe(wrapRef.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => () => {
    for (const sourceUrl of localObjectUrls.current) URL.revokeObjectURL(sourceUrl);
  }, []);
  const areaRect = useMemo(() => ({ x: (area.x / 100) * width, y: (area.y / 100) * height, width: (area.width / 100) * width, height: (area.height / 100) * height }), [area, width, height]);
  const printableMask = useMemo(()=>({...area,...areaRect}),[area,areaRect]);
  const exclusionRects = useMemo(() => (area.exclusions ?? []).map(exclusion=>scaleMask(exclusion,width,height)), [area.exclusions,width,height]);
  const maskClips = useMemo(()=>{
    const whole = maskPath({x:0,y:0,width,height});
    const outer = new Path2D(maskPath(printableMask));
    const holes = exclusionRects.map(exclusion=>new Path2D(whole+" "+maskPath(exclusion)));
    return [outer,...holes];
  },[printableMask,exclusionRects,width,height]);
  useEffect(()=>{
    const clean=persistedElements(elements);
    try { window.localStorage.setItem(draftKey, JSON.stringify({elements:clean,updatedAt:new Date().toISOString()})); } catch { /* storage quota must not block design */ }
    let cancelled=false;
    onChange({elements:clean,previewDataUrl:undefined,width,height});
    const timer=setTimeout(()=>void renderPreview({elements,area,product,variantColor,width,height,maskClips,getImage:getPreviewImage}).then(previewDataUrl=>{
      if(!cancelled) onChange({elements:clean,previewDataUrl:previewDataUrl||undefined,width,height});
    }).catch(()=>{ /* retain design and original uploaded file even if preview fails */ }),180);
    return ()=>{cancelled=true;clearTimeout(timer);};
  },[elements,draftKey,onChange,width,height,area,product,variantColor,maskClips,getPreviewImage]);
  async function uploadImage(file?: File) {
    if (!file) return;
    setUploading(true); setUploadError("");
    const sourceUrl = URL.createObjectURL(file);
    try {
      let asset: { id: string; width?: number; height?: number; url?:string };
      if (previewOnly) {
        const extension = file.name.split(".").pop()?.toLowerCase();
        if (file.size < 1 || file.size > 12 * 1024 * 1024) throw new Error("La imagen debe pesar menos de 12 MB");
        if (!new Set(["png", "jpg", "jpeg", "webp"]).has(extension ?? "")) throw new Error("Para esta vista usa una imagen PNG, JPG o WEBP");
        const dimensions = await localImageSize(sourceUrl);
        asset = { id: `preview-${crypto.randomUUID()}`, ...dimensions };
      } else {
        asset = await uploadImageFile(file);
      }
      const dimensions=asset.width&&asset.height?{width:asset.width,height:asset.height}:await localImageSize(sourceUrl);
      const fitted=coverImage(areaRect,dimensions.width,dimensions.height);
      const id=crypto.randomUUID();
      localObjectUrls.current.push(sourceUrl);
      rememberDimensions(id,dimensions.width,dimensions.height);
      // New upload replaces this view only. Other real views remain intact.
      applyElements(current=>[...current.filter(element=>element.printAreaId!==area.id||element.type!=="IMAGE"),{id,type:"IMAGE",printAreaId:area.id,...fitted,layerIndex:0,assetId:asset.id,originalStorageKey:previewOnly?"preview-only":"server-canonicalized",sourceUrl}]);
      setSelectedId(id);
    } catch (error) {
      URL.revokeObjectURL(sourceUrl);
      setUploadError(`${(error as Error).message}. Puedes intentarlo nuevamente sin perder tu diseño.`);
    } finally { setUploading(false); }
  }

  function updateElement(id: string, updates: Partial<EditorElement>) { applyElements((current) => current.map((element) => element.id === id ? { ...element, ...updates } as EditorElement : element)); }
  const visible=elements.filter(element=>element.printAreaId===area.id).sort((a,b)=>a.layerIndex-b.layerIndex);
  const selectedElement=visible.find(element=>element.id===selectedId)??[...visible].reverse().find(element=>element.type==="IMAGE")??visible.at(-1);
  const selectedImage=selectedElement?.type==="IMAGE"?selectedElement:undefined;
  const selectedText=selectedElement?.type==="TEXT"?selectedElement:undefined;
  const imageSource=selectedImage?sourceDimensions[selectedImage.id]:undefined;
  const effectiveDpi=selectedImage&&imageSource ? Math.floor(Math.min(
    imageSource.width/(selectedImage.width*selectedImage.scaleX/areaRect.width*area.realWidthCm/2.54),
    imageSource.height/(selectedImage.height*selectedImage.scaleY/areaRect.height*area.realHeightCm/2.54)
  )) : undefined;
  function addText(){
    const old=visible.find(e=>e.type==="TEXT");
    if(old){setSelectedId(old.id);return;}
    const id=crypto.randomUUID();
    applyElements(current=>[...current,{id,type:"TEXT",printAreaId:area.id,x:areaRect.x,y:areaRect.y+areaRect.height/3,width:areaRect.width,height:Math.min(90,areaRect.height*.45),scaleX:1,scaleY:1,rotation:0,layerIndex:1,content:"Tu texto",fontFamily:"Arial",fill:"#202124",align:"center"}]);
    setSelectedId(id);
  }
  function rotateSelected(){
    if(!selectedElement)return;
    const rotation=((selectedElement.rotation+90+180)%360+360)%360-180;
    updateElement(selectedElement.id,{rotation,...centerImage(areaRect,{...selectedElement,rotation})});
  }
  function removeSelected(){
    if(!selectedElement)return;
    applyElements(current=>current.filter(element=>element.id!==selectedElement.id));
    setSelectedId(null);
  }
  const coverScale=selectedImage?Math.max(areaRect.width/selectedImage.width,areaRect.height/selectedImage.height):1;
  const zoom=selectedImage?Math.round(selectedImage.scaleX/coverScale*100):100;
  function setZoom(percent:number){
    if(!selectedImage)return;
    const scale=Math.max(.01,Math.min(20,coverScale*percent/100));
    const angle=selectedImage.rotation*Math.PI/180,dx=selectedImage.width*(selectedImage.scaleX-scale)/2,dy=selectedImage.height*(selectedImage.scaleY-scale)/2;
    updateElement(selectedImage.id,{scaleX:scale,scaleY:scale,x:selectedImage.x+dx*Math.cos(angle)-dy*Math.sin(angle),y:selectedImage.y+dx*Math.sin(angle)+dy*Math.cos(angle)});
  }
  function resetImage(){
    if(!selectedImage)return;
    const fitted=coverImage(areaRect,selectedImage.width,selectedImage.height);
    updateElement(selectedImage.id,fitted);
  }
  function centerSelected(){
    if(selectedImage)updateElement(selectedImage.id,centerImage(areaRect,selectedImage));
  }
  function removeViewDesign(){
    applyElements(current=>current.filter(element=>element.printAreaId!==area.id));
    setSelectedId(null);
  }
  const isTextile=product.categorySlug==="textiles";
  const baseSrc=area.mockupImageUrl??product.imageUrl;
  const shadeSource=useHtmlImage(isTextile?baseSrc:undefined);
  const shade=useMemo(()=>shadeSource&&isTextile&&visible.length ? renderTextileShading(shadeSource,width,height) : undefined,[shadeSource,isTextile,width,height,visible.length]);
  const colorKey=variantColor && isTextile ? `${area.id}:${baseSrc}:${variantColor}` : "";
  const [colorResult,setColorResult]=useState<{key:string;url?:string;unsupported?:boolean}>();
  useEffect(()=>{
    if (!colorKey || !variantColor) return;
    let cancelled=false;
    void getPreviewImage(baseSrc).then(image=>{
      if(cancelled)return;
      const rendered=renderTextileBase(image,width,height,variantColor,area.colorMask);
      setColorResult(rendered.applied ? {key:colorKey,url:rendered.canvas.toDataURL("image/png")} : {key:colorKey,unsupported:true});
    }).catch(()=>{if(!cancelled)setColorResult({key:colorKey,unsupported:true});});
    return ()=>{cancelled=true;};
  },[baseSrc,variantColor,width,height,area.colorMask,colorKey,getPreviewImage]);
  const coloredUrl=colorResult?.key===colorKey?colorResult?.url:undefined;
  const colorUnavailable=colorResult?.key===colorKey&&colorResult?.unsupported;
  const canvas = <>
    {uploadError && <p className="inline-alert" role="alert">{uploadError}</p>}
    <div className={`canvas-shell${isTextile ? " textile-canvas" : ""}${isDrinkware ? " drinkware-canvas" : ""}`} ref={wrapRef} style={{aspectRatio:`${width}/${height}`,maxWidth:width}}>
      <NextImage className={area.mirrorMockup ? "mockup-mirrored" : undefined} src={coloredUrl ?? baseSrc} unoptimized={Boolean(coloredUrl)} alt={`Mockup de ${product.name}, ${area.name}`} fill sizes="(max-width: 940px) 100vw, 600px" priority />
      <Stage width={Math.round(width*stageScale)} height={Math.round(height*stageScale)} scaleX={stageScale} scaleY={stageScale} className="konva-stage">
        <Layer listening={false}>
          {!visible.length&&<Path data={maskPath(printableMask)} fill="rgba(128,109,240,.05)" stroke="#806df0" strokeWidth={2} dash={[10,8]}/>}
          {!visible.length&&exclusionRects.map(exclusion=><Path key={exclusion.id} data={maskPath(exclusion)} stroke="#ff5674" strokeWidth={2} dash={[6,5]}/>)}
        </Layer>
        <Layer>
          <MaskGroups clips={maskClips}>{visible.map(element=>element.type==="IMAGE"?<EditorImage key={element.id} element={element} selected={selectedElement?.id===element.id} onDimensions={rememberDimensions} onSelectedNode={attachTransformer} onSelect={()=>setSelectedId(element.id)} onChange={updates=>updateElement(element.id,updates)}/>:<EditorText key={element.id} element={element} selected={selectedElement?.id===element.id} onSelectedNode={attachTransformer} onSelect={()=>setSelectedId(element.id)} onChange={updates=>updateElement(element.id,updates)}/>)}</MaskGroups>
          {shade && <KonvaImage image={shade} width={width} height={height} x={area.mirrorMockup?width:0} scaleX={area.mirrorMockup?-1:1} listening={false} globalCompositeOperation="source-atop"/>}
        </Layer>
        <Layer>
          {selectedElement&&<Transformer key={selectedElement.id} ref={transformerRef} rotateEnabled flipEnabled={false} keepRatio enabledAnchors={["top-left","top-right","bottom-left","bottom-right"]} anchorSize={16} borderStrokeWidth={2} rotateAnchorOffset={28} boundBoxFunc={(oldBox,newBox)=>newBox.width<10||newBox.height<10?oldBox:newBox}/>}
        </Layer>
      </Stage>
      {!visible.length&&<span className="print-area-label">Área disponible para tu imagen</span>}
    </div>
    {colorUnavailable && <p className="editor-hint">Esta foto todavía no permite simular el color. El color seleccionado sí se aplicará al pedido.</p>}
  </>;

  return <div className="design-editor simple-design-editor">
    <div className="editor-upload-tools"><label className={`simple-upload-button button button-gradient${uploading?" disabled":""}`}>
      <ImagePlus size={20}/><span>{uploading?"Cargando imagen…":visible.some(e=>e.type==="IMAGE")?"Cambiar imagen":"Subir mi imagen"}</span>
      <input type="file" accept={previewOnly?"image/png,image/jpeg,image/webp":"image/png,image/jpeg,image/webp,image/svg+xml,.svg"} disabled={uploading} onChange={event=>{const file=event.target.files?.[0];event.target.value="";void uploadImage(file);}}/>
    </label><button type="button" className="button button-secondary" disabled={uploading} onClick={addText}><Type size={18}/> Agregar texto</button><button type="button" className="button button-secondary" disabled={!history.past.length||uploading} aria-label="Deshacer cambio" onClick={undo}><Undo2 size={18}/> Deshacer</button></div>
    {canvas}
    {selectedImage&&<div className="simple-image-controls">
      <div className="element-scale-control"><span>Tamaño</span><button type="button" onClick={()=>setZoom(zoom-10)} disabled={zoom<=25} aria-label="Reducir imagen"><Minus size={16}/></button><input type="range" min="25" max={Math.max(300,zoom)} step="5" value={zoom} onChange={event=>setZoom(Number(event.target.value))} aria-label="Tamaño de la imagen"/><button type="button" onClick={()=>setZoom(zoom+10)} disabled={zoom>=300} aria-label="Ampliar imagen"><Plus size={16}/></button></div>
      <div className="simple-image-actions"><button type="button" onClick={resetImage}><RefreshCw size={15}/> Ajustar a toda el área</button><button type="button" onClick={centerSelected}>Centrar</button><button type="button" className="danger-tool" onClick={removeSelected}><Trash2 size={15}/> Quitar</button></div>
    </div>}
    {visible.length>1&&<div className="simple-image-actions">{visible.map(element=><button type="button" key={element.id} aria-pressed={selectedElement?.id===element.id} onClick={()=>setSelectedId(element.id)}>{element.type==="IMAGE"?"Editar imagen":"Editar texto"}</button>)}</div>}
    {selectedText&&<div className="editor-text-controls"><label>Texto<input value={selectedText.content} maxLength={300} onChange={e=>updateElement(selectedText.id,{content:e.target.value||" "})}/></label><label>Color<input type="color" value={selectedText.fill} onChange={e=>updateElement(selectedText.id,{fill:e.target.value})}/></label><label>Letra<select value={selectedText.fontFamily} onChange={e=>updateElement(selectedText.id,{fontFamily:e.target.value as typeof selectedText.fontFamily})}>{["Arial","Georgia","Inter","Courier New","Trebuchet MS"].map(font=><option key={font}>{font}</option>)}</select></label><button type="button" className="button button-secondary" onClick={removeSelected}><Trash2 size={15}/> Quitar texto</button></div>}
    {selectedElement&&<div className="simple-image-actions"><button type="button" onClick={rotateSelected}><RotateCw size={15}/> Girar 90°</button>{["←","↑","↓","→"].map((arrow,index)=><button type="button" key={arrow} aria-label={["Mover izquierda","Mover arriba","Mover abajo","Mover derecha"][index]} onClick={()=>updateElement(selectedElement.id,{x:selectedElement.x+([-5,0,0,5][index]??0),y:selectedElement.y+([0,-5,5,0][index]??0)})}>{arrow}</button>)}<button type="button" onClick={removeViewDesign}>Limpiar esta vista</button></div>}
    {effectiveDpi!==undefined&&effectiveDpi<150&&<p className="inline-alert" role="status">Resolución estimada baja ({effectiveDpi} ppp). Usa una imagen más nítida o reduce el tamaño del diseño para imprimir mejor.</p>}
    {isTextile&&<p className="editor-hint">Simulación del estampado sobre la tela. Para logos sin recuadro, usa una imagen con fondo transparente (PNG o WEBP).</p>}
    <p className="editor-hint">{visible.length?"Arrastra la imagen para acomodarla. El recorte y las zonas protegidas se aplican automáticamente.":"Tu foto se ajustará automáticamente a toda la zona disponible."}</p>
  </div>;
}
