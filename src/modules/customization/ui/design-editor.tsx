"use client";

import Konva from "konva";
import NextImage from "next/image";
import { Group, Image as KonvaImage, Layer, Path, Stage, Text, Transformer } from "react-konva";
import { AlignCenter, BringToFront, Copy, Frame, ImagePlus, Layers3, Minus, MousePointer2, Palette, Plus, Redo2, RotateCcw, SendToBack, Sparkles, Trash2, Type, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { PrintAreaView, ProductView } from "@/src/modules/catalog/domain/catalog";
import { designCanvasSize } from "@/src/modules/customization/domain/print-layout";
import { maskPath, scaleMask } from "@/src/modules/catalog/domain/print-mask";
import type { CustomizationSpec } from "@/src/modules/customization/domain/customization";

type EditorElement =
  | { id: string; type: "TEXT"; printAreaId: string; x: number; y: number; width: number; height: number; scaleX: number; scaleY: number; rotation: number; layerIndex: number; content: string; fontFamily: "Inter" | "Arial" | "Georgia" | "Courier New" | "Trebuchet MS"; fill: string; align: "left" | "center" | "right" }
  | { id: string; type: "IMAGE"; printAreaId: string; x: number; y: number; width: number; height: number; scaleX: number; scaleY: number; rotation: number; layerIndex: number; assetId: string; originalStorageKey: string; sourceUrl: string };

type SampleTemplate = { id: string; name: string; preview: string; content: string; fontFamily: Extract<EditorElement, { type: "TEXT" }>["fontFamily"]; fill: string; background: string };

type EditorSnapshot = {
  elements: CustomizationSpec["elements"];
  previewDataUrl?: string;
  width: number;
  height: number;
};

type HistoryState = { past: EditorElement[][]; present: EditorElement[]; future: EditorElement[][] };
type HistoryAction =
  | { type: "APPLY"; update: (current: EditorElement[]) => EditorElement[] }
  | { type: "UNDO" }
  | { type: "REDO" };

function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  if (action.type === "UNDO") {
    const previous = state.past.at(-1);
    return previous ? { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future].slice(0, 50) } : state;
  }
  if (action.type === "REDO") {
    const next = state.future[0];
    return next ? { past: [...state.past, state.present].slice(-50), present: next, future: state.future.slice(1) } : state;
  }
  const next = action.update(state.present);
  if (next === state.present) return state;
  return { past: [...state.past, state.present].slice(-50), present: next, future: [] };
}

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

const sampleTemplates: Record<"carcasas" | "textiles" | "general", SampleTemplate[]> = {
  carcasas: [
    { id: "case-initials", name: "Iniciales", preview: "DG", content: "D G", fontFamily: "Georgia", fill: "#f7f2ea", background: "linear-gradient(135deg,#15171b,#806df0)" },
    { id: "case-mode", name: "Modo ON", preview: "MODO\nON", content: "MODO\nON", fontFamily: "Inter", fill: "#20232a", background: "linear-gradient(135deg,#67e4c9,#f4fffb)" },
    { id: "case-style", name: "Mi estilo", preview: "MI\nESTILO", content: "MI\nESTILO", fontFamily: "Trebuchet MS", fill: "#ffffff", background: "linear-gradient(135deg,#ff4f9a,#ffb15c)" },
  ],
  textiles: [
    { id: "tee-urban", name: "Urban 18", preview: "URBAN\n18", content: "URBAN\n18", fontFamily: "Inter", fill: "#f8f4ed", background: "linear-gradient(135deg,#20232a,#555b66)" },
    { id: "tee-team", name: "Mi equipo", preview: "EQUIPO", content: "MI EQUIPO", fontFamily: "Trebuchet MS", fill: "#172c70", background: "linear-gradient(135deg,#d9e5ff,#ffffff)" },
    { id: "tee-birthday", name: "Cumpleaños", preview: "FELIZ\nCUMPLE", content: "FELIZ\nCUMPLE", fontFamily: "Georgia", fill: "#a51f57", background: "linear-gradient(135deg,#ffe0ed,#fff5bd)" },
  ],
  general: [
    { id: "gift-mom", name: "Mejor mamá", preview: "MEJOR\nMAMÁ", content: "MEJOR\nMAMÁ", fontFamily: "Georgia", fill: "#a51f57", background: "linear-gradient(135deg,#ffe0ed,#fff)" },
    { id: "gift-coffee", name: "Café e ideas", preview: "CAFÉ &\nIDEAS", content: "CAFÉ &\nIDEAS", fontFamily: "Inter", fill: "#4b2d1f", background: "linear-gradient(135deg,#eac9a5,#fff2d8)" },
    { id: "gift-name", name: "Nombre", preview: "TU\nNOMBRE", content: "TU NOMBRE", fontFamily: "Trebuchet MS", fill: "#173b77", background: "linear-gradient(135deg,#d8efff,#f5fbff)" },
  ],
};

