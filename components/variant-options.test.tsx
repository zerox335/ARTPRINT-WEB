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

import { shirtFabrics, shirtSizes, textileColors } from "@/src/modules/catalog/domain/textile-presets";
import { formatMoney } from "@/src/shared/money";
const fullMatrix:ProductVariantView[] = shirtFabrics.flatMap(f => textileColors.flatMap(c => shirtSizes.map(size=>({
  id:[f.name,c.name,size].join("|"),sku:[f.name,c.name,size].join("|"),name:c.name+" / "+size,material:f.name,color:c.name,colorHex:c.hex,size,priceModifier:f.price-40000,available:false
}))));
function MatrixHarness() {
  const [selected,setSelected]=useState(fullMatrix[0]!.id);
  const current=fullMatrix.find(v=>v.id===selected)!;
  return <><VariantOptions variants={fullMatrix} selected={selected} onSelect={setSelected} textile/><output>{formatMoney(40000+current.priceModifier)}</output><output aria-label="color visual">{current.colorHex}</output></>;
}
it("shows every shirt size and keeps size and color as the fabric and COP price change",()=>{
  render(<MatrixHarness/>);
  for (const size of shirtSizes) expect(screen.getByRole("button",{name:size})).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"XXL"}));
  fireEvent.click(screen.getByRole("button",{name:"Rojo"}));
  expect(screen.getByLabelText("color visual").textContent).toBe("#cf2635");
  for (const f of shirtFabrics) {
    fireEvent.change(screen.getByLabelText("Tipo de tela / gramaje"),{target:{value:f.name}});
    expect(screen.getByRole("button",{name:"XXL"}).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button",{name:"Rojo"}).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(formatMoney(f.price).replace(/\s/g," ")).textContent).toBe(formatMoney(f.price));
  }
});
