import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { ProductAdminActions } from "@/components/product-admin-actions";
import { minimumCatalogPrice, variantBasePrice } from "@/src/modules/pricing/domain/catalog-price";
import { getStoreSettings } from "@/src/modules/settings/infrastructure/store-settings";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductConfigurator } from "@/components/product-configurator";
import { catalogRepository } from "@/src/modules/catalog/infrastructure/catalog-repository";
import { env } from "@/src/shared/env";
import { formatMoney } from "@/src/shared/money";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const product = await catalogRepository.findBySlug((await params).slug);
  return product ? {
    title: product.name,
    description: product.shortDescription,
    alternates: { canonical: `/productos/${product.slug}` },
    openGraph: { title: `${product.name} | ArtPrint`, description: product.shortDescription, url: `/productos/${product.slug}`, images: [{ url: product.imageUrl, alt: product.name }], type: "website" },
    twitter: { card: "summary_large_image", title: product.name, description: product.shortDescription, images: [product.imageUrl] },
  } : {};
}

export default async function ProductPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ variant?: string | string[] }> }) {
  const product = await catalogRepository.findBySlug((await params).slug);
  if (!product) notFound();
  const { variant } = await searchParams;
  const [settings, user] = await Promise.all([getStoreSettings(), currentUser()]);
  const selected = typeof variant === "string" ? product.variants.find((item) => item.id === variant) : undefined;
  const displayPrice = selected ? variantBasePrice(product, selected, settings.techniqueModifiers) : minimumCatalogPrice(product, settings.techniqueModifiers);
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const productJsonLd = { "@context": "https://schema.org", "@type": "Product", name: product.name, image: product.gallery.map((image) => new URL(image, base).toString()), description: product.description, sku: selected?.sku ?? product.variants[0]?.sku, brand: { "@type": "Brand", name: "ArtPrint" }, offers: { "@type": "Offer", url: `${base}/productos/${product.slug}`, priceCurrency: "COP", price: displayPrice, availability: (selected ? selected.available : product.variants.some((variant) => variant.available)) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", itemCondition: "https://schema.org/NewCondition" } };
  return (
    <section className="container product-detail">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd).replaceAll("<", "\\u003c") }} />
      <ProductConfigurator initialVariantId={typeof variant === "string" ? variant : undefined} product={product} whatsappNumber={settings.whatsappNumber} appUrl={env.NEXT_PUBLIC_APP_URL}
        header={<><div className="breadcrumbs"><Link href="/">Inicio</Link><span>/</span><Link href="/catalogo">Catálogo</Link><span>/</span><span>{product.name}</span></div><p className="eyebrow">{product.categoryName}</p><h1>{product.name}</h1><ProductAdminActions canEdit={user?.role === "ADMIN"} productId={product.id} productName={product.name} />{product.categorySlug !== "textiles" && !product.id.startsWith("ap27-") && <p className="product-price">{selected ? "Precio base" : "Desde"} <strong>{formatMoney(displayPrice)}</strong> <small>COP</small></p>}<p className="product-description">{product.description}</p></>}
        details={product.highlights.length>0&&<div className="option-group"><div className="option-label"><span>Detalles</span></div><div className="option-cards">{product.highlights.map(highlight=><span className="option-card" key={highlight}>{highlight}</span>)}</div></div>}/>
    </section>
  );
}
