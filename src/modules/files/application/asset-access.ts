import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { env } from "@/src/shared/env";

const cookieName = "artprint_guest_assets";
export async function guestAssetHash(create = false): Promise<string | undefined> {
  const jar = await cookies();
  let token = jar.get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    if (!create) return undefined;
    token = randomBytes(32).toString("hex");
    jar.set(cookieName, token, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 86400 });
  }
  return createHash("sha256").update(token).digest("hex");
}

export function ownsAsset(asset: { userId: string | null; guestTokenHash: string | null }, userId?: string, guestHash?: string): boolean {
  return Boolean((userId && asset.userId === userId) || (!asset.userId && guestHash && asset.guestTokenHash === guestHash));
}
