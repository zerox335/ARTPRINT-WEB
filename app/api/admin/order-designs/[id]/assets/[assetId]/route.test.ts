const mocks=vi.hoisted(()=>({user:vi.fn(),item:vi.fn(),asset:vi.fn(),read:vi.fn()}));
vi.mock("@/src/modules/identity/infrastructure/session",()=>({currentUser:mocks.user}));
vi.mock("@/src/infrastructure/database/prisma",()=>({prisma:{orderItem:{findUnique:mocks.item},uploadedAsset:{findFirst:mocks.asset}}}));
vi.mock("@/src/modules/files/infrastructure/image-reserve",()=>({readUpload:mocks.read}));
import { GET } from "./route";
const request=new Request("https://example.com/api/admin/order-designs/item/assets/photo");
const params={params:Promise.resolve({id:"item",assetId:"photo"})};
describe("original order image downloads",()=>{
  beforeEach(()=>{
    vi.resetAllMocks();
    mocks.user.mockResolvedValue({id:"admin",role:"ADMIN"});
    mocks.item.mockResolvedValue({customizationSnapshot:{version:1,productId:"shirt",activeView:"FRONT",preview:{width:100,height:100},elements:[{id:"e",type:"IMAGE",printAreaId:"front",x:1,y:1,width:20,height:20,scaleX:1,scaleY:1,rotation:0,layerIndex:0,assetId:"photo",originalStorageKey:"originals/photo"}]}});
    mocks.asset.mockResolvedValue({id:"photo",storageKey:"originals/photo",mimeType:"image/png",originalName:"Foto bonita.png"});
    mocks.read.mockResolvedValue({bytes:new Uint8Array([127,1,2]),contentType:"image/png"});
  });
  it("denies users that are not production staff before reading any order",async()=>{
    mocks.user.mockResolvedValue({role:"CUSTOMER"});
    expect((await GET(request,params)).status).toBe(403);
    expect(mocks.item).not.toHaveBeenCalled();
  });
  it("rejects an unrelated asset and refuses a changed storage key",async()=>{
    expect((await GET(request,{params:Promise.resolve({id:"item",assetId:"unrelated"})})).status).toBe(404);
    expect(mocks.read).not.toHaveBeenCalled();
    mocks.asset.mockResolvedValue({storageKey:"wrong"});
    expect((await GET(request,params)).status).toBe(404);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("streams the unchanged original as a private attachment",async()=>{
    const response=await GET(request,params);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="Foto-bonita.png"');
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([127,1,2]));
  });
});
