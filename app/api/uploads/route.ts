import { persistUpload } from "@/src/modules/files/application/persist-upload";
import { NextResponse, type NextRequest } from "next/server";
import { UploadValidationError } from "@/src/modules/files/domain/file-validation";
import { ReserveFull } from "@/src/modules/files/infrastructure/image-reserve";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { env } from "@/src/shared/env";
import { apiError, assertRateLimit, assertSameOrigin, clientKey } from "@/src/shared/http";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await assertRateLimit(`upload:${clientKey(request)}`, env.DEMO_MODE === "true" || !env.DATABASE_URL ? 200 : 60, 60 * 60 * 1000);
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "FILE_REQUIRED", message: "Selecciona una imagen" }, { status: 400 });
    const catalogUpload = form.get("purpose") === "catalog";
    const admin = catalogUpload ? await currentUser() : null;
    if (catalogUpload && !admin) throw new Error("UNAUTHENTICATED");
    if (catalogUpload && admin?.role !== "ADMIN") throw new Error("FORBIDDEN");
    return await persistUpload(file, catalogUpload, admin);
  } catch (error) {
    if (error instanceof ReserveFull) return NextResponse.json({ error: "RESERVE_FULL", message: "El almacenamiento de respaldo está lleno. Contacta con ArtPrint para enviar tu imagen por WhatsApp." }, { status: 503 });
    if (error instanceof UploadValidationError) return NextResponse.json({ error: "INVALID_IMAGE", message: error.message }, { status: 400 });
    return apiError(error);
  }
}
