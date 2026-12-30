import { renderToStaticMarkup } from "react-dom/server";
import { ProductAdminActions } from "./product-admin-actions";

describe("catalog admin actions", () => {
  it("does not render administrative URLs for visitors or non-administrators", () => {
    expect(renderToStaticMarkup(<ProductAdminActions canEdit={false} productId="product-1" productName="Carcasa" />)).toBe("");
  });
  it("links directly to the matching product and mockup sections", () => {
    const markup = renderToStaticMarkup(<ProductAdminActions canEdit productId="product-1" productName="Carcasa" />);
    expect(markup).toContain('/admin/productos/product-1#editar-producto');
    expect(markup).toContain('/admin/productos/product-1#editar-mockup');
  });
});
