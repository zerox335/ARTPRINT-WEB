// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { OrderResult } from "./order-result";
vi.mock("next/navigation",()=>({useSearchParams:()=>new URLSearchParams("order=AP-PRUEBA")}));
vi.mock("@/src/modules/cart/ui/cart-provider",()=>({useCart:()=>({ready:true,removePurchasedLines:vi.fn()})}));
vi.mock("next/image",()=>({default:({src,alt}:{src:string;alt:string})=>React.createElement("img",{src,alt})}));
afterEach(()=>{cleanup();vi.unstubAllGlobals()});
it.each(["3105880340","3000000000"])("checks the pending order instructions, QR and receipt destination for %s",async recipient=>{
const order={number:"AP-PRUEBA",status:"PENDING_PAYMENT",paymentStatus:"PENDING",paymentProvider:"nequi",paymentInstructions:{recipient,whatsappNumber:"573026017386",email:""},total:25000,items:[],history:[]};
vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>({order})}));
render(<OrderResult/>);
const link=await screen.findByRole("link",{name:/Enviar comprobante por WhatsApp/});
const url=new URL(link.getAttribute("href")!);
expect(url.hostname).toBe("wa.me");expect(url.pathname).toBe("/573026017386");
expect(url.searchParams.get("text")).toContain("AP-PRUEBA");
expect(url.searchParams.get("text")).toContain("25.000");
expect(screen.queryByRole("img",{name:/QR Bre-B/})?.getAttribute("src")).toBe(recipient==="3105880340"?"/artprint-breb.webp":undefined);
expect(screen.getByText(/Pendiente de pago por Nequi/)).toBeTruthy();
});
