import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/src/infrastructure/database/prisma";
import { guestAssetHash } from "@/src/modules/files/application/asset-access";
import { persistUpload } from "@/src/modules/files/application/persist-upload";
import { UPLOAD_LIMIT, expectedPartSize, PART_BYTES, partCount } from "@/src/modules/files/domain/upload-parts";
import { UploadValidationError } from "@/src/modules/files/domain/file-validation";
import { ReserveFull } from "@/src/modules/files/infrastructure/image-reserve";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { apiError, assertSameOrigin, assertRateLimit, clientKey } from "@/src/shared/http";
import { env } from "@/src/shared/env";

export const runtime = "nodejs";
export const maxDuration = 60;
const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), name: z.string().min(1).max(255), type: z.string().max(100), size: z.number().int().min(1).max(UPLOAD_LIMIT), purpose: z.enum(["catalog","design"]) }),
  z.object({ action: z.literal("finish"), id: z.string().uuid() }),
]);
type Session = { id: string; owner: string; catalog: boolean; name: string; mime_type: string; size_bytes: number; finalizing: boolean };
const unavailable = (message = "La carga temporal venció. Intenta subir la imagen nuevamente.", status = 409) => NextResponse.json({ message }, { status });
async function identity(create = false) {
  const user = await currentUser();
  const guest = user ? undefined : await guestAssetHash(create);
  return { user, owner: user ? "user:" + user.id : guest ? "guest:" + guest : "" };
}
function authorized(session: Session, owner: string, role?: string) {
  return owner && session.owner === owner && (!session.catalog || role === "ADMIN");
}
export async function POST(request: NextRequest) {
  let claimed: string | undefined;
  try {
    assertSameOrigin(request);
    if (!env.DATABASE_URL || env.DEMO_MODE === "true") return unavailable("Esta carga está disponible en la tienda conectada.", 503);
    const input = requestSchema.parse(await request.json());
    const { user, owner } = await identity(input.action === "start");
    if (!owner) throw new Error("UNAUTHENTICATED");
    if (input.action === "start") {
      if (input.purpose === "catalog" && user?.role !== "ADMIN") throw new Error("FORBIDDEN");
      await assertRateLimit("large-upload:"+clientKey(request), 25, 60*60*1000);
      const id = randomUUID();
      const accepted = await prisma.$transaction(async tx => {
        await tx.$executeRaw`LOCK TABLE artprint_private.upload_session IN SHARE ROW EXCLUSIVE MODE`;
        await tx.$executeRaw`DELETE FROM artprint_private.upload_session WHERE expires_at < NOW()`;
        const [usage] = await tx.$queryRaw<{bytes: bigint; owned: bigint}[]>`SELECT COALESCE(SUM(size_bytes),0) AS bytes, COUNT(*) FILTER (WHERE owner=${owner}) AS owned FROM artprint_private.upload_session`;
        if (!usage || Number(usage.bytes)+input.size>96*1024*1024 || Number(usage.owned)>=3) return false;
        await tx.$executeRaw`INSERT INTO artprint_private.upload_session(id,owner,catalog,name,mime_type,size_bytes,expires_at) VALUES (${id}::uuid,${owner},${input.purpose==="catalog"},${input.name},${input.type},${input.size},NOW()+interval '20 minutes')`;
        return true;
      });
      return accepted ? NextResponse.json({ id }) : unavailable("Hay demasiadas cargas en curso. Espera unos minutos.",429);
    }
    const data = await prisma.$transaction(async tx => {
      const [session] = await tx.$queryRaw<Session[]>`SELECT * FROM artprint_private.upload_session WHERE id=${input.id}::uuid AND expires_at>NOW() FOR UPDATE`;
      if (!session || !authorized(session,owner,user?.role) || session.finalizing) return null;
      const chunks = await tx.$queryRaw<{part:number; body:Uint8Array}[]>`SELECT part,body FROM artprint_private.upload_chunk WHERE session_id=${input.id}::uuid ORDER BY part`;
      if (chunks.length !== partCount(session.size_bytes) || !chunks.every((chunk,index)=>chunk.part===index && chunk.body.byteLength===expectedPartSize(session.size_bytes,index))) return null;
      await tx.$executeRaw`UPDATE artprint_private.upload_session SET finalizing=TRUE WHERE id=${input.id}::uuid`;
      return { session, chunks };
    });
    if (!data) return unavailable();
    claimed = input.id;
    const bytes = Buffer.concat(data.chunks.map(c=>Buffer.from(c.body)));
    const file = new File([Uint8Array.from(bytes)],data.session.name,{type:data.session.mime_type});
    const response = await persistUpload(file, data.session.catalog, data.session.catalog ? user : null);
    await prisma.$executeRaw`DELETE FROM artprint_private.upload_session WHERE id=${input.id}::uuid`;
    return response;
  } catch (error) {
    if (claimed) await prisma.$executeRaw`DELETE FROM artprint_private.upload_session WHERE id=${claimed}::uuid`.catch(()=>{});
    if (error instanceof UploadValidationError) return unavailable(error.message,400);
    if (error instanceof ReserveFull) return unavailable("El respaldo de imágenes está lleno. Contacta a ArtPrint.",503);
    return apiError(error);
  }
}
export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    if (!env.DATABASE_URL || env.DEMO_MODE==="true") return unavailable(undefined,503);
    const id = z.string().uuid().parse(request.nextUrl.searchParams.get("id"));
    const part = z.coerce.number().int().min(0).max(3).parse(request.nextUrl.searchParams.get("part") ?? -1);
    const { user, owner } = await identity();
    if (!owner) throw new Error("UNAUTHENTICATED");
    if (Number(request.headers.get("content-length")) > PART_BYTES) return unavailable("Fragmento demasiado grande.",413);
    const reader = request.body?.getReader();
    if (!reader) return unavailable();
    const pieces: Uint8Array[] = [];
    let length = 0;
    while (true) { const item = await reader.read(); if (item.done) break; length+=item.value.length; if(length>PART_BYTES){await reader.cancel();return unavailable("Fragmento demasiado grande.",413);} pieces.push(item.value); }
    const body = Buffer.concat(pieces);
    const saved = await prisma.$transaction(async tx => {
      const [session] = await tx.$queryRaw<Session[]>`SELECT * FROM artprint_private.upload_session WHERE id=${id}::uuid AND expires_at>NOW() FOR UPDATE`;
      if (!session || !authorized(session,owner,user?.role) || session.finalizing || expectedPartSize(session.size_bytes,part)!==body.length || !body.length) return false;
      await tx.$executeRaw`INSERT INTO artprint_private.upload_chunk(session_id,part,body) VALUES (${id}::uuid,${part},${body}) ON CONFLICT(session_id,part) DO UPDATE SET body=EXCLUDED.body`;
      return true;
    });
    return saved ? NextResponse.json({ok:true}) : unavailable();
  } catch(error) { return apiError(error); }
}
