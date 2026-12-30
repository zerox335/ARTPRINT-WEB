import { authDestination } from "./auth-redirect";

describe("safe authenticated navigation", () => {
  it("preserves a same-site route and parameters", () => {
    expect(authDestination("/carcasas?brand=Apple#productos")).toBe("/carcasas?brand=Apple#productos");
  });
  it.each(["https://example.com", "//example.com", "/\\example.com", "/x/..//example.com", "/ingresar?next=/admin", null])("rejects unsafe destination %s", value => {
    expect(authDestination(value)).toBe("/mi-cuenta");
  });
});
