import Link from "next/link";
import { Pencil, Shapes } from "lucide-react";

/** The parent server page determines the role using the authenticated session. */
export function ProductAdminActions({ canEdit, productId, productName, hasMockup = true }: { canEdit: boolean; productId: string; productName: string; hasMockup?: boolean }) {
  if (!canEdit) return null;
  const href = `/admin/productos/${encodeURIComponent(productId)}`;
  return (
    <div className="product-admin-actions" aria-label="Administración del producto">
      <Link href={`${href}#editar-producto`} prefetch={false} aria-label={`Editar producto: ${productName}`}><Pencil size={15} /> Editar producto</Link>
      {hasMockup && <Link href={`${href}#editar-mockup`} prefetch={false} aria-label={`Editar mockup: ${productName}`}><Shapes size={15} /> Editar mockup</Link>}
    </div>
  );
}
