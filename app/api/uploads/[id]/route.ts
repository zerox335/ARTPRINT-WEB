import { NextResponse } from "next/server";
import { prisma } from "@/src/infrastructure/database/prisma";
import { readUpload } from "@/src/modules/files/infrastructure/image-reserve";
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
  const object = await readUpload(asset);
  if (!object) return missing();
  return new NextResponse(new ReadableStream<Uint8Array>({start(controller){ for(let offset=0;offset<object.bytes.length;offset+=256*1024) controller.enqueue(object.bytes.subarray(offset,offset+256*1024)); controller.close(); }}), {
    headers: { "Content-Type": object.contentType, "Content-Disposition": "inline", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" },
  });
}
