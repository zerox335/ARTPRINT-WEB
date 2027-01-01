import { describe, expect, it } from "vitest";
import { maskFromDrawing, resizeVisualRect } from "@/src/modules/admin/domain/visual-calibration";

describe("visual mockup calibration", () => {
  it("moves a rectangle without letting it leave the mockup", () => {
    expect(resizeVisualRect({ x: 18, y: 7, width: 64, height: 86 }, "move", 50, 50)).toEqual({ x: 36, y: 14, width: 64, height: 86 });
  });

  it("resizes from any corner and keeps a minimum visible rectangle", () => {
    expect(resizeVisualRect({ x: 20, y: 10, width: 25, height: 22 }, "nw", -5, -4)).toEqual({ x: 15, y: 6, width: 30, height: 26 });
    expect(resizeVisualRect({ x: 20, y: 10, width: 25, height: 22 }, "se", -100, -100)).toEqual({ x: 20, y: 10, width: 2, height: 2 });
  });
});

describe("draw a single protected shape",()=>{
  it("converts free points to a normalized concave mask",()=>{
    const points=[{x:20,y:10},{x:40,y:10},{x:40,y:20},{x:30,y:20},{x:30,y:35},{x:20,y:35}];
    expect(maskFromDrawing(points)).toEqual({x:20,y:10,width:20,height:25,shape:"POLYGON",points:[{x:0,y:0},{x:100,y:0},{x:100,y:40},{x:50,y:40},{x:50,y:100},{x:0,y:100}]});
  });
  it("rejects crossed contours and unfinished drawings",()=>{
    expect(maskFromDrawing([{x:20,y:10},{x:40,y:40},{x:20,y:40},{x:40,y:10}])).toBeNull();
    expect(maskFromDrawing([{x:20,y:10},{x:40,y:40}])).toBeNull();
  });
});
