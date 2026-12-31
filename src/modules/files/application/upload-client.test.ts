import {uploadImageFile} from "./upload-client";
import {PART_BYTES} from "../domain/upload-parts";
describe("large file transfer",()=>{
  afterEach(()=>vi.unstubAllGlobals());
  it("uploads every byte in bounded chunks and returns the saved original",async()=>{
    const calls:{url:string;body:unknown;method?:string}[]=[];
    const asset={id:"stored",url:"/api/uploads/stored",mimeType:"image/png",width:100,height:100};
    vi.stubGlobal("fetch",vi.fn(async(url:string,options:RequestInit)=>{
      calls.push({url,body:options.body,method:options.method});
      if(options.method==="PUT")return Response.json({ok:true});
      const data=JSON.parse(String(options.body));
      return Response.json(data.action==="start"?{id:"test"}:{asset});
    }));
    const file=new File([new Uint8Array(PART_BYTES+123)],"original.png",{type:"image/png"});
    expect(await uploadImageFile(file)).toEqual(asset);
    const parts=calls.filter(c=>c.method==="PUT");
    expect(parts).toHaveLength(2);
    expect(parts.map(p=>(p.body as Blob).size)).toEqual([PART_BYTES,123]);
    expect(calls.at(-1)?.body).toContain("finish");
  });
  it("does not finalize after failed chunk",async()=>{
    const fetcher=vi.fn(async (_url:string,options:RequestInit)=>options.method==="PUT"?Response.json({message:"Carga interrumpida"},{status:503}):Response.json({id:"test"}));
    vi.stubGlobal("fetch",fetcher);
    await expect(uploadImageFile(new File([new Uint8Array(PART_BYTES+1)],"test.png"))).rejects.toThrow("Carga interrumpida");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
