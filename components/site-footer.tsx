import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { whatsappContactUrl } from "@/src/modules/whatsapp/domain/contact";
import { getStoreSettings } from "@/src/modules/settings/infrastructure/store-settings";

export async function SiteFooter() {
  const whatsapp = whatsappContactUrl((await getStoreSettings()).whatsappNumber, "Hola, necesito ayuda con ArtPrint.");
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div><BrandMark /><p>Personalización y sublimación en Barrancabermeja, Santander.</p></div>
        <div><h2>Comprar</h2><Link href="/catalogo">Catálogo</Link><Link href="/catalogo?category=textiles">Textiles</Link><Link href="/catalogo?category=mugs-termos">Mugs y vasos</Link><Link href="/carcasas">Carcasas</Link></div>
        <div><h2>Ayuda</h2><Link href="/mi-cuenta">Estado de pedido</Link><Link href="/ayuda#personalizar">Cómo personalizar</Link><Link href="/ayuda#envios">Envíos y recogida</Link>{whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer">Hablar por WhatsApp</a>}<a href="https://www.instagram.com/artprintbca/" target="_blank" rel="noreferrer">Instagram @artprintbca</a></div>
        <div><h2>Confianza</h2><Link href="/ayuda#cambios">Cambios y garantías</Link><Link href="/privacidad">Privacidad</Link><Link href="/terminos">Términos de compra</Link><span>Aprobación antes de producir</span></div>
      </div>
      <div className="container footer-bottom"><span>© {new Date().getFullYear()} ArtPrint</span><span>Hecho con intención en Colombia</span></div>
    </footer>
  );
}
