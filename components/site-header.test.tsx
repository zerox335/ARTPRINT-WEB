import { renderToStaticMarkup } from "react-dom/server";
import { SiteHeader } from "./site-header";
vi.mock("@/src/modules/cart/ui/cart-provider", () => ({ useCart: () => ({ itemCount: 0 }) }));

describe("session-aware header", () => {
  it("shows a login link to a visitor", () => {
    const html = renderToStaticMarkup(<SiteHeader user={null} />);
    expect(html).toContain('href="/ingresar"');
    expect(html).not.toContain('href="/admin"');
  });
  it("shows the name, administrative menu and explicit logout for an admin", () => {
    const html = renderToStaticMarkup(<SiteHeader user={{ name: "Diego Grimaldos", role: "ADMIN" }} />);
    expect(html).toContain("Diego");
    expect(html).toContain('href="/admin"');
    expect(html).toContain("Cerrar sesión");
    expect(html).not.toContain('href="/ingresar"');
  });
  it("does not show admin navigation to a customer", () => {
    const html = renderToStaticMarkup(<SiteHeader user={{ name: "Ana", role: "CUSTOMER" }} />);
    expect(html).toContain("Ana");
    expect(html).not.toContain('href="/admin"');
  });
});
