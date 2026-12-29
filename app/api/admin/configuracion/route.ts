import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/src/infrastructure/database/prisma";
import { requireUser } from "@/src/modules/identity/infrastructure/session";
import { apiError, assertSameOrigin } from "@/src/shared/http";
import { storeSettingsSchema } from "@/src/modules/settings/domain/store-settings";

export async function PATCH(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(["ADMIN"]);
    const data = storeSettingsSchema.parse(await request.json());
    await prisma.$transaction(async (tx) => {
      await tx.storeConfiguration.upsert({ where: { id: "main" }, update: { data }, create: { id: "main", data } });
      await tx.auditLog.create({ data: { actorId: user.id, action: "STORE_SETTINGS_UPDATED", entityType: "StoreConfiguration", entityId: "main" } });
    });
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, message: "Configuración guardada" });
  } catch (error) { return apiError(error); }
}
