import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { SystemControls } from "@/src/modules/admin/ui/system-controls";
import { env } from "@/src/shared/env";
export const metadata={title:"Estado del sistema",robots:{index:false,follow:false}};
export default async function SystemPage(){
  const user=await currentUser();if(user?.role!=="ADMIN")redirect("/ingresar?next=/admin/sistema");
  return <section className="container admin-page"><div className="admin-top"><div><h1>Estado del sistema</h1><p>Almacenamiento y reservas de pedidos, sin exponer claves.</p></div><Link className="button button-secondary" href="/admin">Volver al panel</Link></div><SystemControls cronConfigured={Boolean(env.CRON_SECRET)} resetConfigured={Boolean(env.RESEND_API_KEY&&env.PASSWORD_RESET_FROM)}/></section>;
}
