"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import type { PrintAreaView } from "@/src/modules/catalog/domain/catalog";
import type { CustomizationSpec } from "@/src/modules/customization/domain/customization";

export function DesignPrintDownload({orderNumber,areas,elements}:{orderNumber:string;areas:PrintAreaView[];elements:CustomizationSpec["elements"]}){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[areaId,setAreaId]=useState(areas[0]?.id??""),[dpi,setDpi]=useState(300),[mirror,setMirror]=useState(false);
  const area=areas.find(a=>a.id===areaId);if(!area)return null;
  async function download(){
    if(!area)return;setBusy(true);setMessage("");
    try{
      const {exportPrintDraft}=await import("@/src/modules/customization/ui/print-export");
      const blob=await exportPrintDraft(area,elements,dpi,mirror);
      const url=URL.createObjectURL(blob),link=document.createElement("a");
      link.href=url;link.download=`${orderNumber}-${area.key.replace(/[^a-zA-Z0-9_-]/g,"-")}-${dpi}ppp${mirror?"-espejo":""}.png`;link.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),3000);
      setMessage("Borrador generado. Revisa resolución, colores y montaje antes de publicar la prueba.");
    }catch(error){setMessage(error instanceof Error?error.message:"No se pudo generar el borrador.");}finally{setBusy(false);}
  }
  return <details className="proof-publisher"><summary><Download size={17}/><span><strong>Arte recortado para revisión</strong><small>PNG transparente · no es una prueba aprobada</small></span></summary><div className="proof-publisher-body"><label>Zona de impresión<select value={areaId} onChange={e=>setAreaId(e.target.value)}>{areas.map(a=><option key={a.id} value={a.id}>{a.name} ({a.realWidthCm} × {a.realHeightCm} cm)</option>)}</select></label><label>Resolución<select value={dpi} onChange={e=>setDpi(Number(e.target.value))}><option value={300}>300 ppp</option><option value={150}>150 ppp (archivos grandes)</option></select></label><label className="check-field"><input type="checkbox" checked={mirror} onChange={e=>setMirror(e.target.checked)}/> Voltear en espejo</label><p className="editor-hint">Se exporta el diseño del cliente, sin mockup ni zonas protegidas. No incorpora modificaciones posteriores del diseñador y no mejora la resolución original de las fotos.</p><button type="button" className="button button-secondary" disabled={busy} onClick={()=>void download()}><Download size={16}/>{busy?"Preparando…":"Descargar borrador PNG"}</button>{message&&<p role="status">{message}</p>}</div></details>;
}
