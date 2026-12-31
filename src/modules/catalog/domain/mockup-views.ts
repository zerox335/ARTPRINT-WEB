import type { PrintAreaView, ProductVariantView } from "./catalog";
import type { PrintMask } from "./print-mask";

export type MockupView = PrintAreaView["view"];
export const textileViews = ["FRONT", "BACK", "LEFT_SLEEVE", "RIGHT_SLEEVE"] as const;
export const mockupViewLabels: Record<MockupView, string> = {
  FRONT: "Frente", BACK: "Espalda", LEFT_SLEEVE: "Lateral izquierdo / manga", RIGHT_SLEEVE: "Lateral derecho / manga",
  WRAP: "Envolvente", CUSTOM: "Vista especial",
};
export function missingTextileViews(mockups: readonly { view: MockupView }[]) {
  return textileViews.filter(view => !mockups.some(mockup => mockup.view === view));
}
export function variantLabel(variant: Pick<ProductVariantView, "name" | "color" | "size" | "material">) {
  const parts = [variant.color, variant.size, variant.material].filter((part): part is string => Boolean(part));
  const normalized = variant.name.toLocaleLowerCase("es");
  const missing = parts.filter(part => { const text=part.toLocaleLowerCase("es"); return part===variant.size ? !normalized.split(/[\s/·,–-]+/).includes(text) : !normalized.includes(text); });
  return [variant.name, ...missing].join(" · ");
}

/** The original ArtPrint base photo is opaque. Its known silhouette can be reused without asking the admin to redraw it. */
export function defaultTextileColorMask(url?: string): PrintMask | undefined {
  if (url !== "/products/plantillas/camiseta-base.webp") return undefined;
  const points: Array<[number,number]> = [[31,166],[121,73],[216,37],[232,43],[260,49],[287,46],[306,37],[395,72],[483,166],[419,229],[399,215],[404,473],[103,473],[110,216],[91,229]];
  return { x: 0, y: 0, width: 100, height: 100, shape: "POLYGON", points: points.map(([x,y]) => ({ x: x / 508 * 100, y: y / 508 * 100 })) };
}
