import { NextResponse,type NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/infrastructure/database/prisma";
import { resetPasswordSchema, resetTokenSchema, tokenDigest } from "@/src/modules/identity/domain/password-reset";
import { hashPassword } from "@/src/modules/identity/infrastructure/session";
import { apiError, assertRateLimit, assertSameOrigin, clientKey } from "@/src/shared/http";
export async function POST(request:NextRequest){
  try{
    assertSameOrigin(request);
    await assertRateLimit("reset:"+clientKey(request),10,15*60*1000);
    const input=z.object({token:resetTokenSchema,password:resetPasswordSchema}).parse(await request.json());
    const hash=tokenDigest(input.token);
    const passwordHash=await hashPassword(input.password);
    const ok=await prisma.$transaction(async tx=>{
      const [row]=await tx.$queryRaw<{user_id:string}[]>`DELETE FROM artprint_private.password_reset WHERE token_hash=${hash} AND expires_at>NOW() RETURNING user_id`;
      if(!row)return false;
      const changed=await tx.user.updateMany({where:{id:row.user_id,active:true},data:{passwordHash}});
      if(!changed.count)return false;
      await tx.$executeRaw`DELETE FROM artprint_private.password_reset WHERE user_id=${row.user_id}`;
      await tx.session.deleteMany({where:{userId:row.user_id}});
      return true;
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    return ok ? NextResponse.json({message:"Contraseña actualizada. Ingresa de nuevo."}) : NextResponse.json({message:"El enlace venció o ya fue utilizado. Solicita otro."},{status:400});
  }catch(error){return apiError(error);}
}
