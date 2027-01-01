import { NextResponse } from "next/server";
import { prisma } from "@/src/infrastructure/database/prisma";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { readUpload } from "@/src/modules/files/infrastructure/image-reserve";
import { isProductionRole, orderAssetReference, originalFilename } from "@/src/modules/admin/domain/order-designs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string; assetId: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const missing = () => NextResponse.json({ error: "NOT_FOUND", message: "El archivo original no está disponible para este pedido." }, { status: 404, headers });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
  if (!isProductionRole(user.role)) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403, headers });
  const { id, assetId } = await params;
  const item = await prisma.orderItem.findUnique({ where: { id }, select: { customizationSnapshot: true } });
  const reference = orderAssetReference(item?.customizationSnapshot, assetId);
  if (!reference) return missing();
  const asset = await prisma.uploadedAsset.findFirst({ where: { id: assetId, status: "READY" } });
  if (!asset || asset.storageKey !== reference.originalStorageKey) return missing();
  try {
    const object = await readUpload(asset);
    if (!object) return missing();
    const filename = originalFilename(asset.originalName, asset.mimeType);
    // Do not transform the original bytes. The download is intentionally private.
    const body = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(object.bytes); controller.close(); } });
    return new NextResponse(body, { headers: { ...headers, "Content-Type": asset.mimeType, "Content-Disposition": `attachment; filename="${filename}"`, "Content-Security-Policy": "default-src 'none'; sandbox" } });
  } catch {
    return NextResponse.json({ error: "UNAVAILABLE", message: "No se pudo recuperar el archivo. Intenta nuevamente." }, { status: 503, headers });
  }
}
