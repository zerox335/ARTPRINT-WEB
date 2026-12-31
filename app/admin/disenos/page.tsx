import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Image as ImageIcon, ArrowRight } from "lucide-react";
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/infrastructure/database/prisma";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { customizationSpecSchema } from "@/src/modules/customization/domain/customization";
import { buildOrderDesignViews, designStatus, isProductionRole, record, stringValue } from "@/src/modules/admin/domain/order-designs";

export const metadata: Metadata = { title: "Diseños de clientes · ArtPrint", robots: { index: false, follow: false } };
const pageSize = 15;
export default async function CustomerDesignsPage({searchParams}:{searchParams:Promise<{pedido?:string;categoria?:string;pagina?:string}>}) {
  const user=await currentUser();
  if(!user) redirect("/ingresar?next=/admin/disenos");
  if(!isProductionRole(user.role)) redirect("/admin");
  const query=await searchParams;
  const order=typeof query.pedido==="string"?query.pedido.trim().slice(0,60):"";
  const category=typeof query.categoria==="string"?query.categoria.slice(0,120):"";
  const requestedPage=Math.max(1,Math.min(10000,Math.floor(Number(query.pagina)||1)));
  const where:Prisma.OrderItemWhereInput={customizationSnapshot:{not:Prisma.AnyNull},...(order?{order:{number:{contains:order,mode:"insensitive"}}}:{}),...(category?{product:{categoryId:category}}:{})};
  const [categories,count]=await Promise.all([prisma.category.findMany({orderBy:{position:"asc"},select:{id:true,name:true}}),prisma.orderItem.count({where})]);
  const pages=Math.max(1,Math.ceil(count/pageSize)),page=Math.min(requestedPage,pages);
  const items=await prisma.orderItem.findMany({where,skip:(page-1)*pageSize,take:pageSize,orderBy:[{order:{createdAt:"desc"}},{id:"desc"}],select:{id:true,productSnapshot:true,variantSnapshot:true,customizationSnapshot:true,skuSnapshot:true,quantity:true,order:{select:{number:true,status:true,createdAt:true,customerSnapshot:true,user:{select:{name:true}}}},product:{select:{name:true,category:{select:{id:true,name:true}}}}}});
  const grouped=new Map<string,typeof items>();
  for(const item of items){const key=item.product.category.name;const group=grouped.get(key)??[];group.push(item);grouped.set(key,group);}
  const pageUrl=(number:number)=>"/admin/disenos?"+new URLSearchParams({...(order?{pedido:order}:{}),...(category?{categoria:category}:{}),pagina:String(number)});
  return <section className="container admin-page"><div className="admin-top"><div><Link className="back-link" href="/admin">← Administración</Link><h1>Diseños de clientes</h1><p>Consulta los pedidos personalizados, sus vistas y los archivos de producción.</p></div></div>
    <div className="admin-table-card"><form className="admin-catalog-search" action="/admin/disenos"><label htmlFor="production-category">Categoría</label><div><select id="production-category" name="categoria" defaultValue={category}><option value="">Todas las categorías</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><input name="pedido" aria-label="Número de pedido" placeholder="Pedido AP-…" defaultValue={order}/><button className="button button-secondary">Buscar</button>{(order||category)&&<Link href="/admin/disenos">Limpiar</Link>}</div></form>
    <div className="admin-table-head"><h2>{count} productos personalizados</h2><span>Página {page} de {pages}</span></div>
    {items.length===0?<div className="design-empty"><ImageIcon size={32}/><h3>Todavía no hay diseños para estos filtros</h3><p>Cuando un cliente termine un pedido con su imagen o texto, aparecerá aquí, incluso si el pago está pendiente.</p></div>:[...grouped].map(([name,entries])=><section key={name} className="design-category"><h3>{name}</h3><div className="design-order-list">{entries.map(item=>{
      const product=record(item.productSnapshot),variant=record(item.variantSnapshot),customer=record(item.order.customerSnapshot);
      const spec=customizationSpecSchema.safeParse(item.customizationSnapshot);
      const views=spec.success?buildOrderDesignViews(item.productSnapshot,spec.data):[];
      return <article className="design-order" key={item.id}><div><span className="eyebrow">{item.order.number}</span><h4>{stringValue(product.name,item.product.name)}</h4><p>{stringValue(variant.name,item.skuSnapshot)} · {item.quantity} unidad(es)</p><small>{stringValue(customer.name,item.order.user?.name??"Cliente")} · {new Intl.DateTimeFormat("es-CO",{dateStyle:"medium",timeZone:"America/Bogota"}).format(item.order.createdAt)}</small></div><div className="design-order-meta"><span className="status-chip">{designStatus(item.order.status)}</span><small>{views.length? `${views.length} vista(s) · ${views.reduce((n,v)=>n+v.files.length,0)} imagen(es)`:"Diseño sin datos de vista"}</small><Link className="button button-secondary" href={`/admin/disenos/${item.id}`}>Ver diseño y archivos <ArrowRight size={16}/></Link></div></article>;
    })}</div></section>)}
    {pages>1&&<div className="catalog-pagination">{page>1&&<Link className="button button-secondary" href={pageUrl(page-1)}>Anterior</Link>}<span>Página {page} de {pages}</span>{page<pages&&<Link className="button button-secondary" href={pageUrl(page+1)}>Siguiente</Link>}</div>}</div>
  </section>;
}
