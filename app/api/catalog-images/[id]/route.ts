import { NextResponse } from "next/server";
import { prisma } from "@/src/infrastructure/database/prisma";
import { isPublicCatalogAsset } from "@/src/modules/files/application/public-catalog-asset";
import { objectStorage } from "@/src/modules/files/infrastructure/storage";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const missing = () => new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!await isPublicCatalogAsset(id)) return missing();
  const asset = await prisma.uploadedAsset.findFirst({ where: { id, status: "READY" } });
  if (!asset) return missing();
  const object = await objectStorage().get(asset.storageKey);
  if (!object) return missing();
  return new NextResponse(object.bytes as BodyInit, { headers: {
    "Content-Type": object.contentType, "Content-Disposition": "inline", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox",
  } });
}
