import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
export const resetPasswordSchema=z.string().min(10).max(72).regex(/[a-z]/,"Incluye una minúscula").regex(/[A-Z]/,"Incluye una mayúscula").regex(/\d/,"Incluye un número").refine(password=>Buffer.byteLength(password,"utf8")<=72,"La contraseña supera 72 bytes.");
export const resetTokenSchema=z.string().regex(/^[a-f0-9]{64}$/);
export const tokenDigest=(token:string)=>createHash("sha256").update(token).digest("hex");
export const createResetToken=()=>randomBytes(32).toString("hex");
