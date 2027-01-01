const { findMany,findFirst,updateMany,paymentUpdate,historyCreate,settle }=vi.hoisted(()=>({findMany:vi.fn(),findFirst:vi.fn(),updateMany:vi.fn(),paymentUpdate:vi.fn(),historyCreate:vi.fn(),settle:vi.fn()}));
vi.mock("./reservations",()=>({settleInventory:settle}));
vi.mock("@/src/infrastructure/database/prisma",()=>{
  const tx={order:{findFirst,updateMany},payment:{updateMany:paymentUpdate},orderStatusHistory:{create:historyCreate}};
  return {prisma:{order:{findMany},$transaction:async(fn:(client:typeof tx)=>unknown)=>fn(tx)}};
});
import {expireNequiReservations} from "./expire-reservations";
describe("expire only disclosed, unpaid Nequi reservations",()=>{
  beforeEach(()=>vi.resetAllMocks());
  it("releases stock exactly once, canceling pending payments",async()=>{
    findMany.mockResolvedValue([{id:"a"}]);findFirst.mockResolvedValue({id:"a"});updateMany.mockResolvedValue({count:1});
    const now=new Date("2026-12-31T11:00:00Z");
    expect(await expireNequiReservations(now)).toBe(1);
    expect(findMany.mock.calls[0]?.[0].where).toMatchObject({status:"PENDING_PAYMENT",stockManaged:true,reservationExpiresAt:{lte:now},payments:{every:{provider:"nequi",status:"PENDING"}}});
    expect(settle).toHaveBeenCalledWith(expect.anything(),"a",false);
    expect(paymentUpdate).toHaveBeenCalledWith(expect.objectContaining({data:{status:"VOIDED"}}));
    expect(historyCreate).toHaveBeenCalled();
  });
  it("does not release if another transaction changed the order",async()=>{
    findMany.mockResolvedValue([{id:"a"}]);findFirst.mockResolvedValue(null);
    expect(await expireNequiReservations()).toBe(0);expect(settle).not.toHaveBeenCalled();
  });
});
