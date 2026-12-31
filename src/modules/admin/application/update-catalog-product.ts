import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/infrastructure/database/prisma";
import type { CatalogProductUpdate } from "@/src/modules/admin/domain/catalog-product-update";

export class CatalogProductUpdateError extends Error {
  constructor(public readonly code: "PRODUCT_NOT_FOUND" | "CATEGORY_NOT_FOUND" | "ASSET_NOT_FOUND" | "CATALOG_CONFLICT" | "INVALID_REFERENCE" | "STOCK_RESERVED") {
    super(code);
  }
}

function metadataRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export async function updateCatalogProduct(productId: string, input: CatalogProductUpdate, actorId: string) {
  const existing = await prisma.product.findUnique({
    where: { id: productId },
    include: { images: { select: { url: true } }, variants: { select: { id: true } }, mockups: { include: { printAreas: { select: { id: true } } } } },
  });
  if (!existing) throw new CatalogProductUpdateError("PRODUCT_NOT_FOUND");

  const existingUrls = new Set([...existing.images.map((image) => image.url), ...existing.mockups.map((mockup) => mockup.imageUrl)]);
  for (const source of [...input.gallery, ...input.mockups]) {
    if (!source.assetId && source.url?.startsWith("/api/uploads/") && !existingUrls.has(source.url)) throw new CatalogProductUpdateError("ASSET_NOT_FOUND");
  }
  const assetIds = [...new Set([
    ...input.gallery.flatMap((image) => image.assetId ? [image.assetId] : []),
    ...input.mockups.flatMap((mockup) => mockup.assetId ? [mockup.assetId] : []),
  ])];
  const skus = input.variants.map((variant) => variant.sku);
  const [category, assets, conflict] = await Promise.all([
    prisma.category.findFirst({ where: { id: input.categoryId, active: true }, select: { id: true } }),
    assetIds.length ? prisma.uploadedAsset.findMany({ where: { id: { in: assetIds }, userId: actorId, status: "READY" }, select: { id: true, widthPx: true, heightPx: true } }) : Promise.resolve([]),
    prisma.product.findFirst({ where: { id: { not: productId }, OR: [{ slug: input.slug }, { variants: { some: { sku: { in: skus } } } }] }, select: { id: true } }),
  ]);
  if (!category) throw new CatalogProductUpdateError("CATEGORY_NOT_FOUND");
  if (assets.length !== assetIds.length) throw new CatalogProductUpdateError("ASSET_NOT_FOUND");
  if (conflict || new Set(skus).size !== skus.length) throw new CatalogProductUpdateError("CATALOG_CONFLICT");

  const existingVariantIds = new Set(existing.variants.map((variant) => variant.id));
  const existingMockups = new Map(existing.mockups.map((mockup) => [mockup.id, new Set(mockup.printAreas.map((area) => area.id))]));
  for (const variant of input.variants) if (variant.id && !existingVariantIds.has(variant.id)) throw new CatalogProductUpdateError("INVALID_REFERENCE");
  for (const mockup of input.mockups) {
    if (mockup.id && !existingMockups.has(mockup.id)) throw new CatalogProductUpdateError("INVALID_REFERENCE");
    const knownAreas = mockup.id ? existingMockups.get(mockup.id) : undefined;
    for (const area of mockup.printAreas) if (area.id && !knownAreas?.has(area.id)) throw new CatalogProductUpdateError("INVALID_REFERENCE");
  }

  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const sourceUrl = (source: { assetId?: string; url?: string }) => source.assetId ? `/api/uploads/${source.assetId}` : source.url!;
  const usedMockupNames = new Set(existing.mockups.map(mockup=>`${mockup.view}:${mockup.name}`));
  const preparedMockups = input.mockups.map((mockup, position) => {
    let name=mockup.name;
    if (!mockup.id) {
      let suffix=2;
      while (usedMockupNames.has(`${mockup.view}:${name}`)) name=`${mockup.name.slice(0,72)} (${suffix++})`;
    }
    usedMockupNames.add(`${mockup.view}:${name}`);
    const asset = mockup.assetId ? assetsById.get(mockup.assetId) : undefined;
    return {
      ...mockup,
      name,
      id: mockup.id ?? `mockup-${randomUUID()}`,
      imageUrl: sourceUrl(mockup),
      widthPx: asset?.widthPx ?? mockup.widthPx,
      heightPx: asset?.heightPx ?? mockup.heightPx,
      position,
      printAreas: mockup.printAreas.map((area) => ({ ...area, id: area.id ?? `area-${randomUUID()}` })),
    };
  });
  const activePrintAreaIds = preparedMockups.flatMap((mockup) => mockup.printAreas.map((area) => area.id));
  const printAreaShapes = Object.fromEntries(preparedMockups.flatMap((mockup) => mockup.printAreas.map((area) => [area.id, { shape: area.shape ?? "RECTANGLE", ...(area.radius !== undefined ? { radius: area.radius } : {}), ...(area.points ? { points: area.points } : {}) }])));
  const printExclusions = Object.fromEntries(preparedMockups.flatMap((mockup) => mockup.printAreas.filter((area) => area.exclusions.length).map((area) => [area.id, area.exclusions.map((exclusion) => ({ id: exclusion.id ?? `exclusion-${randomUUID()}`, ...exclusion }))])));
  const previousMetadata = metadataRecord(existing.metadata);
  const metadata = {
    ...previousMetadata,
    adminManaged: true,
    productType: input.productType,
    leadTime: input.leadTime,
    techniques: [...new Set(input.techniques)],
    highlights: [...new Set(input.highlights)],
    ...(input.brand ? { brand: input.brand } : { brand: null }),
    ...(input.series ? { series: input.series } : { series: null }),
    ...(input.deviceModel ? { deviceModel: input.deviceModel } : { deviceModel: null }),
    ...(input.badge ? { badge: input.badge } : { badge: null }),
    readyMade: input.readyMade,
    ...(input.designTheme ? { designTheme: input.designTheme } : { designTheme: null }),
    designTags: [...new Set(input.designTags)],
    mockupStatus: input.customizable && preparedMockups.length ? "CALIBRATED" : "REFERENCE_ONLY",
    activePrintAreaIds,
    printAreaShapes,
    textileColorMasks: Object.fromEntries(preparedMockups.flatMap(mockup=>mockup.colorMask ? [[mockup.id,mockup.colorMask]] : [])),
    printExclusions,
  } satisfies Record<string, unknown>;

  return prisma.$transaction(async (transaction) => {
    const product = await transaction.product.update({
      where: { id: productId },
      data: {
        categoryId: input.categoryId,
        name: input.name,
        slug: input.slug,
        shortDescription: input.shortDescription,
        description: input.description,
        basePrice: input.basePrice,
        costPrice: input.costPrice,
        status: input.status,
        featured: input.featured,
        customizable: input.customizable,
        metadata: metadata as Prisma.InputJsonValue,
      },
      select: { id: true, name: true, slug: true, status: true },
    });

    await transaction.productImage.deleteMany({ where: { productId } });
    await transaction.productImage.createMany({ data: input.gallery.map((image, position) => ({ productId, url: sourceUrl(image), alt: `${input.name}, imagen ${position + 1}`, position })) });

    // Fetch the inventory snapshot once and batch inserts instead of making
    // hundreds of queries for a full matrix of shirt variants.
    const currentVariants = await transaction.productVariant.findMany({
      where: { productId }, include: { inventory: true },
    });
    const currentById = new Map(currentVariants.map(variant => [variant.id, variant]));
    const includedExistingVariantIds = input.variants.flatMap(variant => variant.id ? [variant.id] : []);
    await transaction.productVariant.updateMany({ where: { productId, active: true, ...(includedExistingVariantIds.length ? { id: { notIn: includedExistingVariantIds } } : {}) }, data: { active: false } });
    const newVariants: Prisma.ProductVariantCreateManyInput[] = [];
    const newStock: Prisma.InventoryCreateManyInput[] = [];
    // Group identical inventory changes so a 120-row edit with the same
    // quantity requires one UPDATE instead of 120 sequential database trips.
    const stockUpdates = new Map<string, { ids: string[]; tracked: boolean; quantity: number }>();
    for (const variant of input.variants) {
      const data = { productId, sku: variant.sku, name: variant.name, color: variant.color ?? null, colorHex: variant.colorHex ?? null, size: variant.size ?? null, material: variant.material ?? null, technique: variant.technique ?? null, priceModifier: variant.priceModifier, active: variant.active };
      if (!variant.id) {
        const id = `variant-${randomUUID()}`;
        newVariants.push({ id, ...data });
        newStock.push({ variantId: id, tracked: variant.trackInventory, quantity: variant.quantity });
        continue;
      }
      const current = currentById.get(variant.id);
      if (!current) throw new CatalogProductUpdateError("INVALID_REFERENCE");
      const stock = current.inventory;
      const stockChanged = !stock || stock.tracked !== variant.trackInventory || stock.quantity !== variant.quantity;
      if (stockChanged && stock && (!variant.inventoryVersion || stock.updatedAt.toISOString() !== variant.inventoryVersion)) throw new CatalogProductUpdateError("STOCK_RESERVED");
      if (stock && stock.reserved > 0 && (!variant.trackInventory || variant.quantity < stock.reserved)) throw new CatalogProductUpdateError("STOCK_RESERVED");
      if (Object.entries(data).some(([field, value]) => current[field as keyof typeof data] !== value)) {
        await transaction.productVariant.update({ where: { id: variant.id }, data });
      }
      if (!stock) newStock.push({ variantId: variant.id, tracked: variant.trackInventory, quantity: variant.quantity });
      else if (stockChanged) {
        const key = `${variant.trackInventory}:${variant.quantity}`;
        const group = stockUpdates.get(key) ?? { ids: [], tracked: variant.trackInventory, quantity: variant.quantity };
        group.ids.push(variant.id);
        stockUpdates.set(key, group);
      }
    }
    if (newVariants.length) await transaction.productVariant.createMany({ data: newVariants });
    if (newStock.length) await transaction.inventory.createMany({ data: newStock });
    for (const group of stockUpdates.values()) {
      await transaction.inventory.updateMany({
        where: { variantId: { in: group.ids } },
        data: { tracked: group.tracked, quantity: group.quantity },
      });
    }

    for (const mockup of preparedMockups) {
      const mockupData = { productId, name: mockup.name, view: mockup.view, imageUrl: mockup.imageUrl, widthPx: mockup.widthPx ?? 1024, heightPx: mockup.heightPx ?? 1024, position: mockup.position };
      if (existingMockups.has(mockup.id)) await transaction.mockup.update({ where: { id: mockup.id }, data: mockupData });
      else await transaction.mockup.create({ data: { id: mockup.id, ...mockupData } });
      for (const area of mockup.printAreas) {
        const areaData = { mockupId: mockup.id, name: area.name, x: area.x, y: area.y, width: area.width, height: area.height, realWidthCm: area.realWidthCm, realHeightCm: area.realHeightCm, allowOverflow: area.allowOverflow };
        if (existingMockups.get(mockup.id)?.has(area.id)) await transaction.printArea.update({ where: { id: area.id }, data: areaData });
        else await transaction.printArea.create({ data: { id: area.id, ...areaData } });
      }
    }

    await transaction.auditLog.create({ data: { actorId, action: "CATALOG_PRODUCT_UPDATED", entityType: "Product", entityId: product.id, before: { name: existing.name, slug: existing.slug, status: existing.status }, after: { name: product.name, slug: product.slug, status: product.status, readyMade: input.readyMade, mockupCount: preparedMockups.length, printAreaCount: activePrintAreaIds.length } } });
    return product;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 10000, timeout: 30000 });
}
