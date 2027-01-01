import { getStoreSettings } from "@/src/modules/settings/infrastructure/store-settings";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { ProductAdminActions } from "@/components/product-admin-actions";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductCustomizer } from "@/src/modules/customization/ui/product-customizer";
import { catalogRepository } from "@/src/modules/catalog/infrastructure/catalog-repository";
import { env } from "@/src/shared/env";

export const metadata: Metadata = { title: "Personalizador", robots: { index: false, follow: false } };

export default async function CustomizePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ variant?: string; quantity?: string; edit?: string }> }) {
  const [route, query] = await Promise.all([params, searchParams]);
  const [product, user, settings] = await Promise.all([catalogRepository.findBySlug(route.slug), currentUser(), getStoreSettings()]);
  if (!product || !product.customizable) notFound();
  return <>{user?.role === "ADMIN" && <div className="container product-admin-toolbar"><ProductAdminActions canEdit productId={product.id} productName={product.name} /></div>}<ProductCustomizer whatsappNumber={settings.whatsappNumber} product={product} initialVariantId={query.variant} initialQuantity={query.quantity ? Number(query.quantity) : undefined} editLineId={query.edit} previewOnly={env.DEMO_MODE === "true" || !env.DATABASE_URL} /></>;
}
