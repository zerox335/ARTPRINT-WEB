/** Accept only same-site paths, never protocol-relative or backslash URLs. */
export function authDestination(next?: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(next)) return "/mi-cuenta";
  const url = new URL(next, "https://artprint.invalid");
  if (url.origin !== "https://artprint.invalid" || url.pathname.startsWith("//") || url.pathname === "/ingresar") return "/mi-cuenta";
  return url.pathname + url.search + url.hash;
}
