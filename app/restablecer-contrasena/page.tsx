import { RecoveryForm } from "@/src/modules/identity/ui/recovery-form";
export const metadata={title:"Restablecer contraseña",robots:{index:false,follow:false},referrer:"no-referrer" as const};
export default function Page(){return <section className="container recovery-section"><RecoveryForm reset/></section>;}
