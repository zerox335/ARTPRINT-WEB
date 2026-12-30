import {describe,expect,it} from "vitest";
import {coverImage,centerImage,primaryPrintAreas} from "./image-fit";

describe("simple image personalizer",()=>{
  const area={x:100,y:40,width:200,height:400};
  it("centres a wide photo and fills the entire editable rectangle without stretching",()=>{
    const image=coverImage(area,800,400);
    expect(image).toEqual({x:-200,y:40,width:800,height:400,scaleX:1,scaleY:1,rotation:0});
    expect(image.width/image.height).toBe(2);
  });
  it("centres a tall photo and fills the entire editable rectangle",()=>{
    expect(coverImage(area,100,1000)).toMatchObject({x:100,y:-760,width:200,height:2000});
  });
  it("centres a rotated image around its actual centre",()=>{
    expect(centerImage(area,{width:200,height:400,scaleX:1,scaleY:1,rotation:90})).toMatchObject({x:400,y:140});
  });
  it("selects the largest complete area per view, not several camera areas",()=>{
    const list=[{id:"a",mockupId:"back",view:"BACK",width:10,height:10},{id:"b",mockupId:"back",view:"BACK",width:55,height:80},{id:"c",mockupId:"front",view:"FRONT",width:50,height:80}];
    expect(primaryPrintAreas(list).map(a=>a.id)).toEqual(["b","c"]);
    expect(primaryPrintAreas(list,["a"]).map(a=>a.id)).toEqual(["a","c"]);
  });
});
