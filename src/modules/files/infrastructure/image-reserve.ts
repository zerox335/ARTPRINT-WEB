import { prisma } from "@/src/infrastructure/database/prisma";
import { objectStorage } from "./storage";

const prefix = "reserve/";
export class ReserveFull extends Error {}

export function isStorageAuthError(error: unknown) {
  return error instanceof Error && ["InvalidAccessKeyId", "SignatureDoesNotMatch"].includes(error.name);
}

type AssetData = {
  storageKey: string; userId?: string; guestTokenHash?: string | null;
  originalName: string; mimeType: string; sizeBytes: number; widthPx?: number;
  heightPx?: number; sha256: string; status: "READY";
};

export async function saveUpload(data: AssetData, bytes: Buffer, catalog: boolean) {
  try {
    await objectStorage().put({ key: data.storageKey, bytes, contentType: data.mimeType, metadata: { sha256: data.sha256 } });
  } catch (error) {
    if (!isStorageAuthError(error)) throw error;
    // Independent budgets prevent customer uploads from consuming the catalog reserve.
    const limit = (catalog ? 48 : 16) * 1024 * 1024;
    console.warn("S3_AUTH_FAILED_USING_RESERVE", (error as Error).name);
    return prisma.$transaction(async tx => {
      await tx.$executeRaw`LOCK TABLE artprint_private.image_reserve IN SHARE ROW EXCLUSIVE MODE`;
      const [row] = await tx.$queryRaw<{ used: bigint }[]>`
        SELECT COALESCE(SUM(octet_length(body)), 0) AS used
        FROM artprint_private.image_reserve WHERE catalog = ${catalog}`;
      if (!row || Number(row.used) + bytes.length > limit) throw new ReserveFull();
      const asset = await tx.uploadedAsset.create({ data: { ...data, storageKey: prefix + data.storageKey } });
      await tx.$executeRaw`INSERT INTO artprint_private.image_reserve (asset_id, catalog, body)
        VALUES (${asset.id}, ${catalog}, ${bytes})`;
      return asset;
    });
  }
  return prisma.uploadedAsset.create({ data });
}

// Called only after the private ownership or published catalog checks.
export async function readUpload(asset: { id: string; storageKey: string; mimeType: string }) {
  if (!asset.storageKey.startsWith(prefix)) return objectStorage().get(asset.storageKey);
  const [row] = await prisma.$queryRaw<{ body: Uint8Array }[]>`
    SELECT body FROM artprint_private.image_reserve WHERE asset_id = ${asset.id}`;
  return row ? { bytes: row.body, contentType: asset.mimeType } : objectStorage().get(asset.storageKey.slice(prefix.length));
}
