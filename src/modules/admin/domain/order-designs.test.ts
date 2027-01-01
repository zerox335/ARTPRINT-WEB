import { buildOrderDesignViews, originalFilename, orderAssetReference, isProductionRole } from "./order-designs";
import { buildDesignZip } from "./design-zip";
import type { CustomizationSpec } from "@/src/modules/customization/domain/customization";
import type { PrintAreaView } from "@/src/modules/catalog/domain/catalog";

const area=(id:string,view:PrintAreaView["view"]):PrintAreaView=>({id,key:id,name:id,view,x:20,y:20,width:60,height:60,realWidthCm:20,realHeightCm:25,mockupWidthPx:500,mockupHeightPx:500,mockupImageUrl:"/products/plantillas/camiseta-base.webp"});
const element=(printAreaId:string,assetId:string,id=assetId):CustomizationSpec["elements"][number]=>({id,printAreaId,type:"IMAGE",assetId,originalStorageKey:"originals/"+assetId,x:100,y:90,width:200,height:300,scaleX:1,scaleY:1,rotation:0,layerIndex:0});
const spec:CustomizationSpec={version:1,productId:"shirt",activeView:"BACK",instructions:"Centrar el logo",preview:{width:500,height:500},elements:[element("back","back-photo"),element("front","front-photo"),element("left","front-photo","left-copy"),element("right","right-photo"),element("front","front-photo","front-copy")]};
const assets=["front-photo","back-photo","right-photo"].map(id=>({id,originalName:id+".png",mimeType:"image/png",sizeBytes:3,widthPx:1200,heightPx:1200}));
describe("customer design production",()=>{
  it("classifies every designed view and deduplicates originals within a view only",()=>{
    const views=buildOrderDesignViews({printLayoutVersion:1,printAreas:[area("back","BACK"),area("front","FRONT"),area("left","LEFT_SLEEVE"),area("right","RIGHT_SLEEVE")]},spec,assets);
    expect(views.map(v=>v.area?.view)).toEqual(["FRONT","BACK","LEFT_SLEEVE","RIGHT_SLEEVE"]);
    expect(views.map(v=>v.files.map(f=>f.assetId))).toEqual([["front-photo"],["back-photo"],["front-photo"],["right-photo"]]);
    expect(views[0]!.files[0]!.filename).toBe("01-front-photo.png");
    expect(views[0]!.elements).toHaveLength(2);
  });
  it("retains originals even without old print geometry and never invents a view",()=>{
    const views=buildOrderDesignViews({},spec,assets);
    expect(views).toHaveLength(4);
    expect(views.every(v=>!v.area&&v.label.includes("vista no registrada"))).toBe(true);
    expect(views.flatMap(v=>v.files).every(f=>f.asset)).toBe(true);
  });
  it("keeps missing files explicit and only allows production roles",()=>{
    const views=buildOrderDesignViews({},spec,[]);
    expect(views.flatMap(v=>v.files).every(f=>!f.asset)).toBe(true);
    expect(orderAssetReference(spec,"unrelated")).toBeUndefined();
    expect(orderAssetReference(spec,"front-photo")?.originalStorageKey).toBe("originals/front-photo");
    expect(isProductionRole("CUSTOMER")).toBe(false);expect(isProductionRole("CUSTOMER_SUPPORT")).toBe(false);
    expect(isProductionRole("ADMIN")).toBe(true);
    expect(originalFilename("../../Foto áé\r\n.png","image/jpeg")).toBe("Foto-ae.jpg");
  });
  it("writes a ZIP containing the exact original image bytes and folders",async()=>{
    const bytes=new Uint8Array([1,2,3,4,5]), zip=buildDesignZip([{name:"pedido/01-frente/foto.png",bytes},{name:"pedido/instrucciones.txt",bytes:new TextEncoder().encode("Texto")}]);
    const raw=new Uint8Array(await zip.arrayBuffer()), d=new DataView(raw.buffer);
    expect(d.getUint32(0,true)).toBe(0x04034b50);
    const nameLength=d.getUint16(26,true);
    expect(new TextDecoder().decode(raw.slice(30,30+nameLength))).toBe("pedido/01-frente/foto.png");
    expect(raw.slice(30+nameLength,30+nameLength+5)).toEqual(bytes);
    expect(d.getUint32(raw.length-22,true)).toBe(0x06054b50);
    expect(d.getUint16(raw.length-12,true)).toBe(2);
    expect(()=>buildDesignZip([{name:"../escape.png",bytes}])).toThrow();
  });
});
