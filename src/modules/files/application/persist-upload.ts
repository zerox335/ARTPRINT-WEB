import { guestAssetHash } from "@/src/modules/files/application/asset-access";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { validateUploadedImage } from "@/src/modules/files/domain/file-validation";
import { normalizeCatalogImage } from "@/src/modules/files/domain/catalog-image";
import { saveUpload } from "@/src/modules/files/infrastructure/image-reserve";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { env } from "@/src/shared/env";

import type { AuthenticatedUser } from "@/src/modules/identity/infrastructure/session";
export async function persistUpload(file: File, catalogUpload: boolean, admin: AuthenticatedUser | null) {
    const validated = catalogUpload ? await normalizeCatalogImage(file) : await validateUploadedImage(file);

    // The local demo intentionally runs without PostgreSQL. The editor renders
    // the selected file from the browser, so a validated temporary identifier is
    // enough to preview the design without persisting customer uploads.
    if (env.DEMO_MODE === "true" || !env.DATABASE_URL) {
      return NextResponse.json({
        asset: {
          id: `demo-${validated.sha256.slice(0, 24)}-${randomUUID()}`,
          url: "",
          mimeType: validated.mimeType,
          width: validated.widthPx,
          height: validated.heightPx,
        },
      }, { status: 201 });
    }

    if (process.env.VERCEL === "1" && env.STORAGE_DRIVER !== "s3") {
      return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED", message: "El almacenamiento de imágenes en línea aún no está configurado. Contacta a administración." }, { status: 503 });
    }
    const user = admin ?? await currentUser();
    const guestTokenHash = user ? undefined : await guestAssetHash(true);
    const key = `originals/${validated.sha256.slice(0, 2)}/${validated.sha256}-${randomUUID()}${validated.extension}`;
    const asset = await saveUpload({ userId: user?.id, guestTokenHash, storageKey: key, originalName: file.name.slice(0, 255), mimeType: validated.mimeType, sizeBytes: validated.sizeBytes, widthPx: validated.widthPx, heightPx: validated.heightPx, sha256: validated.sha256, status: "READY" }, validated.bytes, catalogUpload);
    return NextResponse.json({ asset: { id: asset.id, url: `/api/uploads/${asset.id}`, mimeType: asset.mimeType, width: asset.widthPx, height: asset.heightPx } }, { status: 201 });
}
