import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { getStoreSettings } from "@/src/modules/settings/infrastructure/store-settings";
import { SettingsForm } from "@/src/modules/settings/ui/settings-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Configuración comercial", robots: { index: false, follow: false } };
export default async function SettingsPage() {
  const user = await currentUser();
  if (!user) redirect("/ingresar?next=/admin/configuracion");
  if (user.role !== "ADMIN") redirect("/mi-cuenta");
  const settings = await getStoreSettings();
  return <section className="container admin-page"><div className="admin-top"><div><h1>Configuración comercial</h1><p>Modifica tarifas generales sin editar el código. Los precios base y existencias se editan por producto.</p></div><Link className="button button-secondary" href="/admin">Volver al panel</Link></div><div className="admin-nav"><Link href="/admin">Resumen</Link><Link href="/admin/productos">Productos</Link><Link href="/admin/whatsapp">WhatsApp</Link><Link className="active" href="/admin/configuracion">Configuración</Link></div><SettingsForm initial={settings} /></section>;
}
