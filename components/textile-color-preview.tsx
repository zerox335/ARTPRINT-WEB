"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import type { PrintAreaView } from "@/src/modules/catalog/domain/catalog";
import { renderTextileBase } from "@/src/modules/customization/domain/textile-color";

/** The catalog reference remains separate; only the editable garment preview is recolored. */
export function TextileColorPreview({area,color,productName,large=false}:{area:PrintAreaView;color?:string;productName:string;large?:boolean}) {
  const [result,setResult]=useState<{key:string;url?:string}>();
  const src=area.mockupImageUrl;
  const key=src&&color?src+":"+color:"";
  useEffect(()=>{
    if(!key||!src||!color)return;
    let cancelled=false;const image=new window.Image();
    image.onload=()=>{
      if(cancelled)return;
      const scale=Math.min(1,(large?800:260)/Math.max(image.naturalWidth,image.naturalHeight));
      const preview=renderTextileBase(image,Math.max(1,Math.round(image.naturalWidth*scale)),Math.max(1,Math.round(image.naturalHeight*scale)),color,area.colorMask);
      setResult({key,url:preview.applied?preview.canvas.toDataURL("image/png"):undefined});
    };
    image.onerror=()=>{if(!cancelled)setResult({key});};
    image.src=src;
    return()=>{cancelled=true;image.onload=null;image.onerror=null;};
  },[src,color,key,area.colorMask,large]);
  if(!src||!color)return null;
  const preview=result?.key===key?result.url:undefined;
  return <div className={large?"textile-color-preview textile-color-large":"textile-color-preview"}><Image unoptimized src={preview??src} width={large?800:190} height={large?800:190} alt={`Vista previa de color: ${productName}`} style={{objectFit:"contain"}}/><small>{result?.key===key&&!preview?"Color visual pendiente de calibrar":"Simulación del color"}</small></div>;
}
