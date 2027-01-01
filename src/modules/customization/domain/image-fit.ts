import type { MaskRect } from "@/src/modules/catalog/domain/print-mask";

/** Cover the entire editable surface without stretching the source photo. */
export function coverImage(rect: MaskRect, sourceWidth: number, sourceHeight: number) {
  if(!Number.isFinite(sourceWidth)||!Number.isFinite(sourceHeight)||sourceWidth<=0||sourceHeight<=0||rect.width<=0||rect.height<=0)throw new Error("No se pudieron leer las medidas de la imagen.");
  const scale=Math.max(rect.width/sourceWidth,rect.height/sourceHeight);
  const w=sourceWidth*scale,h=sourceHeight*scale;
  const baseScale=Math.max(1,w/5000,h/5000);
  if(baseScale>20)throw new Error("La imagen es demasiado alargada. Recórtala un poco antes de subirla.");
  return {x:rect.x+(rect.width-w)/2,y:rect.y+(rect.height-h)/2,width:w/baseScale,height:h/baseScale,scaleX:baseScale,scaleY:baseScale,rotation:0};
}

export function centerImage(rect:MaskRect,image:{width:number;height:number;scaleX:number;scaleY:number;rotation:number}){
  const angle=image.rotation*Math.PI/180,halfW=image.width*image.scaleX/2,halfH=image.height*image.scaleY/2;
  return {x:rect.x+rect.width/2-halfW*Math.cos(angle)+halfH*Math.sin(angle),y:rect.y+rect.height/2-halfW*Math.sin(angle)-halfH*Math.cos(angle)};
}


/** One editable area for each physical product view. Legacy saved cart areas remain editable. */
export function primaryPrintAreas<T extends {id:string;mockupId?:string;view:string;width:number;height:number}>(areas:readonly T[],legacyIds:readonly string[]=[]):T[]{
  const groups=new Map<string,T[]>();
  for(const area of areas){const key=area.mockupId??area.view;const list=groups.get(key)??[];list.push(area);groups.set(key,list);}
  return [...groups.values()].flatMap(group=>{
    const legacy=group.filter(a=>legacyIds.includes(a.id));
    return legacy.length?legacy:[group.reduce((best,a)=>a.width*a.height>best.width*best.height||(a.width*a.height===best.width*best.height&&a.id<best.id)?a:best)];
  });
}
