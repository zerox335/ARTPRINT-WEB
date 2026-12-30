import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { defaultPolygon, maskGeometrySchema, maskPath, printMaskSvg, readMaskGeometry, scaleMask, validPolygon } from "./print-mask";

describe("universal print masks",()=>{
  it("keeps previous rectangular and rounded metadata readable",()=>{
    expect(readMaskGeometry("RECTANGLE")).toEqual({shape:"RECTANGLE"});
    expect(readMaskGeometry({radius:8})).toEqual({shape:"ROUNDED",radius:8});
    expect(readMaskGeometry("CIRCLE")).toEqual({shape:"ELLIPSE"});
  });
  it("rejects crossed polygons and oversized point collections",()=>{
    expect(validPolygon(defaultPolygon)).toBe(true);
    expect(maskGeometrySchema.safeParse({shape:"POLYGON",points:[{x:0,y:0},{x:100,y:100},{x:0,y:100},{x:100,y:0}]}).success).toBe(false);
    expect(maskGeometrySchema.safeParse({shape:"POLYGON",points:Array(65).fill({x:1,y:1})}).success).toBe(false);
  });
  it("uses equal pixel radii for circle, independent radii for oval",()=>{
    const rect={x:0,y:0,width:40,height:20};
    expect(maskPath({...rect,shape:"CIRCLE"})).toContain("A 10 10");
    expect(maskPath({...rect,shape:"ELLIPSE"})).toContain("A 20 10");
    expect(scaleMask({...rect,shape:"CIRCLE"},200,400)).toMatchObject({width:80,height:80,shape:"CIRCLE"});
  });
  it("preserves camera openings including overlapping exclusions and no-print border",async()=>{
    const area={x:10,y:10,width:80,height:80,shape:"ROUNDED" as const,radius:20};
    const holes=[{x:20,y:20,width:30,height:30,shape:"CIRCLE" as const},{x:35,y:20,width:30,height:30,shape:"CIRCLE" as const}];
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><defs>${printMaskSvg(area,holes,100,100)}</defs><rect width="100" height="100" fill="#ff0000" mask="url(#print-mask)"/></svg>`;
    const {data,info}=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const alpha=(x:number,y:number)=>data[(y*info.width+x)*4+3];
    expect(alpha(5,5)).toBe(0);
    expect(alpha(30,35)).toBe(0);
    expect(alpha(42,35)).toBe(0);
    expect(alpha(55,35)).toBe(0);
    expect(alpha(76,65)).toBe(255);
  });
});
