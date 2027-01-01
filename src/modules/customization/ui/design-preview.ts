import { Text } from "konva/lib/shapes/Text";
import type { PrintAreaView, ProductView } from "@/src/modules/catalog/domain/catalog";
import type { CustomizationSpec } from "@/src/modules/customization/domain/customization";
import { renderTextileBase, renderTextileShading } from "@/src/modules/customization/domain/textile-color";
import { designCanvasSize } from "@/src/modules/customization/domain/print-layout";
import { maskPath, scaleMask } from "@/src/modules/catalog/domain/print-mask";
type Element = CustomizationSpec["elements"][number];
type PreviewElement = Exclude<Element,{type:"IMAGE"}> | (Extract<Element,{type:"IMAGE"}> & {sourceUrl:string});
export async function renderPreview({elements,area,product,variantColor,width,height,maskClips,getImage,strict=false}:{elements:PreviewElement[];area:PrintAreaView;product:Pick<ProductView,"categorySlug"|"imageUrl">;variantColor?:string;width:number;height:number;maskClips:Path2D[];getImage:(src:string)=>Promise<HTMLImageElement>;strict?:boolean}){
  const canvas=document.createElement("canvas"); const factor=Math.min(1,480/Math.max(width,height)); canvas.width=Math.max(1,Math.round(width*factor));canvas.height=Math.max(1,Math.round(height*factor));
  const ctx=canvas.getContext("2d");if(!ctx)return "";
  ctx.scale(factor,factor);ctx.fillStyle="#f5f3f7";ctx.fillRect(0,0,width,height);
  const base=await getImage(area.mockupImageUrl??product.imageUrl);
  const tint = product.categorySlug === "textiles" && variantColor
    ? renderTextileBase(base, canvas.width, canvas.height, variantColor, area.colorMask)
    : undefined;
  ctx.save();if(area.mirrorMockup){ctx.translate(width,0);ctx.scale(-1,1);}
  ctx.drawImage(tint?.applied ? tint.canvas : base,0,0,width,height);ctx.restore();
  const artwork=document.createElement("canvas");artwork.width=canvas.width;artwork.height=canvas.height;
  const art=artwork.getContext("2d");if(!art)return "";
  art.scale(factor,factor);
  art.save();
  for (const [index,path] of maskClips.entries()) art.clip(path,index===0?"nonzero":"evenodd");
  for(const element of elements.filter(e=>e.printAreaId===area.id).sort((a,b)=>a.layerIndex-b.layerIndex)){
    art.save();art.translate(element.x,element.y);art.rotate(element.rotation*Math.PI/180);art.scale(element.scaleX,element.scaleY);
    if(element.type==="IMAGE"){try{art.drawImage(await getImage(element.sourceUrl),0,0,element.width,element.height);}catch{if(strict)throw new Error("No se pudo reconstruir esta vista: falta una imagen original.");}}
    else {const text=new Text({text:element.content,width:element.width,height:element.height,fontSize:30,fontFamily:element.fontFamily,fontStyle:"bold",fill:element.fill,align:element.align,verticalAlign:"middle"});art.drawImage(text.toCanvas({pixelRatio:Math.min(1,Math.sqrt(1_000_000/(element.width*element.height)))}),0,0,element.width,element.height);text.destroy();}
    art.restore();
  }
  art.restore();
  if(product.categorySlug==="textiles"){
    const shade=renderTextileShading(base,artwork.width,artwork.height);
    if(shade){art.save();art.globalCompositeOperation="source-atop";if(area.mirrorMockup){art.translate(width,0);art.scale(-1,1);}art.drawImage(shade,0,0,width,height);art.restore();}
  }
  ctx.drawImage(artwork,0,0,width,height);
  return canvas.toDataURL("image/jpeg",.8);
}

export function renderSavedDesignPreview(area:PrintAreaView,elements:CustomizationSpec["elements"],product:Pick<ProductView,"categorySlug"|"imageUrl">,variantColor?:string) {
  const {width,height}=designCanvasSize(area);
  const whole=maskPath({x:0,y:0,width,height});
  const clips=[new Path2D(maskPath(scaleMask(area,width,height))),...(area.exclusions??[]).map(ex=>new Path2D(whole+" "+maskPath(scaleMask(ex,width,height))))];
  return renderPreview({area,elements:elements.map(e=>e.type==="IMAGE"?{...e,sourceUrl:`/api/uploads/${encodeURIComponent(e.assetId)}`}:e),product,variantColor,width,height,maskClips:clips,strict:true,getImage:src=>new Promise((resolve,reject)=>{const image=new window.Image();image.crossOrigin="anonymous";image.onload=()=>resolve(image);image.onerror=()=>reject(new Error("No está disponible la imagen de referencia o uno de los originales."));image.src=src;})});
}
