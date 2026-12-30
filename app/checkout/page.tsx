import { getStoreSettings } from "@/src/modules/settings/infrastructure/store-settings";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckoutForm } from "@/src/modules/checkout/ui/checkout-form";
import { assertProductionEnv } from "@/src/shared/env";
export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function Page() {
  const settings = await getStoreSettings();
  const manualNequi = Boolean(settings.nequiNumber);
  try { assertProductionEnv(manualNequi ? "nequi" : undefined); } catch {
    return <section className="container empty-state"><h1>Pagos en línea aún no disponibles</h1><p>Regresa al carrito para consultar tu selección por WhatsApp cuando el número esté configurado.</p><Link href="/carrito" className="button button-gradient">Volver al carrito</Link></section>;
  }
  return <CheckoutForm shippingSettings={settings.shipping} manualNequi={manualNequi} />;
}
