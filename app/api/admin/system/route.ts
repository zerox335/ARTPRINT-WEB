import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/src/modules/identity/infrastructure/session";
import { storageHealth, checkStorage, migrateReserve } from "@/src/modules/files/infrastructure/storage-health";
import { expireNequiReservations } from "@/src/modules/inventory/application/expire-reservations";
import { apiError, assertSameOrigin } from "@/src/shared/http";
export async function GET() {
  try { await requireUser(["ADMIN"]);return NextResponse.json(await storageHealth(),{headers:{"Cache-Control":"no-store"}}); }
  catch(error){return apiError(error);}
}
export async function POST(request:NextRequest) {
  try {
    assertSameOrigin(request);await requireUser(["ADMIN"]);
    const {action}=z.object({action:z.enum(["check","migrate","expire"])}).parse(await request.json());
    try {
      if(action==="check"){await checkStorage();return NextResponse.json({message:"Supabase/S3: escritura y lectura verificadas."});}
      if(action==="migrate"){const count=await migrateReserve();return NextResponse.json({message:`${count} archivos movidos y verificados. No cambiaron las referencias de pedidos.`});}
      return NextResponse.json({message:`${await expireNequiReservations()} reservas vencidas liberadas.`});
    } catch(error) {
      console.warn("ARTPRINT_SYSTEM_CHECK_FAILED",error instanceof Error?error.name:"unknown");
      return NextResponse.json({message:"No se pudo completar la operación. Revisa las credenciales de almacenamiento y el estado del servicio."},{status:503});
    }
  } catch(error){return apiError(error);}
}
