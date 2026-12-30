import { validPolygon, type MaskPoint, type PrintMask } from "@/src/modules/catalog/domain/print-mask";

type AlphaMaskResult = { area: PrintMask; exclusions: PrintMask[] };

/** Extract a single opaque silhouette and its transparent holes from a small alpha bitmap.
 * Deliberately refuse ambiguous/disconnected contours rather than guessing printable areas.
 */
export function detectAlphaMask(width: number, height: number, alpha: ArrayLike<number>): AlphaMaskResult | null {
  if (!Number.isInteger(width)||!Number.isInteger(height)||width<3||height<3||width>320||height>320||alpha.length!==width*height) return null;
  let opaque=0;
  const solid=(x:number,y:number)=>x>=0&&x<width&&y>=0&&y<height&&alpha[y*width+x]!>=128;
  const stride=width+1, edges=new Map<number,number>();
  let ambiguous=false;
  const edge=(x:number,y:number,nx:number,ny:number)=>{const a=y*stride+x,b=ny*stride+nx;if(edges.has(a))ambiguous=true;edges.set(a,b);};
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(!solid(x,y))continue;opaque++;
    if(!solid(x,y-1))edge(x,y,x+1,y);
    if(!solid(x+1,y))edge(x+1,y,x+1,y+1);
    if(!solid(x,y+1))edge(x+1,y+1,x,y+1);
    if(!solid(x-1,y))edge(x,y+1,x,y);
  }
  if(ambiguous||opaque<12||opaque===width*height)return null;
  const contours: {points:MaskPoint[]; signedArea:number}[]=[];
  while(edges.size){
    const start=edges.keys().next().value!;
    let cursor=start;const points:MaskPoint[]=[];
    do {
      points.push({x:cursor%stride,y:Math.floor(cursor/stride)});
      const next=edges.get(cursor);if(next===undefined)return null;
      edges.delete(cursor);cursor=next;
    } while(cursor!==start);
    const signedArea=points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length]!;return sum+p.x*q.y-p.y*q.x;},0)/2;
    if(Math.abs(signedArea)>=4)contours.push({points,signedArea});
    if(contours.length>64)return null;
  }
  const outer=contours.filter(c=>c.signedArea>0);
  const holes=contours.filter(c=>c.signedArea<0);
  if(outer.length!==1||holes.length>12)return null;
  function vectorize(raw:MaskPoint[]):PrintMask|null{
    const minX=Math.min(...raw.map(p=>p.x)),maxX=Math.max(...raw.map(p=>p.x)),minY=Math.min(...raw.map(p=>p.y)),maxY=Math.max(...raw.map(p=>p.y));
    if(maxX-minX<1||maxY-minY<1)return null;
    // Remove collinear points first, then approximate only lightly to keep <=64 vertices.
    const points=raw.filter((p,i)=>{const a=raw[(i+raw.length-1)%raw.length]!,b=raw[(i+1)%raw.length]!;return (p.x-a.x)*(b.y-p.y)!==(p.y-a.y)*(b.x-p.x);});
    if(points.length>2048)return null;
    while(points.length>64){
      let best=-1,min=Infinity;
      for(let i=0;i<points.length;i++){
        const a=points[(i+points.length-1)%points.length]!,p=points[i]!,b=points[(i+1)%points.length]!;
        const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
        const distance=Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
        if(distance<min){min=distance;best=i;}
      }
      if(best<0||min>2)return null;
      points.splice(best,1);
    }
    const normalized=points.map(p=>({x:(p.x-minX)/(maxX-minX)*100,y:(p.y-minY)/(maxY-minY)*100}));
    if(!validPolygon(normalized))return null;
    return {shape:"POLYGON",x:minX/width*100,y:minY/height*100,width:(maxX-minX)/width*100,height:(maxY-minY)/height*100,points:normalized};
  }
  const area=vectorize(outer[0]!.points), exclusions=holes.map(c=>vectorize(c.points));
  if(!area||exclusions.some(e=>!e))return null;
  return {area,exclusions:exclusions as PrintMask[]};
}
