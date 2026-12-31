import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/src/infrastructure/database/prisma";
import { createResetToken, tokenDigest } from "@/src/modules/identity/domain/password-reset";
import { apiError, assertRateLimit, assertSameOrigin, clientKey } from "@/src/shared/http";
import { env } from "@/src/shared/env";

export async function POST(request:NextRequest) {
  try{
    assertSameOrigin(request);
    const {email}=z.object({email:z.string().trim().toLowerCase().email().max(200)}).parse(await request.json());
    await assertRateLimit("recover-ip:"+clientKey(request),5,15*60*1000);
    await assertRateLimit("recover-email:"+email,3,60*60*1000);
    if(!env.RESEND_API_KEY||!env.PASSWORD_RESET_FROM)return NextResponse.json({message:"La recuperación por correo aún no está disponible. Contacta con ArtPrint."},{status:503});
    const user=await prisma.user.findUnique({where:{email},select:{id:true,email:true,active:true}});
    if(user?.active){
      const token=createResetToken();const digest=tokenDigest(token);
      // Keep only hashes; email contains a single-use, short-lived link.
      await prisma.$transaction(async tx=>{
        await tx.$executeRaw`DELETE FROM artprint_private.password_reset WHERE user_id=${user.id} OR expires_at<NOW()`;
        await tx.$executeRaw`INSERT INTO artprint_private.password_reset(token_hash,user_id,expires_at) VALUES(${digest},${user.id},NOW()+interval '30 minutes')`;
      });
      const url=new URL("/restablecer-contrasena",env.NEXT_PUBLIC_APP_URL);url.hash=token;
      try{
        const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify({from:env.PASSWORD_RESET_FROM,to:[user.email],subject:"Restablece tu contraseña de ArtPrint",text:`Solicitaste recuperar tu contraseña. Abre este enlace en los próximos 30 minutos: ${url}\nSi no lo solicitaste, ignora este mensaje. Nunca compartas el enlace.`}),signal:AbortSignal.timeout(8000)});
        if(!response.ok)throw new Error("EMAIL_NOT_SENT");
      } catch {
        await prisma.$executeRaw`DELETE FROM artprint_private.password_reset WHERE token_hash=${digest}`;
        console.warn("PASSWORD_RESET_EMAIL_UNAVAILABLE");
      }
    }
    // Identical response for existing and unknown addresses.
    return NextResponse.json({message:"Si el correo pertenece a una cuenta habilitada, recibirás un enlace. Revisa también correo no deseado."});
  }catch(error){return apiError(error);}
}
