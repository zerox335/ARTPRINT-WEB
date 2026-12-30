import type { PrintAreaView } from "@/src/modules/catalog/domain/catalog";

/** Stable design coordinates, independent of the customer's display size. */
export function designCanvasSize(area: Pick<PrintAreaView,"mockupWidthPx"|"mockupHeightPx">) {
  const ratio=area.mockupWidthPx&&area.mockupHeightPx?area.mockupHeightPx/area.mockupWidthPx:1.125;
  const width=Math.max(1,Math.min(600,Math.floor(1800/ratio)));
  return {width,height:Math.max(1,Math.round(width*ratio))};
}
export function productionPixelSize(cmWidth:number,cmHeight:number,dpi:number) {
  if(!Number.isFinite(cmWidth)||!Number.isFinite(cmHeight)||cmWidth<=0||cmHeight<=0||![150,300].includes(dpi))throw new Error("Medidas o resolución no válidas.");
  const width=Math.round(cmWidth/2.54*dpi),height=Math.round(cmHeight/2.54*dpi);
  if(width<1||height<1||width*height>24_000_000||width>12000||height>12000)throw new Error("Este tamaño supera el límite de exportación del navegador. Prueba 150 ppp o prepara el archivo en tu programa de diseño.");
  return {width,height};
}