function useHtmlImage(src?: string) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) return;
    const next = new window.Image();
    next.crossOrigin = "anonymous";
    next.onload = () => setImage(next);
    next.src = src;
    return () => { next.onload = null; };
  }, [src]);
  return image;
}

function localImageSize(sourceUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error("No pudimos leer esta imagen. Prueba con otro archivo PNG, JPG o WEBP"));
    image.src = sourceUrl;
  });
}

function EditorImage({ element, selected, onSelect, onChange, onSelectedNode }: { element: Extract<EditorElement, { type: "IMAGE" }>; selected: boolean; onSelect: () => void; onChange: (updates: Partial<EditorElement>) => void; onSelectedNode: (node: Konva.Node)=>void }) {
  const image = useHtmlImage(element.sourceUrl);
  const nodeRef = useRef<Konva.Image>(null);
  useEffect(() => { if (selected && image && nodeRef.current) onSelectedNode(nodeRef.current); }, [image, selected, onSelectedNode]);
  return <>{image && <KonvaImage ref={nodeRef} image={image} {...element} draggable onClick={onSelect} onTap={onSelect} onDragEnd={(event) => onChange({ x: event.target.x(), y: event.target.y() })} onTransformEnd={() => { const node = nodeRef.current; if (node) onChange({ x: node.x(), y: node.y(), scaleX: Math.max(.1, node.scaleX()), scaleY: Math.max(.1, node.scaleY()), rotation: node.rotation() }); }} />}</>;
}

function EditorText({ element, selected, onSelect, onChange, onSelectedNode }: { element: Extract<EditorElement, { type: "TEXT" }>; selected: boolean; onSelect: () => void; onChange: (updates: Partial<EditorElement>) => void; onSelectedNode: (node: Konva.Node)=>void }) {
  const nodeRef = useRef<Konva.Text>(null);
  useEffect(() => { if (selected && nodeRef.current) onSelectedNode(nodeRef.current); }, [selected, onSelectedNode]);
  return <><Text ref={nodeRef} {...element} text={element.content} fontSize={30} fontStyle="bold" verticalAlign="middle" draggable onClick={onSelect} onTap={onSelect} onDragEnd={(event) => onChange({ x: event.target.x(), y: event.target.y() })} onTransformEnd={() => { const node = nodeRef.current; if (node) onChange({ x: node.x(), y: node.y(), scaleX: Math.max(.1, node.scaleX()), scaleY: Math.max(.1, node.scaleY()), rotation: node.rotation() }); }} /></>;
}

