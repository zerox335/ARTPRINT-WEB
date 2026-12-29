import { MessageCircle } from "lucide-react";
import { whatsappContactUrl } from "@/src/modules/whatsapp/domain/contact";
import { env } from "@/src/shared/env";

export function WhatsAppLink({ orderNumber }: { orderNumber?: string }) {
  const message = orderNumber ? `Hola, quiero consultar mi pedido #${orderNumber}.` : "Hola, quiero ayuda para personalizar un producto.";
  const url = whatsappContactUrl(env.NEXT_PUBLIC_WHATSAPP_NUMBER, message);
  if (!url) return null;
  return (
    <a className="whatsapp-link" href={url} target="_blank" rel="noreferrer" aria-label="Contactar por WhatsApp">
      <MessageCircle size={23} /><span>¿Te ayudamos?</span>
    </a>
  );
}
