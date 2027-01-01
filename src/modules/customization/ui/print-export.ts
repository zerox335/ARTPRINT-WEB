import { maskPath, scaleMask } from "@/src/modules/catalog/domain/print-mask";
import type { PrintAreaView } from "@/src/modules/catalog/domain/catalog";
import type { CustomizationSpec } from "@/src/modules/customization/domain/customization";
import { designCanvasSize, productionPixelSize } from "@/src/modules/customization/domain/print-layout";
import { pngWithDpi } from "@/src/modules/customization/domain/png-density";

async function loadImage(src:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{const img=new window.Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("Un archivo original no está disponible. No se generó un arte incompleto."));img.src=src;});
}

export async function exportPrintDraft(area:PrintAreaView,elements:CustomizationSpec["elements"],dpi:number,mirror:boolean){
  const size=productionPixelSize(area.realWidthCm,area.realHeightCm,dpi);
  const logical=designCanvasSize(area),outer=scaleMask(area,logical.width,logical.height);
  const canvas=document.createElement("canvas");canvas.width=size.width;canvas.height=size.height;
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Tu navegador no permite generar esta imagen.");
  // Export the physical print area, not the photo of the product. The mask always applies.
  if(mirror){ctx.translate(size.width,0);ctx.scale(-1,1);}
  ctx.scale(size.width/outer.width,size.height/outer.height);ctx.translate(-outer.x,-outer.y);
  ctx.clip(new Path2D(maskPath(outer)));
  const full=maskPath({x:0,y:0,width:logical.width,height:logical.height});
  for(const hole of area.exclusions??[])ctx.clip(new Path2D(full+" "+maskPath(scaleMask(hole,logical.width,logical.height))),"evenodd");
  for(const element of elements.filter(e=>e.printAreaId===area.id).sort((a,b)=>a.layerIndex-b.layerIndex)){
    ctx.save();ctx.translate(element.x,element.y);ctx.rotate(element.rotation*Math.PI/180);ctx.scale(element.scaleX,element.scaleY);
    if(element.type==="IMAGE"){
      const image=await loadImage(`/api/uploads/${encodeURIComponent(element.assetId)}`);
      ctx.drawImage(image,0,0,element.width,element.height);
    }else{
      // Konva uses wrapped, clipped text; use its own canvas renderer for parity.
      const {Text}=await import("konva/lib/shapes/Text");
      const text=new Text({text:element.content,width:element.width,height:element.height,fontSize:30,fontFamily:element.fontFamily,fontStyle:"bold",fill:element.fill,align:element.align,verticalAlign:"middle"});
      ctx.drawImage(text.toCanvas({pixelRatio:Math.min(12,Math.max(size.width/outer.width*element.scaleX,size.height/outer.height*element.scaleY),Math.sqrt(8_000_000/(element.width*element.height)),4096/element.width,4096/element.height)}),0,0,element.width,element.height);
      text.destroy();
    }
    ctx.restore();
  }
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("No se pudo crear el PNG.")),"image/png"));
  const bytes=pngWithDpi(new Uint8Array(await blob.arrayBuffer()),dpi);
  return new Blob([bytes],{type:"image/png"});
}
