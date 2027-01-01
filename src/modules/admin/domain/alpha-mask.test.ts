import { describe, expect, it } from "vitest";
import { detectAlphaMask } from "./alpha-mask";
describe("local alpha template detection",()=>{
  it("detects an opaque silhouette and multiple camera holes",()=>{
    const w=50,h=80;const alpha=new Uint8Array(w*h);
    for(let y=5;y<75;y++)for(let x=5;x<45;x++)if(!((x>=10&&x<18&&y>=10&&y<18)||(x>=22&&x<30&&y>=10&&y<18)))alpha[y*w+x]=255;
    const result=detectAlphaMask(w,h,alpha);
    expect(result?.area).toMatchObject({shape:"POLYGON",x:10,y:6.25,width:80,height:87.5});
    expect(result?.exclusions).toHaveLength(2);
  });
  it("refuses opaque photos and detached opaque islands",()=>{
    const w=20,h=20;expect(detectAlphaMask(w,h,new Uint8Array(w*h).fill(255))).toBeNull();
    const alpha=new Uint8Array(w*h);for(let y=2;y<7;y++)for(let x=2;x<7;x++)alpha[y*w+x]=255;
    for(let y=12;y<17;y++)for(let x=12;x<17;x++)alpha[y*w+x]=255;
    expect(detectAlphaMask(w,h,alpha)).toBeNull();
  });
});
