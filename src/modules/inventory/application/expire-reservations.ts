import { Prisma } from "@prisma/client";
import { prisma } from "@/src/infrastructure/database/prisma";
import { settleInventory } from "./reservations";

export async function expireNequiReservations(now = new Date(), limit = 30) {
  // Only new orders with an explicitly disclosed deadline are eligible.
  // Never expire existing legacy orders, gateway payments or any approved payment.
  const where: Prisma.OrderWhereInput = {
    stockManaged:true, status:"PENDING_PAYMENT",
    reservationExpiresAt:{lte:now},
    payments:{some:{provider:"nequi",status:"PENDING"},every:{provider:"nequi",status:"PENDING"}},
  };
  const candidates = await prisma.order.findMany({where,select:{id:true},orderBy:{reservationExpiresAt:"asc"},take:limit});
  let expired = 0;
  for(const {id} of candidates) {
    try {
      const updated = await prisma.$transaction(async tx=>{
        const order = await tx.order.findFirst({where:{...where,id},select:{id:true}});
        if(!order) return false;
        const changed = await tx.order.updateMany({where:{...where,id},data:{status:"CANCELLED"}});
        if(changed.count!==1)return false;
        await settleInventory(tx,id,false);
        await tx.payment.updateMany({where:{orderId:id,provider:"nequi",status:"PENDING"}, data:{status:"VOIDED"}});
        await tx.orderStatusHistory.create({data:{orderId:id,fromStatus:"PENDING_PAYMENT",toStatus:"CANCELLED",note:"Venció la reserva de pago. Si ya transferiste, contacta a ArtPrint para verificar el movimiento."}});
        return true;
      },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
      if(updated) expired++;
    } catch(error) {
      if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2034")continue;
      throw error;
    }
  }
  return expired;
}
