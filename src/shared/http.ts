import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { createHash } from "node:crypto";
import { prisma } from "@/src/infrastructure/database/prisma";
import { env } from "@/src/shared/env";

export function apiError(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return NextResponse.json({ error: "VALIDATION_ERROR", message: "Revisa los datos enviados", issues: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })) }, { status: 400 });
  }
  if (error instanceof Error && error.message === "NEQUI_NOT_CONFIGURED") return NextResponse.json({ error: "NEQUI_NOT_CONFIGURED", message: "El pago por Nequi no está configurado. Contacta con ArtPrint." }, { status: 503 });
  if (error instanceof Error && error.message === "UNAUTHENTICATED") return NextResponse.json({ error: "UNAUTHENTICATED", message: "Inicia sesión para continuar" }, { status: 401 });
  if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "FORBIDDEN", message: "No tienes permiso para realizar esta acción" }, { status: 403 });
  if (error instanceof Error && error.message === "EXISTING_ORDER_TOTAL") return NextResponse.json({ error: "EXISTING_ORDER_TOTAL", message: "Ya existe un pedido con otro total. Revisa tus pedidos antes de iniciar otro pago." }, { status: 409 });
  if (error instanceof Error && error.message === "ORDER_CANCELLED") return NextResponse.json({ error: "ORDER_CANCELLED", message: "El intento anterior fue cancelado. Vuelve a intentar el pago." }, { status: 409 });
  if (error instanceof Error && error.message === "OUT_OF_STOCK") return NextResponse.json({ error: "OUT_OF_STOCK", message: "No hay suficientes unidades disponibles. Actualiza tu carrito." }, { status: 409 });
  if (error instanceof Error && error.message === "INVALID_ASSET") return NextResponse.json({ error: "INVALID_ASSET", message: "Vuelve a cargar tus imágenes de personalización." }, { status: 400 });
  if (error instanceof Error && error.message === "INVALID_DESIGN") return NextResponse.json({ error: "INVALID_DESIGN", message: "Revisa las áreas y la técnica de tu diseño antes de comprar." }, { status: 400 });
  if (error instanceof Error && error.message === "RATE_LIMITED") return NextResponse.json({ error: "RATE_LIMITED", message: "Demasiadas solicitudes. Espera un momento e inténtalo de nuevo" }, { status: 429 });
  console.error("Unhandled API error", error instanceof Error ? { name: error.name, message: error.message } : { error: "unknown" });
  return NextResponse.json({ error: "INTERNAL_ERROR", message: "No pudimos completar la solicitud" }, { status: 500 });
}

export function assertSameOrigin(request: NextRequest): void {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const allowed = new Set([new URL(env.NEXT_PUBLIC_APP_URL).origin]);
  if (process.env.VERCEL === "1") {
    for (const host of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) {
      if (host && /^[a-z0-9.-]+\.vercel\.app$/i.test(host)) allowed.add(`https://${host}`);
    }
  }
  if (!allowed.has(origin) || origin !== request.nextUrl.origin) throw new Error("FORBIDDEN");
}

const rateBuckets = new Map<string, { hits: number; resetAt: number }>();

export async function assertRateLimit(key: string, limit: number, windowMs: number): Promise<void> {
  if (process.env.NODE_ENV !== "test" && env.DEMO_MODE !== "true" && env.DATABASE_URL) {
    const hash = createHash("sha256").update(key).digest("hex");
    const [row] = await prisma.$queryRaw<{hits: number}[]>`INSERT INTO artprint_private.rate_limit(key,hits,reset_at) VALUES (${hash},1,NOW()+${windowMs} * interval '1 millisecond') ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN rate_limit.reset_at <= NOW() THEN 1 ELSE rate_limit.hits+1 END, reset_at=CASE WHEN rate_limit.reset_at <= NOW() THEN EXCLUDED.reset_at ELSE rate_limit.reset_at END RETURNING hits`;
    if (!row || row.hits > limit) throw new Error("RATE_LIMITED");
    return;
  }
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { hits: 1, resetAt: now + windowMs });
    return;
  }
  bucket.hits += 1;
  if (bucket.hits > limit) throw new Error("RATE_LIMITED");
}

export function clientKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded ?? request.headers.get("x-real-ip") ?? "local";
}
