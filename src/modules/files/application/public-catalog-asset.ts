import { prisma } from "@/src/infrastructure/database/prisma";

export async function isPublicCatalogAsset(id: string): Promise<boolean> {
  const url = `/api/uploads/${id}`;
  const [productImage, mockup, category] = await Promise.all([
    prisma.productImage.findFirst({ where: { url, product: { status: "ACTIVE", category: { active: true } } }, select: { id: true } }),
    prisma.mockup.findFirst({ where: { imageUrl: url, product: { status: "ACTIVE", category: { active: true } } }, select: { id: true } }),
    prisma.category.findFirst({ where: { imageUrl: url, active: true }, select: { id: true } }),
  ]);
  return Boolean(productImage || mockup || category);
}
