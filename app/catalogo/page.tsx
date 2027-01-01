import { currentUser } from "@/src/modules/identity/infrastructure/session";
import type { Metadata } from "next";
import Link from "next/link";
import { catalogFilter } from "@/src/modules/catalog/domain/search";
import { Search } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { catalogRepository } from "@/src/modules/catalog/infrastructure/catalog-repository";

export const metadata: Metadata = {
  title: "Catálogo de productos personalizados",
  description: "Compra camisetas, mugs, termos y carcasas personalizadas. Sube tu imagen, revisa el resultado y conoce el precio antes de comprar.",
  alternates: { canonical: "/catalogo" },
};

const PAGE_SIZE = 24;

function catalogHref(filters: { category?: string; q?: string }, page: number) {
  const query = new URLSearchParams();
  if (filters.category) query.set("category", filters.category);
  if (filters.q) query.set("q", filters.q);
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return suffix ? `/catalogo?${suffix}` : "/catalogo";
}

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string; page?: string }> }) {
  const query = await searchParams;
  const filters = { category: catalogFilter(query.category, 80), q: catalogFilter(query.q) };
  const requestedPage = Number.parseInt(catalogFilter(query.page) ?? "", 10);
  const [result, categories, user] = await Promise.all([catalogRepository.listPage({ category: filters.category, query: filters.q }, Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1, PAGE_SIZE), catalogRepository.listCategories(), currentUser()]);
  const { products: visibleProducts, total, pageCount, page: currentPage } = result;
  const pageNumbers = [...new Set([1, currentPage-1, currentPage, currentPage+1, pageCount])].filter(p=>p>=1&&p<=pageCount).sort((a,b)=>a-b);
  return (
    <>
      <section className="page-hero container"><div className="page-hero-grid"><div><p className="eyebrow">Catálogo</p><h1>Elige tu próximo lienzo</h1></div><p>Elige tu modelo y prueba tu diseño. Para productos por encargo, confirma el valor y la disponibilidad por WhatsApp.</p></div></section>
      <section className="container">
        <div className="catalog-toolbar">
          <div className="category-pills"><Link className={!filters.category ? "category-pill active" : "category-pill"} href="/catalogo">Todos</Link>{categories.map((category) => <Link className={filters.category === category.slug ? "category-pill active" : "category-pill"} href={category.slug === "carcasas" && !filters.q ? "/carcasas" : catalogHref({category:category.slug,q:filters.q},1)} key={category.id}>{category.name}</Link>)}</div>
          <form className="catalog-search" action="/catalogo"><Search size={17} aria-hidden="true" /><label className="sr-only" htmlFor="catalog-search">Buscar productos</label><input id="catalog-search" name="q" maxLength={100} defaultValue={filters.q} placeholder="Buscar producto…" />{filters.category && <input type="hidden" name="category" value={filters.category} />}<button type="submit" className="catalog-search-button">Buscar</button></form>
        </div>
        {filters.category==="mugs-termos" && <nav aria-label="Tipo de bebida" className="category-pills">{["Mugs","Termos","Vaso","Copa"].map(q=><Link key={q} className={filters.q===q?"category-pill active":"category-pill"} href={catalogHref({category:filters.category,q},1)}>{q}</Link>)}</nav>}
        <p className="catalog-count">{total} {total === 1 ? "producto" : "productos"}</p>
        {visibleProducts.length ? <><div className="catalog-grid">{visibleProducts.map((product) => <ProductCard key={product.id} product={product} canEdit={user?.role === "ADMIN"} />)}</div>{pageCount > 1 && <nav className="catalog-pagination" aria-label="Páginas del catálogo">{currentPage === 1 ? <span className="disabled">Anterior</span> : <Link href={catalogHref(filters, currentPage - 1)} prefetch={false}>Anterior</Link>}{pageNumbers.map((page) => <Link aria-current={page === currentPage ? "page" : undefined} className={page === currentPage ? "active" : ""} href={catalogHref(filters, page)} key={page} prefetch={false}>{page}</Link>)}{currentPage === pageCount ? <span className="disabled">Siguiente</span> : <Link href={catalogHref(filters, currentPage + 1)} prefetch={false}>Siguiente</Link>}</nav>}</> : <div className="empty-state"><span>SIN RESULTADOS</span><h2>No encontramos esa idea</h2><p>Prueba otra búsqueda o explora todas las categorías.</p><Link className="button button-primary" href="/catalogo">Limpiar filtros</Link></div>}
      </section>
    </>
  );
}
