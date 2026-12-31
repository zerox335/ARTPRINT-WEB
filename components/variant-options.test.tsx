// @vitest-environment jsdom
import React,{useState} from "react";
import {cleanup,fireEvent,render,screen} from "@testing-library/react";
import {afterEach,describe,expect,it} from "vitest";
import type {ProductVariantView} from "@/src/modules/catalog/domain/catalog";
import {VariantOptions} from "./variant-options";
afterEach(cleanup);
const variants:ProductVariantView[]=[
  {id:"a",sku:"A",name:"Blanco M",material:"Algodón 200 g/m²",color:"Blanco",colorHex:"#ffffff",size:"M",priceModifier:0,available:true},
  {id:"b",sku:"B",name:"Negro M",material:"Algodón 200 g/m²",color:"Negro",colorHex:"#202020",size:"M",priceModifier:0,available:false},
  {id:"c",sku:"C",name:"Negro L",material:"Algodón 200 g/m²",color:"Negro",colorHex:"#202020",size:"L",priceModifier:1000,available:true},
  {id:"d",sku:"D",name:"Negro M",material:"Algodón peruano 350 g/m²",color:"Negro",colorHex:"#202020",size:"M",priceModifier:4000,available:true},
];
function Harness(){const [selected,setSelected]=useState("a");return <><VariantOptions variants={variants} selected={selected} onSelect={setSelected} textile/><output>{selected}</output></>}
describe("textile options",()=>{
  it("changes fabric, color and size to real variants, and allows a sold-out preview without suggesting stock",()=>{
    render(<Harness/>);
    fireEvent.click(screen.getByRole("button",{name:"Negro"}));
    expect(screen.getByText("b",{selector:"output"})).toBeTruthy();
    expect(screen.getByText(/Solo vista previa/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"L"}));
    expect(screen.getByText("c",{selector:"output"})).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Tipo de tela / gramaje"),{target:{value:"Algodón peruano 350 g/m²"}});
    expect(screen.getByText("d",{selector:"output"})).toBeTruthy();
    expect(screen.queryByRole("button",{name:"Blanco"})).toBeNull();
  });
});
