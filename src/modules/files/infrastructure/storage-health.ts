import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/src/infrastructure/database/prisma";
import { objectStorage } from "./storage";
import { env } from "@/src/shared/env";
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
export async function storageHealth() {
  const usage = await prisma.$queryRaw<{catalog:boolean; bytes:bigint; files:bigint}[]>`SELECT catalog,COALESCE(SUM(octet_length(body)),0) AS bytes,COUNT(*) AS files FROM artprint_private.image_reserve GROUP BY catalog`;
  return { driver: env.STORAGE_DRIVER, configured:env.STORAGE_DRIVER==="s3"&&Boolean(env.S3_BUCKET&&env.S3_ACCESS_KEY_ID&&env.S3_SECRET_ACCESS_KEY), reserve: usage.map(r=>({catalog:r.catalog,bytes:Number(r.bytes),files:Number(r.files)})) };
}
export async function checkStorage() {
  if(env.STORAGE_DRIVER!=="s3")throw new Error("STORAGE_NOT_CONFIGURED");
  const bucket = objectStorage();
  const key = "health/"+randomUUID();
  const bytes = Buffer.from("artprint-storage-health");
  try {
    await bucket.put({key,bytes,contentType:"text/plain"});
    const result=await bucket.get(key);
    if(!result||digest(result.bytes)!==digest(bytes))throw new Error("STORAGE_CHECK_FAILED");
  } finally { await bucket.remove?.(key).catch(()=>{}); }
}
export async function migrateReserve() {
  await checkStorage();
  const bucket=objectStorage();
  // Preserve the database storageKey: it also appears in historical order snapshots.
  const rows=await prisma.$queryRaw<{asset_id:string;body:Uint8Array;storageKey:string;sha256:string;mimeType:string}[]>`SELECT r.asset_id,r.body,a."storageKey",a.sha256,a."mimeType" FROM artprint_private.image_reserve r JOIN "UploadedAsset" a ON a.id=r.asset_id ORDER BY r.asset_id LIMIT 8`;
  let migrated=0;
  for(const row of rows){
    if(!row.storageKey.startsWith("reserve/")||digest(row.body)!==row.sha256)continue;
    const key=row.storageKey.slice(8);
    await bucket.put({key,bytes:Buffer.from(row.body),contentType:row.mimeType,metadata:{sha256:row.sha256}});
    const verified=await bucket.get(key);
    if(!verified||digest(verified.bytes)!==row.sha256)continue;
    // Remove only the temporary copy after proving the durable object has identical bytes.
    migrated+=await prisma.$executeRaw`DELETE FROM artprint_private.image_reserve WHERE asset_id=${row.asset_id} AND body=${Buffer.from(row.body)}`;
  }
  return migrated;
}
