import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/src/infrastructure/database/prisma";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { customizationSpecSchema } from "@/src/modules/customization/domain/customization";
import { buildOrderDesignViews, designStatus, isProductionRole, record, stringValue } from "@/src/modules/admin/domain/order-designs";
import { OrderDesignFiles } from "@/src/modules/admin/ui/order-design-files";

export const metadata:Metadata={title:"Diseño del pedido · ArtPrint",robots:{index:false,follow:false}};
export default async function OrderDesignPage({params}:{params:Promise<{id:string}>}) {
  const user=await currentUser();
  if(!user)redirect("/ingresar?next=/admin/disenos");
  if(!isProductionRole(user.role))redirect("/admin");
  const {id}=await params;
  const item=await prisma.orderItem.findUnique({where:{id},include:{order:{select:{number:true,status:true,createdAt:true,customerSnapshot:true,user:{select:{name:true}}}},product:{select:{name:true,category:{select:{name:true,slug:true}}}},variant:{select:{name:true}}}});
  if(!item)notFound();
  const product=record(item.productSnapshot),variant=record(item.variantSnapshot),customer=record(item.order.customerSnapshot);
  const parsed=customizationSpecSchema.safeParse(item.customizationSnapshot);
  const assetIds=parsed.success?[...new Set(parsed.data.elements.flatMap(e=>e.type==="IMAGE"?[e.assetId]:[]))]:[];
  const assets=assetIds.length?await prisma.uploadedAsset.findMany({where:{id:{in:assetIds},status:"READY"},select:{id:true,originalName:true,mimeType:true,sizeBytes:true,widthPx:true,heightPx:true,storageKey:true}}):[];
  const canonical=parsed.success?new Map(parsed.data.elements.flatMap(e=>e.type==="IMAGE"?[[e.assetId,e.originalStorageKey] as const]:[])):new Map<string,string>();
  const views=parsed.success?buildOrderDesignViews(item.productSnapshot,parsed.data,assets.filter(a=>canonical.get(a.id)===a.storageKey).map(({storageKey,...asset})=>{void storageKey;return asset;})):[];
  const categoryName=stringValue(product.categoryName,item.product.category.name);
  const productName=stringValue(product.name,item.product.name);
  const color=stringValue(variant.colorHex);
  const variantName=stringValue(variant.name,item.variant.name);
  const metadata=[["Categoría",categoryName],["Cliente",stringValue(customer.name,item.order.user?.name??"Cliente")],["Variante",variantName],["Color",stringValue(variant.color,"Sin especificar")],["Talla / capacidad",stringValue(variant.size,"—")],["Material",stringValue(variant.material,"—")],["Técnica",stringValue(product.technique,stringValue(variant.technique,"—"))],["Cantidad",String(item.quantity)],["SKU",item.skuSnapshot]];
  return <section className="container admin-page"><div className="admin-top"><div><Link className="back-link" href="/admin/disenos">← Diseños de clientes</Link><span className="eyebrow">{item.order.number}</span><h1>{productName}</h1><p>Diseño que el cliente entregó al hacer el pedido.</p></div><span className="status-chip">{designStatus(item.order.status)}</span></div>
    <div className="design-order-details">{metadata.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    {parsed.success?<><div className="design-note"><strong>Indicaciones del cliente</strong><p>{parsed.data.instructions||"El cliente no dejó indicaciones adicionales."}</p></div>{["PENDING_PAYMENT","CANCELLED"].includes(item.order.status)&&<p className="inline-alert">El pedido no está listo para producción. Verifica el pago y la aprobación del diseño antes de imprimir.</p>}
    <OrderDesignFiles itemId={item.id} orderNumber={item.order.number} productName={productName} categoryName={categoryName} variantName={variantName} quantity={item.quantity} instructions={parsed.data.instructions} views={views} previewProduct={{categorySlug:stringValue(product.categorySlug,item.product.category.slug),imageUrl:stringValue(product.imageUrl,"/products/camiseta.svg")}} variantColor={/^#[a-fA-F0-9]{6}$/.test(color)?color:undefined}/></>:<p className="inline-alert">Este pedido no tiene un diseño compatible guardado. No es posible reconstruirlo automáticamente.</p>}
  </section>;
}
