/** Set PNG physical density in pixels per metre, preserving all image pixels. */
export function pngWithDpi(png: Uint8Array,dpi:number): Uint8Array<ArrayBuffer>{
  if(png.length<33||png[0]!==137||png[1]!==80||png[2]!==78||png[3]!==71)throw new Error("No se pudo generar el PNG.");
  const density=new Uint8Array(21),view=new DataView(density.buffer);
  view.setUint32(0,9);density.set([112,72,89,115],4);view.setUint32(8,Math.round(dpi/0.0254));view.setUint32(12,Math.round(dpi/0.0254));density[16]=1;
  let crc=0xffffffff;for(let i=4;i<17;i++){crc^=density[i]!;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  view.setUint32(17,(crc^0xffffffff)>>>0);
  const chunks:Uint8Array[]=[png.subarray(0,8)];let i=8;const original=new DataView(png.buffer,png.byteOffset,png.byteLength);
  while(i+12<=png.length){const len=original.getUint32(i),end=i+len+12;if(end>png.length)throw new Error("PNG incompleto.");const type=String.fromCharCode(...png.subarray(i+4,i+8));if(type!=="pHYs")chunks.push(png.subarray(i,end));if(type==="IHDR")chunks.push(density);i=end;}
  const result=new Uint8Array(chunks.reduce((sum,c)=>sum+c.length,0));let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.length;}return result;
}
