import { maskPath, scaleMask, type PrintMask } from "@/src/modules/catalog/domain/print-mask";

/** Recolor a white/neutral garment without changing its transparency or the surrounding background.
 * For opaque photos, an explicit garment contour is required; do not tint the entire rectangle.
 */
export function tintTextilePixels(pixels: Uint8ClampedArray, hex: string, mask?: Uint8ClampedArray): boolean {
  if (!/^#[\da-f]{6}$/i.test(hex)) return false;
  if (!mask && !pixels.some((value, index) => index % 4 === 3 && value < 128)) return false;
  const color = [1,3,5].map(index=>parseInt(hex.slice(index,index+2),16));
  for (let i=0;i<pixels.length;i+=4) {
    const coverage = mask ? mask[i+3]! / 255 : 1;
    if (!coverage || !pixels[i+3]) continue;
    const light = (pixels[i]! * .2126 + pixels[i+1]! * .7152 + pixels[i+2]! * .0722) / 255;
    for (let channel=0; channel<3; channel++) {
      // Preserve the existing folds and shadows; pure black keeps a little tonal detail.
      const tinted = (color[channel]! + Math.max(0, 15 - color[channel]!)*.7) * light;
      pixels[i+channel] = pixels[i+channel]! * (1-coverage) + tinted * coverage;
    }
  }
  return true;
}

export function renderTextileBase(image: HTMLImageElement, width: number, height: number, color: string, mask?: PrintMask) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return {canvas, applied:false};
  context.drawImage(image,0,0,width,height);
  try {
    const pixels = context.getImageData(0,0,width,height);
    let maskPixels: Uint8ClampedArray | undefined;
    if (mask) {
      const stencil = document.createElement("canvas");
      stencil.width = width; stencil.height = height;
      const stencilContext = stencil.getContext("2d");
      if (!stencilContext) return {canvas, applied:false};
      stencilContext.fill(new Path2D(maskPath(scaleMask(mask,width,height))));
      maskPixels = stencilContext.getImageData(0,0,width,height).data;
    }
    const applied = tintTextilePixels(pixels.data,color,maskPixels);
    if (applied) context.putImageData(pixels,0,0);
    return {canvas,applied};
  } catch { return {canvas,applied:false}; }
}

/** Preview-only neutral fabric shading. Alpha of the art is preserved by source-atop.
 * Never tint original artwork, never use the selected shirt color as a multiply filter,
 * and never apply this effect to the print-ready PNG.
 */
export function textileShadingPixels(pixels: Uint8ClampedArray) {
  for (let i=0;i<pixels.length;i+=4) {
    const light=(pixels[i]!*.2126+pixels[i+1]!*.7152+pixels[i+2]!*.0722)/255;
    const shadow=Math.max(0,Math.min(.25,(.98-light)*.75));
    pixels[i+3]=Math.round(pixels[i+3]!*shadow);
    pixels[i]=pixels[i+1]=pixels[i+2]=0;
  }
  return pixels;
}

export function renderTextileShading(image:HTMLImageElement,width:number,height:number) {
  const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
  const context=canvas.getContext("2d");if(!context)return undefined;
  try {
    context.drawImage(image,0,0,width,height);
    const pixels=context.getImageData(0,0,width,height);
    textileShadingPixels(pixels.data);context.putImageData(pixels,0,0);
    return canvas;
  }catch{return undefined;}
}
