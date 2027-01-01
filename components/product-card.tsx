import { getStoreSettings } from "@/src/modules/settings/infrastructure/store-settings";
import { minimumCatalogPrice } from "@/src/modules/pricing/domain/catalog-price";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ProductView } from "@/src/modules/catalog/domain/catalog";
import { ProductAdminActions } from "@/components/product-admin-actions";
import { formatMoney } from "@/src/shared/money";

export async function ProductCard({ product, canEdit = false }: { product: ProductView; canEdit?: boolean }) {
  const settings = await getStoreSettings();
  return (
    <article className="product-card">
      <Link href={`/productos/${product.slug}`} className="product-image-wrap">
        {product.badge && <span className="product-badge">{product.badge}</span>}
        <Image src={product.imageUrl} alt={product.name} width={800} height={900} sizes="(max-width: 600px) 50vw, (max-width: 1000px) 33vw, 300px" className="product-image" />
        <span className="product-arrow" aria-hidden="true"><ArrowUpRight size={20} /></span>
      </Link>
      <div className="product-card-body">
        <span>{product.readyMade && product.designTheme ? product.designTheme : product.categoryName}</span>
        <Link href={`/productos/${product.slug}`}><h3>{product.name}</h3></Link>
        <div><strong>{product.id.startsWith("ap27-") && !product.variants.some(v=>v.available) ? "Aprox. desde " : "Desde "}{formatMoney(minimumCatalogPrice(product, settings.techniqueModifiers))}</strong><small>{product.readyMade ? "Diseño listo" : product.customizable ? "Personalizable" : "Sin impresión"}</small></div>
        <ProductAdminActions canEdit={canEdit} productId={product.id} productName={product.name} />
      </div>
    </article>
  );
}
