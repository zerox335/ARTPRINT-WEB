import { z } from "zod";
import { textileColorMaskSchema, maskGeometrySchema, type MaskGeometry, type PrintMask } from "@/src/modules/catalog/domain/print-mask";

import { textileTemplates } from "@/src/modules/catalog/domain/textile-presets";

const optionalLabel = z.string().trim().max(120).optional();
const percentage = z.number().min(0).max(100);

const rectangleSchema = z.object({
  x: percentage,
  y: percentage,
  width: z.number().gt(0).max(100),
  height: z.number().gt(0).max(100),
}).superRefine((rectangle, context) => {
  if (rectangle.x + rectangle.width > 100) context.addIssue({ code: "custom", path: ["width"], message: "La zona supera el ancho del mockup" });
  if (rectangle.y + rectangle.height > 100) context.addIssue({ code: "custom", path: ["height"], message: "La zona supera el alto del mockup" });
});

const printExclusionSchema = rectangleSchema.and(z.object({
  name: z.string().trim().min(2).max(80),
})).and(maskGeometrySchema);

const printAreaSchema = rectangleSchema.and(z.object({
  name: z.string().trim().min(2).max(80),
  realWidthCm: z.number().gt(0).max(300),
  realHeightCm: z.number().gt(0).max(300),
  allowOverflow: z.boolean().default(false),
  exclusions: z.array(printExclusionSchema).max(12).default([]),
})).and(maskGeometrySchema);

const mockupSchema = z.object({
  assetId: z.string().min(1).max(120).optional(),
  templateUrl: z.string().refine(url=>textileTemplates.some(t=>t.url===url),"Plantilla no válida").optional(),
  name: z.string().trim().min(2).max(80),
  view: z.enum(["FRONT", "BACK", "LEFT_SLEEVE", "RIGHT_SLEEVE", "WRAP", "CUSTOM"]),
  colorMask: textileColorMaskSchema.optional(),
  widthPx: z.number().int().min(100).max(12000),
  heightPx: z.number().int().min(100).max(12000),
  printAreas: z.array(printAreaSchema).min(1).max(6),
}).refine(m=>Boolean(m.assetId)!==Boolean(m.templateUrl),"Selecciona una imagen o plantilla");

export const catalogProductInputSchema = z.object({
  name: z.string().trim().min(3).max(120),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(140),
  categoryId: z.string().min(1).max(120),
  productType: z.enum(["TEXTILE", "CASE", "DRINKWARE", "ACCESSORY", "OTHER"]),
  shortDescription: z.string().trim().min(10).max(220),
  description: z.string().trim().min(20).max(5000),
  basePrice: z.number().int().min(0).max(100_000_000),
  costPrice: z.number().int().min(0).max(100_000_000).optional(),
  status: z.enum(["DRAFT", "ACTIVE"]).default("ACTIVE"),
  featured: z.boolean().default(false),
  customizable: z.boolean().default(true),
  brand: optionalLabel,
  series: optionalLabel,
  deviceModel: optionalLabel,
  badge: optionalLabel,
  leadTime: z.string().trim().min(2).max(120),
  techniques: z.array(z.string().trim().min(2).max(80)).min(1).max(12),
  highlights: z.array(z.string().trim().min(2).max(120)).max(12),
  readyMade: z.boolean().default(false),
  designTheme: optionalLabel,
  designTags: z.array(z.string().trim().min(2).max(60)).max(20).default([]),
  variant: z.object({
    sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]+$/).max(60),
    name: z.string().trim().min(2).max(120),
    color: optionalLabel,
    colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    size: optionalLabel,
    material: optionalLabel,
    technique: optionalLabel,
    priceModifier: z.number().int().min(-100_000_000).max(100_000_000).default(0),
    trackInventory: z.boolean().default(false),
    quantity: z.number().int().min(0).max(10_000_000).default(0),
  }),
  galleryAssetIds: z.array(z.string().min(1).max(120)).min(1).max(20),
  mockups: z.array(mockupSchema).max(8),
}).superRefine((product, context) => {
  if (product.mockups.some(m=>m.templateUrl&&(product.productType!=="TEXTILE"||!textileTemplates.some(t=>t.url===m.templateUrl&&t.view===m.view)))) context.addIssue({ code:"custom",path:["mockups"],message:"La plantilla debe corresponder a la vista de la camiseta" });
  if (product.status === "ACTIVE" && product.basePrice < 1000) context.addIssue({ code: "custom", path: ["basePrice"], message: "Para publicar, indica un precio de al menos $1.000 COP" });
  if (product.status === "ACTIVE" && product.basePrice + product.variant.priceModifier <= 0) context.addIssue({ code: "custom", path: ["basePrice"], message: "El precio de cada variante debe ser mayor que cero" });
  if (product.customizable && product.mockups.length === 0) {
    context.addIssue({ code: "custom", path: ["mockups"], message: "Un producto personalizable necesita al menos un mockup" });
  }
  if (product.productType === "CASE" && !product.brand) {
    context.addIssue({ code: "custom", path: ["brand"], message: "Indica la marca de la carcasa" });
  }
  if (product.productType === "CASE" && !product.deviceModel) {
    context.addIssue({ code: "custom", path: ["deviceModel"], message: "Indica la referencia exacta del celular" });
  }
  if (product.readyMade && !product.designTheme) {
    context.addIssue({ code: "custom", path: ["designTheme"], message: "Indica el tema del diseño listo" });
  }
});

export type CatalogProductInput = z.infer<typeof catalogProductInputSchema>;

export type CatalogProductMetadata = {
  productType: CatalogProductInput["productType"];
  leadTime: string;
  techniques: string[];
  highlights: string[];
  brand?: string;
  series?: string;
  deviceModel?: string;
  badge?: string;
  mockupStatus: "CALIBRATED";
  activePrintAreaIds: string[];
  printExclusions: Record<string, Array<{ id: string; name: string; x: number; y: number; width: number; height: number } & MaskGeometry>>;
  printAreaShapes: Record<string, MaskGeometry>;
  textileColorMasks?: Record<string, PrintMask>;
  readyMade: boolean;
  designTheme?: string;
  designTags: string[];
};
