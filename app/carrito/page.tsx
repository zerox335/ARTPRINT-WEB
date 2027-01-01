import { getStoreSettings } from "@/src/modules/settings/infrastructure/store-settings";
import type { Metadata } from "next";
import { CartPage } from "@/src/modules/cart/ui/cart-page";

export const metadata: Metadata = { title: "Carrito", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function Page() { const settings = await getStoreSettings(); return <CartPage shippingSettings={settings.shipping} whatsappNumber={settings.whatsappNumber} />; }
