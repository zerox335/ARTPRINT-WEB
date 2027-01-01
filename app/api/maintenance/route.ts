import { NextResponse } from "next/server";
import { prisma } from "@/src/infrastructure/database/prisma";
import { expireNequiReservations } from "@/src/modules/inventory/application/expire-reservations";
import { equalSecret } from "@/src/modules/whatsapp/domain/incoming";
import { whatsappConfig } from "@/src/modules/whatsapp/infrastructure/cloud-config";
import { drainWhatsAppQueue } from "@/src/modules/whatsapp/application/conversations";
import { env } from "@/src/shared/env";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (!env.CRON_SECRET || !equalSecret(request.headers.get("authorization"),`Bearer ${env.CRON_SECRET}`)) return new NextResponse(null,{status:401});
  try {
    const expired = await expireNequiReservations(new Date(),50);
    await prisma.$executeRaw`DELETE FROM artprint_private.upload_session WHERE expires_at<NOW()`;
    await prisma.$executeRaw`DELETE FROM artprint_private.rate_limit WHERE reset_at<NOW()-interval '1 day'`;
    await prisma.$executeRaw`DELETE FROM artprint_private.password_reset WHERE expires_at<NOW()`;
    await prisma.session.deleteMany({where:{expiresAt:{lt:new Date()}}});
    const config=whatsappConfig();
    const processed=config ? await drainWhatsAppQueue(config) : 0;
    return NextResponse.json({expired,processed});
  } catch { return NextResponse.json({message:"Mantenimiento pendiente de revisión"},{status:503}); }
}
