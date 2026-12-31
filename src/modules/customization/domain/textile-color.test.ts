import { describe, expect, it } from "vitest";
import { tintTextilePixels } from "./textile-color";
import { defaultTextileColorMask, missingTextileViews, variantLabel } from "@/src/modules/catalog/domain/mockup-views";
import { textileColorMaskSchema } from "@/src/modules/catalog/domain/print-mask";

describe("textile mockup colors and views",()=>{
  it("preserves transparent edges and folds when coloring a photo without background",()=>{
    const pixels=new Uint8ClampedArray([255,255,255,255, 128,128,128,255, 0,0,0,0]);
    expect(tintTextilePixels(pixels,"#ff0000")).toBe(true);
    expect([...pixels.slice(0,4)]).toEqual([255,10,10,255]);
    expect(pixels[4]).toBeLessThan(pixels[0]!);
    expect([...pixels.slice(8)]).toEqual([0,0,0,0]);
  });
  it("does not tint an opaque background without a garment contour",()=>{
    const pixels=new Uint8ClampedArray([255,255,255,255, 200,200,200,255]);
    const original=[...pixels];
    expect(tintTextilePixels(pixels,"#224488")).toBe(false);
    expect([...pixels]).toEqual(original);
  });
  it("only colors the garment when a contour was configured",()=>{
    const pixels=new Uint8ClampedArray([255,255,255,255, 200,200,200,255]);
    expect(tintTextilePixels(pixels,"#224488",new Uint8ClampedArray([0,0,0,255, 0,0,0,0]))).toBe(true);
    expect([...pixels.slice(0,4)]).toEqual([34,68,136,255]);
    expect([...pixels.slice(4)]).toEqual([200,200,200,255]);
  });
  it("keeps the known base template contour valid",()=>{
    expect(textileColorMaskSchema.safeParse(defaultTextileColorMask("/products/plantillas/camiseta-base.webp")).success).toBe(true);
    expect(defaultTextileColorMask("/api/uploads/other")).toBeUndefined();
  });
  it("offers the missing sides only and describes actual color and size",()=>{
    expect(missingTextileViews([{view:"FRONT"}])).toEqual(["BACK","LEFT_SLEEVE","RIGHT_SLEEVE"]);
    expect(missingTextileViews([{view:"FRONT"},{view:"BACK"},{view:"LEFT_SLEEVE"},{view:"RIGHT_SLEEVE"}])).toEqual([]);
    expect(variantLabel({name:"Estándar",color:"Rojo",size:"M"})).toContain("Rojo");
    expect(variantLabel({name:"Rojo / M",color:"Rojo",size:"M"})).toBe("Rojo / M");
  });
});