// Nested intersections subtract the union of holes, even when they overlap.
function MaskGroups({clips,children}:{clips:Path2D[];children:ReactNode}) {
  return clips.reduceRight<ReactNode>((inner,path,index)=><Group clipFunc={()=>[path,index===0?"nonzero":"evenodd"]}>{inner}</Group>,children);
}
function loadPreviewImage(src:string):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{const image=new window.Image();image.crossOrigin="anonymous";image.onload=()=>resolve(image);image.onerror=reject;image.src=src;});}
async function renderPreview({elements,area,product,variantColor,width,height,maskClips,getImage}:{elements:EditorElement[];area:PrintAreaView;product:ProductView;variantColor?:string;width:number;height:number;maskClips:Path2D[];getImage:(src:string)=>Promise<HTMLImageElement>}){
  const canvas=document.createElement("canvas"); const factor=Math.min(1,480/Math.max(width,height)); canvas.width=Math.max(1,Math.round(width*factor));canvas.height=Math.max(1,Math.round(height*factor));
  const ctx=canvas.getContext("2d");if(!ctx)return "";
  ctx.scale(factor,factor);ctx.fillStyle="#f5f3f7";ctx.fillRect(0,0,width,height);
  const base=await getImage(area.mockupImageUrl??product.imageUrl);
  ctx.save();if(area.mirrorMockup){ctx.translate(width,0);ctx.scale(-1,1);}ctx.drawImage(base,0,0,width,height);ctx.restore();
  // Tint transparent textile silhouettes just like the live preview.
  if(product.categorySlug==="textiles"&&variantColor){const tint=document.createElement("canvas");tint.width=canvas.width;tint.height=canvas.height;const t=tint.getContext("2d");if(t){t.scale(factor,factor);if(area.mirrorMockup){t.translate(width,0);t.scale(-1,1);}t.drawImage(base,0,0,width,height);t.globalCompositeOperation="source-in";t.fillStyle=variantColor;t.fillRect(0,0,width,height);ctx.globalAlpha=.65;ctx.drawImage(tint,0,0,width,height);ctx.globalAlpha=1;}}
  for (const [index,path] of maskClips.entries()) ctx.clip(path,index===0?"nonzero":"evenodd");
  for(const element of elements.filter(e=>e.printAreaId===area.id).sort((a,b)=>a.layerIndex-b.layerIndex)){
    ctx.save();ctx.translate(element.x,element.y);ctx.rotate(element.rotation*Math.PI/180);ctx.scale(element.scaleX,element.scaleY);
    if(element.type==="IMAGE"){try{ctx.drawImage(await getImage(element.sourceUrl),0,0,element.width,element.height);}catch{/* unavailable image: original remains attached */}}
    else {const text=new Konva.Text({text:element.content,width:element.width,height:element.height,fontSize:30,fontFamily:element.fontFamily,fontStyle:"bold",fill:element.fill,align:element.align,verticalAlign:"middle"});ctx.drawImage(text.toCanvas({pixelRatio:Math.min(1,Math.sqrt(1_000_000/(element.width*element.height)))}),0,0,element.width,element.height);text.destroy();}
    ctx.restore();
  }
  return canvas.toDataURL("image/jpeg",.8);
}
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
  const [history, dispatchHistory] = useReducer(historyReducer, undefined, (): HistoryState => {
    if (initialElements.length) return { past: [], present: hydrateElements(initialElements), future: [] };
    try {
      const saved = window.localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved) as { elements?: CustomizationSpec["elements"] };
        if (parsed.elements?.length) return { past: [], present: hydrateElements(parsed.elements), future: [] };
      }
    } catch {
      window.localStorage.removeItem(draftKey);
    }
    return { past: [], present: [], future: [] };
  });
  const elements = history.present;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [text, setText] = useState("TU IDEA");
  const [font, setFont] = useState<Extract<EditorElement, { type: "TEXT" }>["fontFamily"]>("Inter");
  const [fill, setFill] = useState("#20232a");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [activeTool, setActiveTool] = useState<"IMAGE" | "TEXT" | "DESIGNS" | "LAYERS">("IMAGE");
  const isDrinkware = product.categorySlug === "mugs-termos";

  const applyElements = useCallback((update: (current: EditorElement[]) => EditorElement[]) => dispatchHistory({ type: "APPLY", update }), []);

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
    const outer = new Path2D(area.allowOverflow && (!area.shape || area.shape==="RECTANGLE") ? whole : maskPath(printableMask));
    const holes = exclusionRects.map(exclusion=>new Path2D(whole+" "+maskPath(exclusion)));
    return [outer,...holes];
  },[area.allowOverflow,area.shape,printableMask,exclusionRects,width,height]);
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
  function addText() {
    const id = crypto.randomUUID();
    applyElements((current) => [...current, { id, type: "TEXT", printAreaId: area.id, x: areaRect.x + 16, y: areaRect.y + areaRect.height / 2 - 25, width: Math.max(100, areaRect.width - 32), height: 55, scaleX: 1, scaleY: 1, rotation: 0, layerIndex: current.length, content: text || "TU IDEA", fontFamily: font, fill, align: "center" }]);
    setSelectedId(id);
  }

  async function uploadImage(file?: File) {
    if (!file) return;
    setUploading(true); setUploadError("");
    const sourceUrl = URL.createObjectURL(file);
    try {
      let asset: { id: string; width?: number; height?: number };
      if (previewOnly) {
        const extension = file.name.split(".").pop()?.toLowerCase();
        if (file.size < 1 || file.size > 12 * 1024 * 1024) throw new Error("La imagen debe pesar menos de 12 MB");
        if (!new Set(["png", "jpg", "jpeg", "webp"]).has(extension ?? "")) throw new Error("Para esta vista usa una imagen PNG, JPG o WEBP");
        const dimensions = await localImageSize(sourceUrl);
        asset = { id: `preview-${crypto.randomUUID()}`, ...dimensions };
      } else {
        const form = new FormData(); form.set("file", file);
        const response = await fetch("/api/uploads", { method: "POST", body: form });
        const data = await response.json() as { asset?: { id: string; width?: number; height?: number }; message?: string };
        if (!response.ok || !data.asset) throw new Error(data.message ?? "No pudimos cargar la imagen");
        asset = data.asset;
      }
      const naturalRatio = (asset.width ?? 1) / (asset.height ?? 1);
      const targetWidth = Math.min(areaRect.width * (isDrinkware ? .82 : .72), 240);
      const targetHeight = targetWidth / naturalRatio;
      const id = crypto.randomUUID();
      localObjectUrls.current.push(sourceUrl);
      applyElements((current) => [...current, { id, type: "IMAGE", printAreaId: area.id, x: areaRect.x + (areaRect.width - targetWidth) / 2, y: areaRect.y + (areaRect.height - targetHeight) / 2, width: targetWidth, height: targetHeight, scaleX: 1, scaleY: 1, rotation: 0, layerIndex: current.length, assetId: asset.id, originalStorageKey: previewOnly ? "preview-only" : "server-canonicalized", sourceUrl }]);
      setSelectedId(id);
    } catch (error) {
      URL.revokeObjectURL(sourceUrl);
      setUploadError(`${(error as Error).message}. Puedes intentarlo nuevamente sin perder tu diseño.`);
    } finally { setUploading(false); }
  }

  function updateElement(id: string, updates: Partial<EditorElement>) { applyElements((current) => current.map((element) => element.id === id ? { ...element, ...updates } as EditorElement : element)); }
  function removeSelected() { if (selectedId) { applyElements((current) => current.filter((element) => element.id !== selectedId)); setSelectedId(null); } }
  function duplicateSelected() { const selected = elements.find((element) => element.id === selectedId); if (!selected) return; const id = crypto.randomUUID(); applyElements((current) => [...current, { ...selected, id, x: selected.x + 12, y: selected.y + 12, layerIndex: current.length }]); setSelectedId(id); }
  function moveLayer(direction: "front" | "back") { if (!selectedId) return; applyElements((current) => { const selected = current.find((element) => element.id === selectedId); if (!selected) return current; const rest = current.filter((element) => element.id !== selectedId); const ordered = direction === "front" ? [...rest, selected] : [selected, ...rest]; return ordered.map((element, index) => ({ ...element, layerIndex: index })); }); }
  function centerSelected() { const selected = elements.find((element) => element.id === selectedId); if (selected) updateElement(selected.id, { x: areaRect.x + (areaRect.width - selected.width * selected.scaleX) / 2, y: areaRect.y + (areaRect.height - selected.height * selected.scaleY) / 2 }); }
  function setSelectedScale(percent: number) { if (!selectedId) return; const scale = Math.min(12, Math.max(.1, percent / 100)); updateElement(selectedId, { scaleX: scale, scaleY: scale }); }
  function fitSelected(mode: "contain" | "cover") {
    const selected = elements.find((element) => element.id === selectedId && element.printAreaId === area.id); if (!selected) return;
    const horizontal = areaRect.width / selected.width; const vertical = areaRect.height / selected.height;
    const scale = Math.min(12, Math.max(.1, mode === "contain" ? Math.min(horizontal, vertical) : Math.max(horizontal, vertical)));
    updateElement(selected.id, { scaleX: scale, scaleY: scale, rotation:0, x: areaRect.x + (areaRect.width - selected.width * scale) / 2, y: areaRect.y + (areaRect.height - selected.height * scale) / 2 });
  }
  function applySample(template: SampleTemplate) {
    const id = crypto.randomUUID(); const width = Math.max(90, areaRect.width * .82); const height = Math.min(120, Math.max(65, areaRect.height * .28));
    applyElements((current) => [...current, { id, type: "TEXT", printAreaId: area.id, x: areaRect.x + (areaRect.width - width) / 2, y: areaRect.y + (areaRect.height - height) / 2, width, height, scaleX: 1, scaleY: 1, rotation: 0, layerIndex: current.length, content: template.content, fontFamily: template.fontFamily, fill: template.fill, align: "center" }]);
    setText(template.content); setFont(template.fontFamily); setFill(template.fill); setSelectedId(id);
  }

  const visible = elements.filter((element) => element.printAreaId === area.id).sort((a, b) => a.layerIndex - b.layerIndex);
  const selectedElement = elements.find((element) => element.id === selectedId && element.printAreaId === area.id);
  const selectedScale = selectedElement ? Math.round(((selectedElement.scaleX + selectedElement.scaleY) / 2) * 100) : 100;
  const isPhoneCase = product.categorySlug === "carcasas";
  const templates = sampleTemplates[isPhoneCase ? "carcasas" : product.categorySlug === "textiles" ? "textiles" : "general"];
  const isColorableTextile = product.categorySlug === "textiles" && Boolean(variantColor);
  const textileMask = area.mockupImageUrl ?? product.imageUrl;
  const textileColorStyle = isColorableTextile ? { backgroundColor: variantColor, maskImage: `url(${textileMask})`, WebkitMaskImage: `url(${textileMask})`, ...(area.mirrorMockup ? { transform: "scaleX(-1)" } : {}) } as CSSProperties : undefined;
  const scaleControl = <div className="element-scale-control"><span>Tamaño</span><button type="button" onClick={() => setSelectedScale(selectedScale - 10)} disabled={!selectedElement || selectedScale <= 10} aria-label="Reducir elemento"><Minus size={15} /></button><input type="range" min="10" max="1200" step="5" value={selectedScale} disabled={!selectedElement} onChange={(event) => setSelectedScale(Number(event.target.value))} aria-label="Tamaño del elemento seleccionado" /><output>{selectedElement ? `${selectedScale}%` : "—"}</output><button type="button" onClick={() => setSelectedScale(selectedScale + 10)} disabled={!selectedElement || selectedScale >= 1200} aria-label="Agrandar elemento"><Plus size={15} /></button></div>;
  const fitControls = <div className="element-fit-actions"><button type="button" disabled={!selectedElement} onClick={() => fitSelected("contain")}><Frame size={15} /> Ajustar completo</button><button type="button" disabled={!selectedElement} onClick={() => fitSelected("cover")}><Sparkles size={15} /> Rellenar área</button></div>;
  const selectedTextEditor = selectedElement?.type === "TEXT" ? <div className="selected-text-editor"><label>Editar texto<input value={selectedElement.content} maxLength={300} onChange={(event) => updateElement(selectedElement.id, { content: event.target.value })} /></label><label>Fuente<select value={selectedElement.fontFamily} onChange={(event) => updateElement(selectedElement.id, { fontFamily: event.target.value as typeof selectedElement.fontFamily })}><option>Inter</option><option>Arial</option><option>Georgia</option><option>Courier New</option><option>Trebuchet MS</option></select></label><label>Color<input type="color" value={selectedElement.fill} onChange={(event) => updateElement(selectedElement.id, { fill: event.target.value })} /></label></div> : null;
  const samples = <div className="sample-design-grid">{templates.map((template) => <button type="button" key={template.id} onClick={() => applySample(template)} aria-label={`Usar diseño ${template.name}`}><span style={{ background: template.background, color: template.fill }}>{template.preview}</span><strong>{template.name}</strong><small>Usar y editar</small></button>)}</div>;
  const layerTools = <div className="layer-tools"><button type="button" onClick={() => dispatchHistory({ type: "UNDO" })} disabled={!history.past.length} title="Deshacer"><Undo2 size={17} /></button><button type="button" onClick={() => dispatchHistory({ type: "REDO" })} disabled={!history.future.length} title="Rehacer"><Redo2 size={17} /></button><button type="button" onClick={duplicateSelected} disabled={!selectedElement} title="Duplicar"><Copy size={17} /></button><button type="button" onClick={centerSelected} disabled={!selectedElement} title="Centrar"><AlignCenter size={17} /></button><button type="button" onClick={() => moveLayer("front")} disabled={!selectedElement} title="Traer al frente"><BringToFront size={17} /></button><button type="button" onClick={() => moveLayer("back")} disabled={!selectedElement} title="Enviar atrás"><SendToBack size={17} /></button><button type="button" onClick={() => selectedElement && updateElement(selectedElement.id, { rotation: 0, scaleX: 1, scaleY: 1 })} disabled={!selectedElement} title="Restablecer transformación"><RotateCcw size={17} /></button><button type="button" className="danger-tool" onClick={removeSelected} disabled={!selectedElement} title="Eliminar"><Trash2 size={17} /></button></div>;
  const canvas = <>
    {uploadError && <p className="inline-alert" role="alert">{uploadError}</p>}
    <div className={`canvas-shell${isColorableTextile ? " textile-canvas" : ""}${isDrinkware ? " drinkware-canvas" : ""}`} ref={wrapRef} style={{aspectRatio:`${width}/${height}`,maxWidth:width}}>
      <NextImage className={area.mirrorMockup ? "mockup-mirrored" : undefined} src={area.mockupImageUrl ?? product.imageUrl} alt={`Mockup de ${product.name}, ${area.name}`} fill sizes="(max-width: 940px) 100vw, 600px" priority />
      {textileColorStyle && <span className="textile-color-layer" style={textileColorStyle} aria-hidden="true" />}
      <Stage width={Math.round(width*stageScale)} height={Math.round(height*stageScale)} scaleX={stageScale} scaleY={stageScale} className="konva-stage" onMouseDown={(event) => { if (event.target === event.target.getStage()) setSelectedId(null); }} onTouchStart={(event) => { if (event.target === event.target.getStage()) setSelectedId(null); }}>
        <Layer listening={false}>
          {<Path data={maskPath(printableMask)} fill="rgba(128,109,240,.06)" stroke="#806df0" strokeWidth={2} dash={[10,8]}/>}
          {exclusionRects.map(exclusion=><Path key={exclusion.id} data={maskPath(exclusion)} stroke="#ff5674" strokeWidth={2} dash={[6,5]}/>)}
        </Layer>
        <Layer>
          <MaskGroups clips={maskClips}>{visible.map(element=>element.type==="IMAGE"?<EditorImage key={element.id} element={element} selected={selectedId===element.id} onSelectedNode={attachTransformer} onSelect={()=>setSelectedId(element.id)} onChange={updates=>updateElement(element.id,updates)}/>:<EditorText key={element.id} element={element} selected={selectedId===element.id} onSelectedNode={attachTransformer} onSelect={()=>setSelectedId(element.id)} onChange={updates=>updateElement(element.id,updates)}/>)}</MaskGroups>
          {selectedElement&&<Transformer key={selectedElement.id} ref={transformerRef} rotateEnabled flipEnabled={false} anchorSize={16} borderStrokeWidth={2} rotateAnchorOffset={28} boundBoxFunc={(oldBox,newBox)=>newBox.width<10||newBox.height<10?oldBox:newBox}/>}
        </Layer>
      </Stage>
      <span className="print-area-label">{isDrinkware ? "Área de impresión frontal" : area.name} · {area.shape === "CIRCLE" ? "circular · " : area.shape === "ROUNDED" ? "redondeada · " : ""}{area.realWidthCm} × {area.realHeightCm} cm{area.allowOverflow ? " · edición libre" : ""}{exclusionRects.length ? " · zona protegida" : ""}</span>
    </div>
  </>;

  if (isPhoneCase) return (
    <div className="design-editor case-design-editor">
      <div className="case-editor-header"><div><span>Mesa de diseño</span><strong>{product.deviceModel ?? product.name}</strong></div><p><MousePointer2 size={15} /> Arrastra, escala y gira sobre la carcasa</p></div>
      <div className="case-editor-grid">
        <div className="case-tool-rail" role="tablist" aria-label="Herramientas de la carcasa">
          <button role="tab" aria-selected={activeTool === "IMAGE"} className={activeTool === "IMAGE" ? "active" : ""} onClick={() => setActiveTool("IMAGE")}><ImagePlus size={21} /><span>Imagen</span></button>
          <button role="tab" aria-selected={activeTool === "TEXT"} className={activeTool === "TEXT" ? "active" : ""} onClick={() => setActiveTool("TEXT")}><Type size={21} /><span>Texto</span></button>
          <button role="tab" aria-selected={activeTool === "DESIGNS"} className={activeTool === "DESIGNS" ? "active" : ""} onClick={() => setActiveTool("DESIGNS")}><Palette size={21} /><span>Diseños</span></button>
          <button role="tab" aria-selected={activeTool === "LAYERS"} className={activeTool === "LAYERS" ? "active" : ""} onClick={() => setActiveTool("LAYERS")}><Layers3 size={21} /><span>Capas</span><small>{visible.length}</small></button>
        </div>
        <section className="case-tool-panel">
          {activeTool === "IMAGE" && <div className="case-tool-section"><p className="case-tool-kicker">Tu archivo original</p><h2>Añade una imagen</h2><p>Usa PNG con fondo transparente o una fotografía de buena resolución.</p><label className={uploading ? "case-upload-dropzone disabled" : "case-upload-dropzone"}><ImagePlus size={27} /><strong>{uploading ? "Subiendo archivo…" : "Seleccionar imagen"}</strong><span>PNG, JPG, WEBP o SVG seguro · máximo 12 MB</span><input type="file" accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml" disabled={uploading} onChange={(event) => void uploadImage(event.target.files?.[0])} /></label></div>}
          {activeTool === "TEXT" && <div className="case-tool-section"><p className="case-tool-kicker">Mensaje personalizado</p><h2>Añade texto</h2><label>Contenido<input value={text} maxLength={100} onChange={(event) => setText(event.target.value)} /></label><label>Fuente<select value={font} onChange={(event) => setFont(event.target.value as typeof font)}><option>Inter</option><option>Arial</option><option>Georgia</option><option>Courier New</option><option>Trebuchet MS</option></select></label><label>Color<input className="case-color-input" type="color" value={fill} onChange={(event) => setFill(event.target.value)} /></label><button className="button button-gradient button-block" onClick={addText}><Type size={17} /> Añadir al diseño</button></div>}
          {activeTool === "DESIGNS" && <div className="case-tool-section"><p className="case-tool-kicker">Inspiración editable</p><h2>Diseños de muestra</h2><p>Elige uno como punto de partida y cambia texto, color, tamaño o posición.</p>{samples}</div>}
          {activeTool === "LAYERS" && <div className="case-tool-section"><p className="case-tool-kicker">Orden del diseño</p><h2>Capas</h2>{visible.length ? <div className="case-layer-list">{[...visible].reverse().map((element, index) => <button className={element.id === selectedId ? "active" : ""} key={element.id} onClick={() => setSelectedId(element.id)}><span>{element.type === "IMAGE" ? <ImagePlus size={16} /> : <Type size={16} />}{element.type === "IMAGE" ? `Imagen ${visible.length - index}` : element.content}</span><small>{element.id === selectedId ? "Seleccionada" : "Seleccionar"}</small></button>)}</div> : <div className="case-layers-empty"><Layers3 size={27} /><p>Aún no has añadido elementos.</p></div>}</div>}
          <div className="case-selection-tools"><span>{selectedElement ? "Editar selección" : "Selecciona un elemento"}</span>{selectedTextEditor}{scaleControl}{fitControls}{layerTools}</div>
        </section>
        <div className="case-canvas-column">{canvas}</div>
      </div>
      <p className="editor-hint">El borde morado es la máscara de impresión; las zonas rosadas quedan sin diseño. Puedes mover y escalar la foto detrás de la máscara. La vista es una prueba; producción conserva el archivo original.</p>
    </div>
  );

  return (
    <div className="design-editor">
      <details className="sample-designs-drawer"><summary><Palette size={18} /><span><strong>Diseños de muestra</strong><small>Elige uno y personalízalo</small></span></summary>{samples}</details>
      <div className="editor-toolbar" aria-label="Herramientas de diseño">
        <div className="text-tool"><input value={text} maxLength={100} aria-label="Texto a agregar" onChange={(event) => setText(event.target.value)} /><select value={font} aria-label="Fuente" onChange={(event) => setFont(event.target.value as typeof font)}><option>Inter</option><option>Arial</option><option>Georgia</option><option>Courier New</option><option>Trebuchet MS</option></select><input type="color" value={fill} aria-label="Color del texto" onChange={(event) => setFill(event.target.value)} /><button onClick={addText} title="Agregar texto"><Type size={18} /><span>Texto</span></button></div>
        <label className={uploading ? "tool-button disabled" : "tool-button"}><ImagePlus size={18} /><span>{uploading ? "Subiendo…" : "Imagen"}</span><input type="file" accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml" disabled={uploading} onChange={(event) => void uploadImage(event.target.files?.[0])} /></label>
        {layerTools}
      </div>
      {visible.length>0&&<label className="mask-layer-select">Elemento<select value={selectedId??""} onChange={event=>setSelectedId(event.target.value||null)}><option value="">Selecciona una capa</option>{visible.map((e,i)=><option key={e.id} value={e.id}>{e.type==="IMAGE"?`Imagen ${i+1}`:e.content}</option>)}</select></label>}
      {selectedTextEditor}
      {scaleControl}
      {fitControls}
      {canvas}
      <p className="editor-hint">{isDrinkware ? "Esta es una vista frontal simple: arrastra la foto y usa los puntos blancos para decidir exactamente qué parte cubre el área morada. No es una simulación 3D." : <>Arrastra la imagen y usa los puntos blancos de las esquinas para ampliarla, reducirla o girarla. {area.allowOverflow && (!area.shape || area.shape==="RECTANGLE") ? "Puedes extenderla fuera del borde morado, sin tapar las zonas protegidas." : "El borde morado indica el área imprimible."} Las zonas rosadas quedan sin impresión. Tu avance se guarda automáticamente y producción utiliza tu archivo original.</>}</p>
    </div>
  );
}
