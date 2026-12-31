import type { PrintMask } from "./print-mask";
import type { MockupView } from "./mockup-views";

export const textileFabrics = ["Algodón 200 g/m²", "Algodón peruano 350 g/m²", "Poliéster", "Dry Fit", "Algodón / poliéster"] as const;
export const textileColors = [
  {name:"Blanco",hex:"#ffffff"}, {name:"Negro",hex:"#202020"}, {name:"Azul",hex:"#244d9a"}, {name:"Rojo",hex:"#cf2635"},
  {name:"Rosado",hex:"#e8a6bd"}, {name:"Verde",hex:"#337749"}, {name:"Beige",hex:"#e5dac5"}, {name:"Gris",hex:"#929292"},
] as const;

export function colorHexForName(name:string) {
  const normalized=name.trim().toLocaleLowerCase("es");
  return textileColors.find(color=>color.name.toLocaleLowerCase("es")===normalized)?.hex;
}
export type TextileTemplate = { view:MockupView; name:string; url:string; width:number; height:number; area:PrintMask & {realWidthCm:number;realHeightCm:number} };
export const textileTemplates: TextileTemplate[] = [
  {view:"FRONT",name:"Frente",url:"/products/plantillas/camiseta-base.webp",width:508,height:508,area:{x:27,y:25,width:46,height:56,realWidthCm:23,realHeightCm:28,shape:"RECTANGLE"}},
  {view:"BACK",name:"Espalda",url:"/products/plantillas/camiseta-plana-espalda.webp",width:640,height:640,area:{x:31,y:19,width:38,height:67,realWidthCm:23,realHeightCm:38,shape:"ROUNDED",radius:4}},
  {view:"LEFT_SLEEVE",name:"Lateral izquierdo / manga",url:"/products/plantillas/camiseta-plana-izquierda.webp",width:640,height:640,area:{x:47,y:20,width:13,height:19,realWidthCm:8,realHeightCm:11,shape:"ROUNDED",radius:8}},
  {view:"RIGHT_SLEEVE",name:"Lateral derecho / manga",url:"/products/plantillas/camiseta-plana-derecha.webp",width:640,height:640,area:{x:40,y:20,width:13,height:19,realWidthCm:8,realHeightCm:11,shape:"ROUNDED",radius:8}},
];

export function textileCombinationKey(variant:{material?:string|null;color?:string|null;size?:string|null}) {
  return [variant.material,variant.color,variant.size].map(v=>(v??"").trim().toLocaleLowerCase("es")).join("|");
}
