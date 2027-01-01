import { Prisma } from "@prisma/client";
import { searchTerms } from "@/src/modules/catalog/domain/search";
import { readMaskGeometry, readTextileColorMask } from "@/src/modules/catalog/domain/print-mask";
import { defaultTextileColorMask } from "@/src/modules/catalog/domain/mockup-views";
import type { CatalogRepository, PrintExclusionView, ProductView } from "@/src/modules/catalog/domain/catalog";
import { prisma } from "@/src/infrastructure/database/prisma";
import { env } from "@/src/shared/env";
import { demoCatalog } from "@/src/modules/catalog/infrastructure/demo-catalog";

type DbProduct = Awaited<ReturnType<typeof loadDbProducts>>[number];

function parsePrintExclusions(metadata: Record<string, unknown>): Record<string, PrintExclusionView[]> {
  const value = metadata.printExclusions;
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([areaId, exclusions]) => {
    if (!Array.isArray(exclusions)) return [areaId, []];
    return [areaId, exclusions.flatMap((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const entry = item as Record<string, unknown>;
      if (typeof entry.id !== "string" || typeof entry.name !== "string" || typeof entry.x !== "number" || typeof entry.y !== "number" || typeof entry.width !== "number" || typeof entry.height !== "number") return [];
      return [{ id: entry.id, name: entry.name, x: entry.x, y: entry.y, width: entry.width, height: entry.height, ...readMaskGeometry(entry) }];
    })];
  }));
}

function dbProductWhere(where?: { slug?: string; variantId?: string; category?: string; query?: string }): Prisma.ProductWhereInput {
  const contains = (term: string) => ({ contains: term, mode: "insensitive" as const });
  return {
    status: "ACTIVE",
    category: { active: true, ...(where?.category ? { slug: where.category } : {}) },
    ...(where?.slug ? { slug: where.slug } : {}),
    ...(where?.variantId ? { variants: { some: { id: where.variantId, active: true } } } : {}),
    AND: searchTerms(where?.query).map(terms => ({ OR: terms.flatMap(term => [
      { name: contains(term) }, { shortDescription: contains(term) }, { description: contains(term) },
      { category: { name: { equals: term, mode: "insensitive" as const } } },
      { variants: { some: { active: true, OR: [{sku: contains(term)}, {name: contains(term)}, {material: contains(term)}] } } },
    ]) })),
  };
}

async function loadDbProducts(where?: { slug?: string; variantId?: string; category?: string; query?: string }, paging?: { skip?: number; take: number }) {
  return prisma.product.findMany({
    where: dbProductWhere(where),
    ...paging,
    include: { category: true, variants: { where: { active: true }, include: { inventory: true }, orderBy: { name: "asc" } }, images: { orderBy: { position: "asc" } }, mockups: { orderBy: { position: "asc" }, include: { printAreas: true } } },
    orderBy: [{ featured: "desc" }, { createdAt: "desc" }, { id: "asc" }],
  });
}

function publicImageUrl(url: string): string {
  return /^\/api\/uploads\/[a-zA-Z0-9-]+$/.test(url) ? url.replace("/api/uploads/", "/api/catalog-images/") : url;
}

