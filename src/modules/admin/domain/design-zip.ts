/** A small ZIP writer (stored entries) for already compressed original images.
 * Runs only on demand in the browser; original bytes are never re-encoded.
 */
const crcTable = Uint32Array.from({length:256},(_,n)=>{
  let c=n;for(let bit=0;bit<8;bit++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0;
});
function crc32(bytes:Uint8Array) {
  let c=0xffffffff;for(const byte of bytes)c=(c>>>8)^crcTable[(c^byte)&255]!;return (c^0xffffffff)>>>0;
}
export const MAX_DESIGN_ZIP_BYTES = 120 * 1024 * 1024;
export function buildDesignZip(entries: {name:string; bytes:Uint8Array<ArrayBuffer>}[]) {
  if (!entries.length || entries.length>250 || entries.reduce((n,e)=>n+e.bytes.length,0)>MAX_DESIGN_ZIP_BYTES) throw new Error("El paquete supera el límite. Descarga las imágenes individualmente.");
  const parts: BlobPart[] = [], directory: BlobPart[] = [];
  let offset=0, directorySize=0;
  const used=new Set<string>();
  for(const entry of entries){
    if(!entry.name || entry.name.startsWith("/") || entry.name.includes("\\") || entry.name.split("/").some(part=>!part||part==="."||part==="..")||used.has(entry.name)) throw new Error("Nombre de archivo inválido o repetido.");
    used.add(entry.name);
    const name=new TextEncoder().encode(entry.name), crc=crc32(entry.bytes), size=entry.bytes.length;
    const local=new Uint8Array(30), l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,size,true);l.setUint32(22,size,true);l.setUint16(26,name.length,true);
    const central=new Uint8Array(46), c=new DataView(central.buffer);
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,size,true);c.setUint32(24,size,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
    parts.push(local,name,entry.bytes);directory.push(central,name);offset+=local.length+name.length+size;directorySize+=central.length+name.length;
  }
  const end=new Uint8Array(22), e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,directorySize,true);e.setUint32(16,offset,true);
  return new Blob([...parts,...directory,end],{type:"application/zip"});
}
