import { z } from "zod";
import type { OrderStatusValue } from "@/src/modules/orders/domain/order-state-machine";

export const designDecisionSchema = z.object({
  approved: z.boolean(),
  comment: z.string().trim().max(1000).optional(),
}).refine((value) => value.approved || Boolean(value.comment?.length), {
  message: "Describe el cambio solicitado",
  path: ["comment"],
});

export function resolveDesignDecision(input: {
  approved: boolean;
  comment?: string;
  version: number;
  orderStatus: OrderStatusValue;
}) {
  return {
    proofStatus: input.approved ? "APPROVED" as const : "CHANGES_REQUESTED" as const,
    nextOrderStatus: input.approved ? "APPROVED" as const : "DESIGN_REVIEW" as const,
    eventName: input.approved ? "design_approved" as const : "design_change_requested" as const,
    historyNote: input.approved ? `Diseño v${input.version} aprobado` : input.comment,
    shouldTransitionOrder: input.orderStatus === "WAITING_CUSTOMER_APPROVAL",
  };
}

/** A customized item requires a proof, as does any item for which a proof was published. */
export function allRequiredProofsApproved(items: readonly { customizationSnapshot: unknown; proofs: readonly { status: string }[] }[]): boolean {
  return items.every((item) => {
    const latestProof = item.proofs[0];
    return latestProof ? latestProof.status === "APPROVED" : item.customizationSnapshot == null;
  });
}
