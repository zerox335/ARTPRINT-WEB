import { getStoreSettings } from "@/src/modules/settings/infrastructure/store-settings";
import { NextResponse } from "next/server";
import { catalogRepository } from "@/src/modules/catalog/infrastructure/catalog-repository";
import { metaCatalogCsv } from "@/src/modules/whatsapp/application/meta-catalog";
import { env } from "@/src/shared/env";

export const dynamic = "force-dynamic";

export async function GET() {
  // Never publish fictional stock or development URLs to commerce platforms.
  if (env.DEMO_MODE === "true" || !env.DATABASE_URL || !env.NEXT_PUBLIC_APP_URL.startsWith("https://")) return new NextResponse(null, { status: 404 });
  const [products, settings] = await Promise.all([catalogRepository.listProducts(), getStoreSettings()]);
  return new NextResponse(metaCatalogCsv(products, env.NEXT_PUBLIC_APP_URL, settings.techniqueModifiers), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'inline; filename="artprint-catalog.csv"', "Cache-Control": "public, max-age=0, s-maxage=300", "X-Content-Type-Options": "nosniff" },
  });
}
