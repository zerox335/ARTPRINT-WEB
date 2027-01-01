// @vitest-environment jsdom
import {afterEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen} from "@testing-library/react";
import {useState} from "react";
import React from "react";
import type {PrintMask} from "@/src/modules/catalog/domain/print-mask";
import {VisualAreaCalibrator,type VisualExclusion} from "./visual-area-calibrator";

vi.mock("next/image",()=>({default:()=>null}));
afterEach(cleanup);
function Fixture(){
  const [area,setArea]=useState<PrintMask>({x:5,y:5,width:90,height:90,shape:"RECTANGLE"});
  const [holes,setHoles]=useState<VisualExclusion[]>([]);
  return <><VisualAreaCalibrator src="/products/test.png" alt="fixture" width={400} height={600} area={area} onAreaChange={setArea} exclusions={holes} onExclusionsChange={setHoles}/><output data-testid="saved-mask">{JSON.stringify(holes)}</output></>;
}
describe("two-zone admin editor",()=>{
  it("creates one protected zone, accepts a circle and replaces it with a hand-drawn irregular contour",()=>{
    const {container}=render(<Fixture/>);
    expect(screen.getByRole("button",{name:"Área editable"})).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"Proteger cámara"}));
    fireEvent.change(screen.getByRole("combobox",{name:"Forma"}),{target:{value:"CIRCLE"}});
    expect(JSON.parse(screen.getByTestId("saved-mask").textContent??"[]")).toMatchObject([{shape:"CIRCLE"}]);
    fireEvent.click(screen.getByRole("button",{name:"Dibujar contorno"}));
    const preview=container.querySelector(".visual-calibrator")!;
    vi.spyOn(preview,"getBoundingClientRect").mockReturnValue({x:0,y:0,left:0,top:0,right:400,bottom:600,width:400,height:600,toJSON:()=>({})});
    for(const [x,y] of [[80,60],[160,60],[160,120],[120,120],[120,210],[80,210]])fireEvent(preview,new MouseEvent("pointerdown",{bubbles:true,button:0,clientX:x,clientY:y}));
    fireEvent.click(screen.getByRole("button",{name:"Terminar"}));
    const holes=JSON.parse(screen.getByTestId("saved-mask").textContent??"[]");
    expect(holes).toHaveLength(1);
    expect(holes[0]).toMatchObject({shape:"POLYGON",x:20,y:10,width:20,height:25});
    fireEvent.click(screen.getByRole("button",{name:"Quitar protección"}));
    expect(screen.getByTestId("saved-mask").textContent).toBe("[]");
  });
});
