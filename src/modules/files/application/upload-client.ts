import { PART_BYTES, UPLOAD_LIMIT, partCount } from "../domain/upload-parts";
type UploadedAsset = { id: string; url: string; mimeType: string; width?: number; height?: number };
async function parse(response: Response) {
  const body = await response.json().catch(()=>({})) as { asset?: UploadedAsset; id?: string; message?: string };
  if (!response.ok) throw new Error(body.message ?? (response.status===413 ? "La imagen supera el límite de carga." : "No pudimos completar la carga. Intenta nuevamente."));
  return body;
}
export async function uploadImageFile(file: File, purpose: "catalog"|"design" = "design", progress?: (value:number)=>void): Promise<UploadedAsset> {
  if(!file.size || file.size>UPLOAD_LIMIT) throw new Error("Selecciona una imagen de hasta 12 MB.");
  if(file.size<=PART_BYTES) {
    const form = new FormData(); form.set("file",file); form.set("purpose",purpose);
    const {asset} = await parse(await fetch("/api/uploads",{method:"POST",body:form}));
    if(!asset) throw new Error("No recibimos el archivo.");
    progress?.(100); return asset;
  }
  const send = (data:object) => fetch("/api/uploads/parts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  const {id} = await parse(await send({action:"start",name:file.name.slice(0,255),type:file.type,size:file.size,purpose}));
  if(!id) throw new Error("No se pudo preparar la carga.");
  for(let part=0;part<partCount(file.size);part++){
    const body = file.slice(part*PART_BYTES,(part+1)*PART_BYTES);
    await parse(await fetch(`/api/uploads/parts?id=${encodeURIComponent(id)}&part=${part}`,{method:"PUT",body}));
    progress?.(Math.min(95,Math.round((part+1)/partCount(file.size)*95)));
  }
  const {asset} = await parse(await send({action:"finish",id}));
  if(!asset) throw new Error("No se pudo guardar la imagen.");
  progress?.(100);return asset;
}
