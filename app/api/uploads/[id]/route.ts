import { NextResponse } from "next/server";
import { prisma } from "@/src/infrastructure/database/prisma";
import { objectStorage } from "@/src/modules/files/infrastructure/storage";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { isPublicCatalogAsset } from "@/src/modules/files/application/public-catalog-asset";
import { guestAssetHash, ownsAsset } from "@/src/modules/files/application/asset-access";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const missing = () => NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const asset = await prisma.uploadedAsset.findFirst({ where: { id, status: "READY" } });
  if (!asset) return missing();
  const url = `/api/uploads/${id}`;
  if (!await isPublicCatalogAsset(id)) {
    const [user, guestHash] = await Promise.all([currentUser(), guestAssetHash()]);
    const staff = user && ["ADMIN", "DESIGNER", "PRODUCTION"].includes(user.role);
    if (!staff && !ownsAsset(asset, user?.id, guestHash)) {
      const proof = user && await prisma.designProof.findFirst({ where: { previewUrl: url, orderItem: { order: { userId: user.id } } }, select: { id: true } });
      if (!proof) return missing();
    }
  }
  const object = await objectStorage().get(asset.storageKey);
  if (!object) return missing();
  return new NextResponse(object.bytes as BodyInit, {
    headers: { "Content-Type": object.contentType, "Content-Disposition": "inline", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" },
  });
}
