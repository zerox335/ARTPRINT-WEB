import {describe,expect,it} from "vitest";
import sharp from "sharp";
import {designCanvasSize,productionPixelSize} from "./print-layout";
import {pngWithDpi} from "./png-density";
describe("print output",()=>{
  it("matches physical dimensions and caps excessive browser allocations",()=>{
    expect(designCanvasSize({mockupWidthPx:800,mockupHeightPx:1600})).toEqual({width:600,height:1200});
    expect(productionPixelSize(7.2,15.2,300)).toEqual({width:850,height:1795});
    expect(()=>productionPixelSize(300,300,300)).toThrow();
  });
  it("embeds physical resolution without altering transparency",async()=>{
    const input=await sharp({create:{width:2,height:2,channels:4,background:{r:20,g:30,b:40,alpha:0}}}).png().toBuffer();
    const output=Buffer.from(pngWithDpi(input,300));
    const info=await sharp(output).metadata();
    expect(info.density).toBe(300);
    expect(info.hasAlpha).toBe(true);
    expect(await sharp(output).raw().toBuffer()).toEqual(await sharp(input).raw().toBuffer());
  });
});
