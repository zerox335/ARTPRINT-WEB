import { z } from "zod";

export const maskShapes = ["RECTANGLE", "ROUNDED", "CIRCLE", "ELLIPSE", "POLYGON"] as const;
export type MaskShape = typeof maskShapes[number];
export type MaskPoint = { x: number; y: number };
export type MaskGeometry = { shape?: MaskShape; radius?: number; points?: MaskPoint[] };
export type MaskRect = { x: number; y: number; width: number; height: number };
export type PrintMask = MaskRect & MaskGeometry;
export const shapeLabels: Record<MaskShape, string> = { RECTANGLE: "Rectángulo", ROUNDED: "Esquinas redondeadas", CIRCLE: "Círculo", ELLIPSE: "Óvalo", POLYGON: "Contorno libre" };
export const defaultPolygon: MaskPoint[] = [{ x: 12, y: 0 }, { x: 88, y: 0 }, { x: 100, y: 12 }, { x: 100, y: 88 }, { x: 88, y: 100 }, { x: 12, y: 100 }, { x: 0, y: 88 }, { x: 0, y: 12 }];

export function validPolygon(points: MaskPoint[]): boolean {
  if (points.length < 3 || points.length > 64) return false;
  if (points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.x > 100 || p.y < 0 || p.y > 100)) return false;
  const cross = (a: MaskPoint, b: MaskPoint, c: MaskPoint) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const onSegment = (a: MaskPoint, b: MaskPoint, c: MaskPoint) => Math.abs(cross(a,b,c)) < 1e-8 && c.x >= Math.min(a.x,b.x) && c.x <= Math.max(a.x,b.x) && c.y >= Math.min(a.y,b.y) && c.y <= Math.max(a.y,b.y);
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!, b = points[(i+1)%points.length]!;
    if (Math.hypot(a.x-b.x,a.y-b.y) < .01) return false;
    area += a.x*b.y-a.y*b.x;
    for (let j = i+2; j < points.length; j++) {
      if (i === 0 && j === points.length-1) continue;
      const c = points[j]!, d = points[(j+1)%points.length]!;
      if ((cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0) || onSegment(a,b,c) || onSegment(a,b,d) || onSegment(c,d,a) || onSegment(c,d,b)) return false;
    }
  }
  return Math.abs(area) > 1;
}

export const maskGeometrySchema = z.object({
  shape: z.enum(maskShapes).optional(),
  radius: z.number().min(0).max(50).optional(),
  points: z.array(z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) })).min(3).max(64).optional(),
}).superRefine((value, ctx) => {
  if (value.shape === "POLYGON" && (!value.points || !validPolygon(value.points))) ctx.addIssue({ code: "custom", path: ["points"], message: "El contorno debe ser cerrado, sin cruces y con al menos tres puntos" });
});

/** A garment tint contour shares the same normalized, validated geometry as a print mask. */
export const textileColorMaskSchema = z.object({
  x: z.number().min(0).max(100), y: z.number().min(0).max(100),
  width: z.number().gt(0).max(100), height: z.number().gt(0).max(100),
}).and(maskGeometrySchema).superRefine((mask, ctx) => {
  if (mask.x + mask.width > 100 || mask.y + mask.height > 100) ctx.addIssue({code:"custom", message:"El contorno del tejido debe estar dentro del mockup"});
});
export function readTextileColorMask(value: unknown): PrintMask | undefined {
  const parsed = textileColorMaskSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function readMaskGeometry(value: unknown): MaskGeometry {
  const candidate = typeof value === "string" ? { shape: value === "CIRCLE" ? "ELLIPSE" : value } : value;
  const result = maskGeometrySchema.safeParse(candidate);
  if (!result.success) return { shape: "RECTANGLE" };
  const { shape, radius, points } = result.data;
  return { shape: shape ?? (radius ? "ROUNDED" : "RECTANGLE"), ...(radius !== undefined ? { radius } : {}), ...(points ? { points } : {}) };
}

export function scaleMask<T extends PrintMask>(mask: T, width: number, height: number): T {
  return { ...mask, x: mask.x * width / 100, y: mask.y * height / 100, width: mask.width * width / 100, height: mask.height * height / 100 };
}

/** Identical geometry for the admin overlay, on-screen design, and proof. */
export function maskPath(mask: PrintMask): string {
  const { x, y, width: w, height: h } = mask;
  const r = x+w, b = y+h, cx = x+w/2, cy = y+h/2;
  if (mask.shape === "CIRCLE" || mask.shape === "ELLIPSE") {
    const rx=mask.shape==="CIRCLE"?Math.min(w,h)/2:w/2, ry=mask.shape==="CIRCLE"?rx:h/2;
    return `M ${cx-rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx+rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx-rx} ${cy} Z`;
  }
  if (mask.shape === "POLYGON" && mask.points && mask.points.length >= 3) return mask.points.map((p,i) => `${i ? "L" : "M"} ${x+w*p.x/100} ${y+h*p.y/100}`).join(" ")+" Z";
  const radius = mask.shape === "ROUNDED" || (!mask.shape && mask.radius) ? Math.min(w,h)*(mask.radius ?? 15)/100 : 0;
  if (radius > 0) return `M ${x+radius} ${y} H ${r-radius} Q ${r} ${y} ${r} ${y+radius} V ${b-radius} Q ${r} ${b} ${r-radius} ${b} H ${x+radius} Q ${x} ${b} ${x} ${b-radius} V ${y+radius} Q ${x} ${y} ${x+radius} ${y} Z`;
  return `M ${x} ${y} H ${r} V ${b} H ${x} Z`;
}

export function printMaskSvg(area: PrintMask, exclusions: PrintMask[], width: number, height: number, allowOverflow = false): string {
  const outer = allowOverflow ? maskPath({ x:0, y:0, width, height }) : maskPath(area);
  return `<mask id="print-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}"><path d="${outer}" fill="white"/>${exclusions.map(e=>`<path d="${maskPath(e)}" fill="black"/>`).join("")}</mask>`;
}
