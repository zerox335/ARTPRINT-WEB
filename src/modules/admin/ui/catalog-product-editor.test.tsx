// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CatalogProductEditor, type AdminProductEditorData } from "./catalog-product-editor";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("./visual-area-calibrator", () => ({ VisualAreaCalibrator: () => null }));
afterEach(cleanup);
const initial:AdminProductEditorData = {
  id:"tee", name:"Camiseta", slug:"camiseta", categoryId:"textiles", productType:"TEXTILE", shortDescription:"Camiseta personalizable", description:"Camiseta blanca para personalizar", basePrice:25000, status:"DRAFT", featured:false, customizable:true, leadTime:"3 días", techniques:["DTF"], highlights:[],readyMade:false,designTags:[],
  gallery:[{key:"photo",url:"/products/plantillas/camiseta-foto.webp",name:"Foto",width:508,height:508}],
  variants:[{key:"v1",id:"v1",sku:"TEE-M",name:"Blanco / M",color:"Blanco",colorHex:"#ffffff",size:"M",priceModifier:0,active:true,trackInventory:true,quantity:10}],
  mockups:[{key:"front",id:"front",name:"Frente",view:"FRONT",imageUrl:"/products/plantillas/camiseta-base.webp",widthPx:508,heightPx:508,selectedAreaKey:"front-area",areas:[{key:"front-area",id:"front-area",name:"Área principal",x:20,y:20,width:60,height:60,realWidthCm:20,realHeightCm:25,allowOverflow:false,exclusions:[]}]}],
};
describe("existing textile product",()=>{
  it("can add back and sleeves without replacing the saved front",()=>{
    render(<CatalogProductEditor initial={initial} categories={[{id:"textiles",name:"Textiles"}]}/>);
    fireEvent.click(screen.getByRole("button",{name:"Agregar espalda"}));
    fireEvent.click(screen.getByRole("button",{name:"Agregar lateral izquierdo / manga"}));
    fireEvent.click(screen.getByRole("button",{name:"Agregar lateral derecho / manga"}));
    expect(screen.getAllByLabelText("Orientación").map(select=>(select as HTMLSelectElement).value)).toEqual(["FRONT","BACK","LEFT_SLEEVE","RIGHT_SLEEVE"]);
    expect(screen.getByText("Reemplazar imagen base")).toBeTruthy();
    expect(screen.getAllByText("Cargar imagen base")).toHaveLength(3);
  });
  it("adds a distinct color variant without inventing available stock",()=>{
    render(<CatalogProductEditor initial={initial} categories={[{id:"textiles",name:"Textiles"}]}/>);
    fireEvent.click(screen.getByRole("button",{name:"Agregar color / talla"}));
    const colors=screen.getAllByLabelText("Color",{exact:true});
    fireEvent.change(colors[1]!,{target:{value:"Azul"}});
    expect((screen.getAllByLabelText("Nombre de variante")[1] as HTMLInputElement).value).toBe("Azul / M");
    expect((screen.getAllByLabelText("Disponible")[1] as HTMLInputElement).checked).toBe(false);
    expect((screen.getAllByLabelText("SKU")[0] as HTMLInputElement).value).not.toBe((screen.getAllByLabelText("SKU")[1] as HTMLInputElement).value);
  });
});

it("fills three missing views without altering the saved front",()=>{
  render(<CatalogProductEditor initial={initial} categories={[{id:"textiles",name:"Textiles"}]}/>);
  fireEvent.click(screen.getByRole("button",{name:"Completar con vistas de camiseta base"}));
  expect(screen.getAllByText("Reemplazar imagen base")).toHaveLength(4);
  expect(screen.getAllByLabelText("Orientación").map(el=>(el as HTMLSelectElement).value)).toEqual(["FRONT","BACK","LEFT_SLEEVE","RIGHT_SLEEVE"]);
  expect(screen.getAllByLabelText(/Ancho real/)[0]).toBeTruthy();
});

it("prepares the full 120-combination shirt matrix in a single operation",()=>{
  render(<CatalogProductEditor initial={initial} categories={[{id:"textiles",name:"Textiles"}]}/>);
  fireEvent.click(screen.getByRole("button",{name:"Preparar 120 combinaciones"}));
  expect(screen.getByText("121 de 121 variantes")).toBeTruthy();
  expect(screen.getAllByLabelText("SKU")).toHaveLength(24);
  fireEvent.change(screen.getByLabelText("Filtrar por talla"),{target:{value:"XXL"}});
  for (const [fabric,price] of [["Algodón 100%",40000],["Algodón 200 g",60000],["Algodón 250 g (Peruana)",75000]] as const) {
    fireEvent.change(screen.getByLabelText("Filtrar por tela"),{target:{value:fabric}});
    expect(screen.getByText("8 de 121 variantes")).toBeTruthy();
    expect(screen.getAllByLabelText("Precio final (COP)").map(el=>Number((el as HTMLInputElement).value))).toEqual(Array(8).fill(price));
  }
});

it("updates stock in bulk for active filtered variants only, including variants beyond the first page",()=>{
  const seed={...initial,variants:[{...initial.variants[0]!,material:"Algodón 100%",quantity:2},{...initial.variants[0]!,key:"hidden",id:"hidden",sku:"HIDDEN",name:"Oculta",material:"Algodón 100%",active:false,quantity:3}]};
  render(<CatalogProductEditor initial={seed} categories={[{id:"textiles",name:"Textiles"}]}/>);
  fireEvent.change(screen.getByLabelText("Unidades físicas por variante"),{target:{value:"10"}});
  fireEvent.click(screen.getByRole("button",{name:"Aplicar inventario a 1 variantes activas"}));
  const quantities=screen.getAllByLabelText(/^Unidades físicas0 reservadas/).map(input=>Number((input as HTMLInputElement).value));
  expect(quantities).toEqual([10,3]);
  expect(screen.getByText(/Inventario preparado: 10 unidades físicas/)).toBeTruthy();
});
it("does not reduce physical inventory below reserved units",()=>{
  render(<CatalogProductEditor initial={{...initial,variants:[{...initial.variants[0]!,quantity:20,reserved:12}]}} categories={[{id:"textiles",name:"Textiles"}]}/>);
  fireEvent.change(screen.getByLabelText("Unidades físicas por variante"),{target:{value:"10"}});
  fireEvent.click(screen.getByRole("button",{name:"Aplicar inventario a 1 variantes activas"}));
  expect(screen.getByText(/cantidad es inferior a las reservas/)).toBeTruthy();
  expect((screen.getByLabelText(/^Unidades físicas12 reservadas/) as HTMLInputElement).value).toBe("20");
});
