"use client";

import Image from "next/image";
import { Download, FileArchive, Image as ImageIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { ProductView } from "@/src/modules/catalog/domain/catalog";
import { type OrderDesignView, originalDownloadUrl, safeFilePart } from "@/src/modules/admin/domain/order-designs";
import { DesignPrintDownload } from "./design-print-download";

type PreviewProduct=Pick<ProductView,"categorySlug"|"imageUrl">;
function SavedViewPreview({view,product,variantColor,filename}:{view:OrderDesignView;product:PreviewProduct;variantColor?:string;filename:string}){
  const [result,setResult]=useState<{url?:string;error?:string}>({});
  const missingOriginal=view.files.some(file=>!file.asset);
  useEffect(()=>{
    if(!view.area||missingOriginal)return;
    let active=true;
    void import("@/src/modules/customization/ui/design-preview").then(async ({renderSavedDesignPreview})=>{
      const url=await renderSavedDesignPreview(view.area!,view.elements,product,variantColor);
      if(!url)throw new Error("No se pudo generar la vista.");
      if(active)setResult({url});
    }).catch(error=>{if(active)setResult({error:error instanceof Error?error.message:"La vista no está disponible."});});
    return()=>{active=false;};
  },[view,product,variantColor,missingOriginal]);
  return <div className="design-preview-wrap">{!view.area?<p>El pedido antiguo no conservó la geometría de esta vista. Los archivos originales siguen disponibles debajo.</p>:missingOriginal?<p className="inline-alert">Faltan originales. No se mostrará una vista incompleta del diseño.</p>:result.url?<><Image unoptimized src={result.url} alt={`Diseño del cliente: ${view.label}`} width={480} height={480} className="design-preview-image"/><a className="button button-secondary" href={result.url} download={filename}><Download size={16}/> Descargar vista JPG</a></>:<div className="design-preview-empty"><ImageIcon size={24}/><p role="status">{result.error??"Reconstruyendo la vista del cliente…"}</p></div>}</div>;
}

type Props={itemId:string;orderNumber:string;productName:string;categoryName:string;variantName:string;quantity:number;instructions?:string;views:OrderDesignView[];previewProduct:PreviewProduct;variantColor?:string};
export function OrderDesignFiles({itemId,orderNumber,productName,categoryName,variantName,quantity,instructions,views,previewProduct,variantColor}:Props){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const files=views.flatMap(view=>view.files.map(file=>({...file,folder:view.folder})));
  const available=files.filter(file=>file.asset);
  const root=[orderNumber,categoryName,productName,itemId.slice(-8)].map(safeFilePart).join("-");
  async function downloadZip(){
    setBusy(true);setMessage("");
    try{
      if(available.length!==files.length)throw new Error("Faltan archivos originales. Descarga los disponibles individualmente.");
      const {buildDesignZip,MAX_DESIGN_ZIP_BYTES}=await import("@/src/modules/admin/domain/design-zip");
      if(available.reduce((n,f)=>n+(f.asset?.sizeBytes??0),0)>MAX_DESIGN_ZIP_BYTES)throw new Error("Los originales son demasiado grandes para un ZIP. Descárgalos individualmente.");
      const entries:{name:string;bytes:Uint8Array<ArrayBuffer>}[]=[];
      let total=0;
      for(const [index,file] of available.entries()){
        setMessage(`Preparando archivo ${index+1} de ${available.length}…`);
        const response=await fetch(originalDownloadUrl(itemId,file.assetId),{cache:"no-store"});
        if(!response.ok)throw new Error(`No se pudo descargar ${file.filename}. No se generó un ZIP incompleto.`);
        const bytes=new Uint8Array(await response.arrayBuffer());total+=bytes.length;
        if(bytes.length!==file.asset?.sizeBytes||total>MAX_DESIGN_ZIP_BYTES)throw new Error("El tamaño de un original no coincide o el paquete supera el límite. Descarga individualmente.");
        entries.push({name:`${root}/${file.folder}/${file.filename}`,bytes});
      }
      const notes=[orderNumber,categoryName,productName,variantName,`Cantidad: ${quantity}`,`Indicaciones: ${instructions||"Sin indicaciones adicionales"}`,"",...views.flatMap(v=>[v.label,...v.elements.flatMap(e=>e.type==="TEXT"?[`Texto: ${e.content} | ${e.fontFamily} | ${e.fill}`]:[]),...v.files.map(f=>f.filename),""])].join("\n");
      entries.push({name:`${root}/instrucciones.txt`,bytes:new TextEncoder().encode(notes)});
      const url=URL.createObjectURL(buildDesignZip(entries)),link=document.createElement("a");link.href=url;link.download=`${root}.zip`;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
      setMessage("ZIP preparado con todos los originales y las indicaciones.");
    }catch(error){setMessage(error instanceof Error?error.message:"No se pudo preparar el ZIP.");}finally{setBusy(false);}
  }
  if(!views.length)return <p className="inline-alert">No se encontraron elementos personalizados en este pedido.</p>;
  return <><div className="design-download-bar"><div><h2>Vistas y archivos originales</h2><p>{views.length} vistas diseñadas · {available.length} de {files.length} imágenes disponibles</p></div><button type="button" className="button button-gradient" disabled={busy||!files.length||files.length!==available.length} onClick={()=>void downloadZip()}><FileArchive size={19}/>{busy?"Preparando ZIP…":"Descargar todos los originales (ZIP)"}</button></div>{message&&<p className="design-download-message" role="status">{message}</p>}{files.length!==available.length&&<p className="inline-alert">Hay originales que ya no están disponibles. Puedes descargar los restantes uno a uno.</p>}
    <div className="order-design-grid">{views.map(view=><article key={view.id} className="order-design-view"><div className="order-design-title"><h3>{view.label}</h3>{view.area&&<small>{view.area.realWidthCm} × {view.area.realHeightCm} cm</small>}</div><SavedViewPreview view={view} product={previewProduct} variantColor={variantColor} filename={`${root}-${view.folder}-vista.jpg`}/><div className="design-view-files"><h4>Archivos originales del cliente</h4>{!view.files.length&&<p>Esta vista contiene solamente texto.</p>}{view.files.map(file=><div className="design-original" key={file.assetId}><div><strong>{file.asset?.originalName??"Archivo no disponible"}</strong>{file.asset&&<small>{file.asset.widthPx&&file.asset.heightPx?`${file.asset.widthPx} × ${file.asset.heightPx} px · `:""}{(file.asset.sizeBytes/1024/1024).toFixed(2)} MB</small>}</div>{file.asset&&<a className="button button-secondary" href={originalDownloadUrl(itemId,file.assetId)} download={file.filename}><Download size={16}/> Original</a>}</div>)}{view.elements.filter(e=>e.type==="TEXT").map(e=><div className="design-text" key={e.id}><span style={{background:e.fill}} className="variant-swatch"/><div><strong>{e.content}</strong><small>{e.fontFamily} · {e.fill}</small></div></div>)}{view.area&&view.files.every(file=>file.asset)&&<DesignPrintDownload orderNumber={`${orderNumber}-${itemId.slice(-8)}`} areas={[view.area]} elements={view.elements}/>}</div></article>)}</div>
  </>;
}