function mapProduct(product: DbProduct): ProductView {
  const metadata = product.metadata && typeof product.metadata === "object" && !Array.isArray(product.metadata) ? product.metadata as Record<string, unknown> : {};
  const leadTime = typeof metadata.leadTime === "string" ? metadata.leadTime : "3–6 días hábiles";
  const techniques = Array.isArray(metadata.techniques) ? metadata.techniques.filter((item): item is string => typeof item === "string") : [...new Set(product.variants.map((variant) => variant.technique).filter((item): item is string => Boolean(item)))];
  const highlights = Array.isArray(metadata.highlights) ? metadata.highlights.filter((item): item is string => typeof item === "string") : [];
  const printExclusions = parsePrintExclusions(metadata);
  const mockupStatus = metadata.mockupStatus === "REFERENCE_ONLY" ? "REFERENCE_ONLY" : "CALIBRATED";
  const activePrintAreaIds = Array.isArray(metadata.activePrintAreaIds) ? new Set(metadata.activePrintAreaIds.filter((item): item is string => typeof item === "string")) : null;
  const textileColorMasks = metadata.textileColorMasks && typeof metadata.textileColorMasks === "object" && !Array.isArray(metadata.textileColorMasks) ? metadata.textileColorMasks as Record<string, unknown> : {};
  const printAreaShapes = metadata.printAreaShapes && typeof metadata.printAreaShapes === "object" && !Array.isArray(metadata.printAreaShapes) ? metadata.printAreaShapes as Record<string, unknown> : {};
  const designTags = Array.isArray(metadata.designTags) ? metadata.designTags.filter((item): item is string => typeof item === "string") : [];
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    categorySlug: product.category.slug,
    categoryName: product.category.name,
    shortDescription: product.shortDescription,
    description: product.description,
    basePrice: product.basePrice,
    featured: product.featured,
    customizable: product.customizable,
    imageUrl: publicImageUrl(product.images[0]?.url ?? product.mockups[0]?.imageUrl ?? "/products/camiseta.svg"),
    gallery: product.images.map((image) => publicImageUrl(image.url)),
    brand: typeof metadata.brand === "string" ? metadata.brand : undefined,
    series: typeof metadata.series === "string" ? metadata.series : undefined,
    deviceModel: typeof metadata.deviceModel === "string" ? metadata.deviceModel : undefined,
    badge: typeof metadata.badge === "string" ? metadata.badge : undefined,
    leadTime,
    techniques: [...new Set([...(techniques.length ? techniques : ["DTF"]), ...(product.category.slug === "textiles" ? product.variants.flatMap(v=>v.technique?[v.technique]:[]) : [])])],
    variants: product.variants.map((variant) => ({ id: variant.id, sku: variant.sku, name: variant.name, color: variant.color ?? undefined, colorHex: variant.colorHex ?? undefined, size: variant.size ?? undefined, material: variant.material ?? undefined, technique: variant.technique ?? undefined, priceModifier: variant.priceModifier, available: variant.active && (!variant.inventory?.tracked || variant.inventory.quantity > variant.inventory.reserved), availableQuantity: variant.inventory?.tracked ? Math.max(0, variant.inventory.quantity - variant.inventory.reserved) : undefined })),
    printAreas: product.mockups.flatMap((mockup) => mockup.printAreas.filter((area) => !activePrintAreaIds || activePrintAreaIds.has(area.id)).map((area) => ({ id: area.id, mockupId:mockup.id, mockupName: mockup.name, colorMask: readTextileColorMask(textileColorMasks[mockup.id]) ?? defaultTextileColorMask(mockup.imageUrl), key: `${mockup.view.toLocaleLowerCase("en")}-${area.name.toLocaleLowerCase("es").replaceAll(" ", "-")}`, name: area.name, view: mockup.view, x: area.x, y: area.y, width: area.width, height: area.height, realWidthCm: area.realWidthCm, realHeightCm: area.realHeightCm, allowOverflow: area.allowOverflow, ...readMaskGeometry(printAreaShapes[area.id]), mockupWidthPx: mockup.widthPx, mockupHeightPx: mockup.heightPx, mirrorMockup: mockup.view === "RIGHT_SLEEVE" && product.mockups.some(other => other.view === "LEFT_SLEEVE" && other.imageUrl === mockup.imageUrl), mockupImageUrl: publicImageUrl(mockup.imageUrl), exclusions: printExclusions[area.id] }))),
    highlights,
    mockupStatus,
    readyMade: metadata.readyMade === true,
    designTheme: typeof metadata.designTheme === "string" ? metadata.designTheme : undefined,
    designTags,
  };
}

class HybridCatalogRepository implements CatalogRepository {
  private async withFallback<T>(database: () => Promise<T>, fallback: () => Promise<T>): Promise<T> {
    if (env.DEMO_MODE === "true") return fallback();
    if (!env.DATABASE_URL) throw new Error("DATABASE_URL is required when DEMO_MODE is disabled");
    return database();
  }
  listProducts(filters?: { category?: string; query?: string; readyMade?: boolean; theme?: string }) {
    return this.withFallback(
      async () => (await loadDbProducts(filters)).map(mapProduct).filter((product) => (filters?.readyMade === undefined || Boolean(product.readyMade) === filters.readyMade) && (!filters?.theme || product.designTheme === filters.theme)),
      () => demoCatalog.listProducts(filters),
    );
  }
  async listPage(filters: { category?: string; query?: string }, requestedPage: number, pageSize = 24) {
    const size = Math.min(48, Math.max(1, pageSize));
    return this.withFallback(async () => {
      const total = await prisma.product.count({ where: dbProductWhere(filters) });
      const pageCount = Math.max(1, Math.ceil(total / size));
      const page = Math.min(Math.max(1, requestedPage), pageCount);
      const products = (await loadDbProducts(filters, { skip: (page-1)*size, take: size })).map(mapProduct);
      return { products, total, pageCount, page };
    }, async () => {
      const all = await demoCatalog.listProducts(filters);
      const pageCount = Math.max(1, Math.ceil(all.length / size));
      const page = Math.min(Math.max(1, requestedPage), pageCount);
      return { products: all.slice((page-1)*size, page*size), total: all.length, pageCount, page };
    });
  }
  findBySlug(slug: string) { return this.withFallback(async () => { const [product] = await loadDbProducts({ slug }); return product ? mapProduct(product) : null; }, () => demoCatalog.findBySlug(slug)); }
  findByVariantId(variantId: string) { return this.withFallback(async () => { const [product] = await loadDbProducts({ variantId }); return product ? mapProduct(product) : null; }, () => demoCatalog.findByVariantId(variantId)); }
  listCategories() { return this.withFallback(async () => prisma.category.findMany({ where: { active: true }, orderBy: { position: "asc" }, select: { id: true, name: true, slug: true, description: true, imageUrl: true } }).then((items) => items.map((item) => ({ ...item, description: item.description ?? "", imageUrl: publicImageUrl(item.imageUrl ?? "/products/camiseta.svg") }))), () => demoCatalog.listCategories()); }
}

export const catalogRepository = new HybridCatalogRepository();
