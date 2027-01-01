import { cache } from "react";
import { prisma } from "@/src/infrastructure/database/prisma";
import { env } from "@/src/shared/env";
import { defaultStoreSettings, storeSettingsSchema } from "@/src/modules/settings/domain/store-settings";

export const getStoreSettings = cache(async () => {
  const defaults = { ...defaultStoreSettings, whatsappNumber: env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? defaultStoreSettings.whatsappNumber };
  if (env.DEMO_MODE === "true" || !env.DATABASE_URL) return defaults;
  const record = await prisma.storeConfiguration.findUnique({ where: { id: "main" } });
  return record ? storeSettingsSchema.parse(record.data) : defaults;
});
