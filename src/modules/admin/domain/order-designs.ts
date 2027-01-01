import { customizationSpecSchema, type CustomizationSpec } from "@/src/modules/customization/domain/customization";
import type { PrintAreaView } from "@/src/modules/catalog/domain/catalog";
import { mockupViewLabels } from "@/src/modules/catalog/domain/mockup-views";
import { readMaskGeometry, readTextileColorMask } from "@/src/modules/catalog/domain/print-mask";

export const productionRoles = ["ADMIN", "DESIGNER", "PRODUCTION"] as const;
export function isProductionRole(role: string) {
  return (productionRoles as readonly string[]).includes(role);
}

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
export function stringValue(value: unknown, fallback = "") {
  return typeof value === "string" && value.trim() ? value : fallback;
}

export function safeFilePart(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 86) || "archivo";
}
const extension: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/svg+xml": ".svg" };
export function originalFilename(originalName: string, mimeType: string) {
  const name = originalName.split(/[\\/]/).pop() ?? "imagen";
  return safeFilePart(name.replace(/\.[^.]+$/, "")) + (extension[mimeType] ?? ".bin");
}

export type OrderDesignAsset = { id: string; originalName: string; mimeType: string; sizeBytes: number; widthPx: number | null; heightPx: number | null };
export type DesignElement = CustomizationSpec["elements"][number];
export type OrderDesignView = {
  id: string; label: string; folder: string; area?: PrintAreaView;
  elements: DesignElement[];
  files: { assetId: string; asset?: OrderDesignAsset; filename: string }[];
};

const orientation = ["FRONT", "BACK", "LEFT_SLEEVE", "RIGHT_SLEEVE", "WRAP", "CUSTOM"] as const;
function savedPrintArea(value: unknown): PrintAreaView | undefined {
  const a = record(value);
  if (typeof a.id !== "string" || typeof a.name !== "string" || typeof a.key !== "string" || !orientation.includes(a.view as typeof orientation[number])) return;
  const nums = [a.x, a.y, a.width, a.height, a.realWidthCm, a.realHeightCm];
  if (!nums.every(n => typeof n === "number" && Number.isFinite(n)) || Number(a.width) <= 0 || Number(a.height) <= 0 || Number(a.realWidthCm) <= 0 || Number(a.realHeightCm) <= 0) return;
  const area = a as unknown as PrintAreaView;
  return { ...area, ...readMaskGeometry(a), colorMask: readTextileColorMask(a.colorMask) };
}
export function buildOrderDesignViews(snapshot: unknown, spec: CustomizationSpec, assets: OrderDesignAsset[] = []): OrderDesignView[] {
  const product = record(snapshot);
  const areas = product.printLayoutVersion === 1 && Array.isArray(product.printAreas)
    ? product.printAreas.flatMap(a => { const parsed = savedPrintArea(a); return parsed ? [parsed] : []; }) : [];
  const byId = new Map(areas.map(area => [area.id, area]));
  const assetById = new Map(assets.map(asset => [asset.id, asset]));
  const ids = [...new Set(spec.elements.map(e => e.printAreaId))];
  const rank = (id: string) => { const a = byId.get(id); return a ? orientation.indexOf(a.view) : orientation.length; };
  return ids.sort((a, b) => rank(a) - rank(b)).map((id, index) => {
    const area = byId.get(id);
    const label = area ? (area.view === "CUSTOM" ? area.name : mockupViewLabels[area.view] + (area.name === mockupViewLabels[area.view] ? "" : ` · ${area.name}`)) : `Zona ${index + 1} · vista no registrada`;
    const folder = `${String(index + 1).padStart(2, "0")}-${safeFilePart(label)}`;
    const elements = spec.elements.filter(e => e.printAreaId === id);
    const imageIds = [...new Set(elements.flatMap(e => e.type === "IMAGE" ? [e.assetId] : []))];
    return { id, label, folder, area, elements, files: imageIds.map((assetId, i) => {
      const asset = assetById.get(assetId);
      return { assetId, asset, filename: `${String(i + 1).padStart(2, "0")}-${asset ? originalFilename(asset.originalName, asset.mimeType) : "imagen-no-disponible"}` };
    }) };
  });
}

export function orderAssetReference(snapshot: unknown, assetId: string) {
  const parsed = customizationSpecSchema.safeParse(snapshot);
  if (!parsed.success) return;
  return parsed.data.elements.find((element): element is Extract<DesignElement, { type: "IMAGE" }> => element.type === "IMAGE" && element.assetId === assetId);
}

export function designStatus(status: string) {
  const labels: Record<string,string> = { PENDING_PAYMENT:"Pago pendiente", PAID:"Pagado", DESIGN_REVIEW:"En revisión", WAITING_CUSTOMER_APPROVAL:"Esperando aprobación", APPROVED:"Aprobado", IN_PRODUCTION:"En producción", QUALITY_CONTROL:"Control de calidad", READY:"Listo", SHIPPED:"Enviado", DELIVERED:"Entregado", CANCELLED:"Cancelado", REFUNDED:"Reembolsado" };
  return labels[status] ?? status.replaceAll("_", " ");
}
export function originalDownloadUrl(itemId: string, assetId: string) {
  return `/api/admin/order-designs/${encodeURIComponent(itemId)}/assets/${encodeURIComponent(assetId)}`;
}
