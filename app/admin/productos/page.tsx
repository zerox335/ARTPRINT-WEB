import { phoneCaseCatalogReferences } from "@/src/modules/catalog/infrastructure/demo-cases";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ArrowLeft, Boxes, ExternalLink, Pencil } from "lucide-react";
import { prisma } from "@/src/infrastructure/database/prisma";
import { CatalogProductBuilder } from "@/src/modules/admin/ui/catalog-product-builder";
import { CategoryCreator } from "@/src/modules/admin/ui/category-creator";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { formatMoney } from "@/src/shared/money";

export const metadata: Metadata = { title: "Productos · Administración", robots: { index: false, follow: false } };

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; categoria?: string; pagina?: string; referencia?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/ingresar?next=/admin/productos");
  if (user.role !== "ADMIN") redirect("/admin");
  const { q: rawQuery, categoria, pagina, referencia } = await searchParams;
  const reference = phoneCaseCatalogReferences.find(item => item.slug === referencia);
  if (reference) {
    const existing = await prisma.product.findUnique({ where: { slug: `carcasa-${reference.slug}` }, select: { id: true } });
    if (existing) redirect(`/admin/productos/${existing.id}#editar-mockup`);
    const categories = await prisma.category.findMany({ where: { active: true }, orderBy: { position: "asc" }, select: { id: true, name: true } });
    return <section className="container admin-page"><Link className="back-link" href="/carcasas"><ArrowLeft size={16} /> Volver a carcasas</Link><div className="admin-top"><div><h1>Configurar carcasa {reference.model}</h1><p>Completa la foto, precio y mockup de esta referencia.</p></div></div><div id="nuevo-producto"><CatalogProductBuilder key={reference.slug} categories={categories} reference={reference} /></div></section>;
  }
  const query = rawQuery?.trim().slice(0, 100) ?? "";
  const page = Math.min(1000, Math.max(1, Number.parseInt(pagina ?? "1", 10) || 1));
  const where = { ...(categoria ? { categoryId: categoria } : {}), ...(query ? { OR: [{ name: { contains: query, mode: "insensitive" as const } }, { slug: { contains: query, mode: "insensitive" as const } }, { variants: { some: { sku: { contains: query, mode: "insensitive" as const } } } }] } : {}) };
  const [drafts, products, categories, totalProducts] = await Promise.all([
    prisma.product.findMany({
      where: { id: { in: ["camiseta","llavero","carcasa","mug","termo","cojin"].map(code => "ap-base-" + code) }, status: "DRAFT" },
      select: { id: true, name: true, images: { orderBy: { position: "asc" }, take: 1, select: { url: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.product.findMany({ where, skip: (page-1)*30, orderBy: [{ status: "asc" }, { name: "asc" }], take: 30, include: { category: true, _count: { select: { variants: true, images: true, mockups: true } } } }),
    prisma.category.findMany({ where: { active: true }, orderBy: { position: "asc" }, select: { id: true, name: true } }),
    prisma.product.count({where}),
  ]);

  return (
    <section className="container admin-page">
      <Link className="back-link" href="/admin"><ArrowLeft size={16} /> Volver al dashboard</Link>
      <div className="admin-top"><div><p className="eyebrow">Gestor de catálogo</p><h1>Productos y mockups</h1><p>Organiza tu catálogo por categoría y configura la foto y el mockup.</p></div><a className="button button-gradient" href="#nuevo-producto">+ Nuevo producto</a></div>
      {drafts.length > 0 && <section id="plantillas" className="admin-table-card" style={{ padding: 20, marginBottom: 24 }}>
        <h2>Plantillas de sublimación</h2>
        <p style={{ margin: "6px 0 18px" }}>Borradores privados. Revisa las medidas, el precio y las existencias antes de publicar.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(135px, 100%), 1fr))", gap: 16 }}>
          {drafts.map(draft => <Link key={draft.id} href={"/admin/productos/" + draft.id} prefetch={false}
            style={{ display: "grid", gap: 8, alignContent: "start", fontSize: 14 }}>
            {draft.images[0] && <Image unoptimized src={draft.images[0].url} width={508} height={508} alt=""
              style={{ width: "100%", height: "auto", aspectRatio: "1", objectFit: "cover", borderRadius: 12 }} />}
            <strong>{draft.name}</strong>
            <span className="admin-table-link"><Pencil size={13} /> Editar plantilla</span>
          </Link>)}
        </div>
      </section>}
      <div className="admin-table-card">
        <div className="admin-table-head"><div><h2>Catálogo actual</h2><p>{totalProducts} productos · Página {page}</p></div><Boxes size={22} /></div>
        <form className="admin-catalog-search" action="/admin/productos"><label htmlFor="admin-product-search">Buscar modelo, referencia o SKU</label><div><input id="admin-product-search" name="q" defaultValue={query} placeholder="Ej. Samsung A55, iPhone 13…" /><select name="categoria" aria-label="Filtrar categoría" defaultValue={categoria??""}><option value="">Todas las categorías</option>{categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select><button className="button button-secondary">Buscar</button>{(query||categoria) && <Link href="/admin/productos">Limpiar</Link>}</div></form>
        <div className="admin-table-wrap"><table><thead><tr><th>Producto</th><th>Categoría</th><th>Precio</th><th>Contenido</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{products.map((product) => { const metadata = product.metadata && typeof product.metadata === "object" && !Array.isArray(product.metadata) ? product.metadata as Record<string, unknown> : {}; const isCaseReference = product.status === "DRAFT" && metadata.mockupStatus === "REFERENCE_ONLY"; return <tr key={product.id}><td><strong>{product.name}</strong><small>{product.slug}</small></td><td>{product.category.name}</td><td>{formatMoney(product.basePrice)}</td><td>{product._count.variants} var. · {product._count.images} fotos · {product._count.mockups} mockups</td><td><span className={`status-chip status-${product.status.toLocaleLowerCase()}`}>{isCaseReference ? "SIN VISTAS" : product.status}</span></td><td><div className="admin-table-actions"><Link className="admin-table-link" href={`/admin/productos/${product.id}`}><Pencil size={13} /> Editar producto</Link>{product.status === "ACTIVE" && <Link className="admin-table-link" href={`/productos/${product.slug}`} target="_blank">Ver <ExternalLink size={13} /></Link>}</div></td></tr>; })}</tbody></table></div>
        <div className="catalog-pagination">{page>1&&<Link href={`/admin/productos?${new URLSearchParams({q:query,categoria:categoria??"",pagina:String(page-1)})}`}>← Anterior</Link>}{page*30<totalProducts&&<Link href={`/admin/productos?${new URLSearchParams({q:query,categoria:categoria??"",pagina:String(page+1)})}`}>Siguiente →</Link>}</div>
      </div>
      <div className="admin-builder-shell" id="nuevo-producto"><CategoryCreator /><CatalogProductBuilder categories={categories} /></div>
    </section>
  );
}
