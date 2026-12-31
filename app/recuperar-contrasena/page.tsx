import { RecoveryForm } from "@/src/modules/identity/ui/recovery-form";
import { env } from "@/src/shared/env";
export const metadata={title:"Recuperar contraseña",robots:{index:false,follow:false}};
export default function Page(){return <section className="container recovery-section"><RecoveryForm configured={Boolean(env.RESEND_API_KEY&&env.PASSWORD_RESET_FROM)}/></section>;}
