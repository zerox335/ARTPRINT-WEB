import { randomUUID } from "node:crypto";
import type { WhatsAppMode, Prisma, WhatsAppConversation, WhatsAppMessage } from "@prisma/client";
import { prisma } from "@/src/infrastructure/database/prisma";
import { catalogRepository } from "@/src/modules/catalog/infrastructure/catalog-repository";
import { quoteProduct } from "@/src/modules/pricing/application/quote-product";
import { env } from "@/src/shared/env";
import { planReply, type ReplyPlan } from "@/src/modules/whatsapp/application/reply-plan";
import { messageCommand, withinServiceWindow, type IncomingMessage } from "@/src/modules/whatsapp/domain/incoming";
import { classifyIntent } from "@/src/modules/whatsapp/infrastructure/ai-intent";
import { sendWhatsAppText } from "@/src/modules/whatsapp/infrastructure/cloud-client";
import type { WhatsAppConfig } from "@/src/modules/whatsapp/infrastructure/cloud-config";

const leaseMs = 90_000;
type Claim = { conversation: WhatsAppConversation; message: WhatsAppMessage; token: string };

export async function receiveMessage(input: IncomingMessage) {
  return prisma.$transaction(async (tx) => {
    const conversation = await tx.whatsAppConversation.upsert({
      where: { phone: input.phone }, create: { phone: input.phone, lastInboundAt: input.occurredAt }, update: {},
    });
    const inserted = await tx.whatsAppMessage.createMany({ skipDuplicates: true, data: [{
      conversationId: conversation.id, providerMessageId: input.providerId, direction: "INBOUND", kind: input.kind,
      state: withinServiceWindow(input.occurredAt) ? "QUEUED" : "SUPPRESSED", body: input.text, occurredAt: input.occurredAt,
    }] });
    if (!inserted.count) return false;
    await tx.whatsAppConversation.updateMany({ where: { id: conversation.id, lastInboundAt: { lt: input.occurredAt } }, data: { lastInboundAt: input.occurredAt } });
    const command = input.kind === "text" ? messageCommand(input.text) : undefined;
    const fresh = withinServiceWindow(input.occurredAt);
    if (command === "STOP") {
      // Opt-out is deliberately conservative, including delayed authenticated messages.
      await tx.whatsAppConversation.update({ where: { id: conversation.id }, data: { mode: "STOPPED", aiAllowed: false } });
      await tx.whatsAppMessage.updateMany({ where: { conversationId: conversation.id, direction: "INBOUND", state: "QUEUED" }, data: { state: "SUPPRESSED", failureCode: "OPT_OUT" } });
    } else if (fresh && command === "RESUME" && input.occurredAt >= conversation.lastInboundAt) {
      await tx.whatsAppConversation.update({ where: { id: conversation.id }, data: { mode: "BOT", aiAllowed: false } });
      await tx.whatsAppMessage.updateMany({ where: { conversationId: conversation.id, direction: "INBOUND", state: "QUEUED", providerMessageId: { not: input.providerId } }, data: { state: "SUPPRESSED", failureCode: "RESUMED" } });
    } else if (fresh && command === "HUMAN" && input.occurredAt >= conversation.lastInboundAt) {
      await tx.whatsAppConversation.updateMany({ where: { id: conversation.id, mode: { not: "STOPPED" } }, data: { mode: "HUMAN" } });
      await tx.whatsAppMessage.updateMany({ where: { conversationId: conversation.id, direction: "INBOUND", state: "QUEUED", providerMessageId: { not: input.providerId } }, data: { state: "SUPPRESSED", failureCode: "HUMAN_REQUEST" } });
    } else if (command === "AI_NO") {
      await tx.whatsAppConversation.update({ where: { id: conversation.id }, data: { aiAllowed: false } });
    } else if (fresh && command === "AI_YES" && input.occurredAt >= conversation.lastInboundAt) {
      await tx.whatsAppConversation.updateMany({ where: { id: conversation.id, mode: { not: "STOPPED" } }, data: { aiAllowed: true } });
    }
    return true;
  });
}

async function recoverExpiredLeases() {
  const expired = await prisma.whatsAppConversation.findMany({ where: { leaseToken: { not: null }, leaseUntil: { lt: new Date() } }, take: 20, select: { id: true, leaseToken: true } });
  for (const item of expired) await prisma.$transaction(async (tx) => {
    const locked = await tx.whatsAppConversation.updateMany({ where: { id: item.id, leaseToken: item.leaseToken, leaseUntil: { lt: new Date() } }, data: { leaseToken: null, leaseUntil: null } });
    if (!locked.count) return;
    const uncertain = await tx.whatsAppMessage.updateMany({ where: { conversationId: item.id, claimToken: item.leaseToken, state: "SENDING" }, data: { state: "UNCERTAIN", failureCode: "INTERRUPTED_SEND" } });
    if (uncertain.count) await tx.whatsAppConversation.updateMany({ where: { id: item.id, mode: { not: "STOPPED" } }, data: { mode: "HUMAN" } });
    await tx.whatsAppMessage.updateMany({ where: { conversationId: item.id, claimToken: item.leaseToken, direction: "INBOUND", state: "PROCESSING" }, data: { state: "QUEUED", claimToken: null } });
  });
}

async function claimNext(): Promise<Claim | null> {
  const pending = await prisma.whatsAppMessage.findMany({ where: { state: "QUEUED", direction: "INBOUND", conversation: { leaseToken: null } }, orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }], take: 12, select: { id: true, conversationId: true } });
  for (const item of pending) {
    const token = randomUUID();
    const claim = await prisma.$transaction(async (tx) => {
      const locked = await tx.whatsAppConversation.updateMany({ where: { id: item.conversationId, leaseToken: null }, data: { leaseToken: token, leaseUntil: new Date(Date.now() + leaseMs) } });
      if (!locked.count) return null;
      const changed = await tx.whatsAppMessage.updateMany({ where: { id: item.id, state: "QUEUED" }, data: { state: "PROCESSING", claimToken: token } });
      if (!changed.count) {
        await tx.whatsAppConversation.update({ where: { id: item.conversationId }, data: { leaseToken: null, leaseUntil: null } });
        return null;
      }
      const [conversation, message] = await Promise.all([
        tx.whatsAppConversation.findUniqueOrThrow({ where: { id: item.conversationId } }),
        tx.whatsAppMessage.findUniqueOrThrow({ where: { id: item.id } }),
      ]);
      return { conversation, message, token };
    });
    if (claim) return claim;
  }
  return null;
}

async function finish(claim: Claim, state: "SENT" | "SUPPRESSED" | "UNCERTAIN", detail: { providerId?: string; failureCode?: string; handoff?: boolean } = {}) {
  await prisma.$transaction(async (tx) => {
    // Serialize with opt-out, human intervention and recovery.
    const unlocked = await tx.whatsAppConversation.updateMany({ where: { id: claim.conversation.id, leaseToken: claim.token }, data: { leaseToken: null, leaseUntil: null } });
    if (!unlocked.count) return;
    if (detail.handoff) await tx.whatsAppConversation.updateMany({ where: { id: claim.conversation.id, mode: { not: "STOPPED" } }, data: { mode: "HUMAN" } });
    await tx.whatsAppMessage.updateMany({ where: { id: claim.message.id, claimToken: claim.token, state: { in: ["PROCESSING", "SENDING"] } }, data: { state, replyProviderId: detail.providerId, failureCode: detail.failureCode } });
  });
}

async function beginReply(claim: Claim, plan: ReplyPlan, expectedMode: WhatsAppMode): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const latest = await tx.whatsAppConversation.findUnique({ where: { id: claim.conversation.id } });
    if (!latest || !withinServiceWindow(latest.lastInboundAt, now) || !withinServiceWindow(claim.message.occurredAt, now)) return false;
    const acquired = await tx.whatsAppConversation.updateMany({
      where: { id: latest.id, mode: expectedMode, leaseToken: claim.token, leaseUntil: { gt: now }, ...(plan.aiUsed ? { aiAllowed: true } : {}) },
      data: { ...(plan.handoff ? { mode: "HUMAN" as const } : {}), lastVariantId: plan.variantId, lastQuantity: plan.quantity },
    });
    if (!acquired.count) return false;
    const updated = await tx.whatsAppMessage.updateMany({ where: { id: claim.message.id, state: "PROCESSING", claimToken: claim.token }, data: { state: "SENDING", reply: plan.text } });
    return updated.count === 1;
  });
}

// Durable fixed-window quota; no distributed in-memory counters or SDKs.
async function consumeQuota(key: string, limit: number, resetAt: Date, tx: Prisma.TransactionClient = prisma) {
  const hits = await tx.$queryRaw<{ hits: number }[]>`
    INSERT INTO "RateLimitBucket" ("key", "hits", "resetAt", "updatedAt")
    VALUES (${key}, 1, ${resetAt}, NOW())
    ON CONFLICT ("key") DO UPDATE SET "hits" = "RateLimitBucket"."hits" + 1, "updatedAt" = NOW()
    WHERE "RateLimitBucket"."hits" < ${limit}
    RETURNING "hits"
  `;
  return hits.length === 1;
}

async function processClaim(claim: Claim, config: WhatsAppConfig) {
  const { conversation, message } = claim;
  const command = messageCommand(message.body);
  if (!withinServiceWindow(message.occurredAt) || conversation.mode === "STOPPED" || (conversation.mode === "HUMAN" && command !== "HUMAN")) {
    await finish(claim, "SUPPRESSED", { failureCode: "HUMAN_OR_EXPIRED" });
    return;
  }
  const now = Date.now();
  const hour = Math.floor(now / 3600000);
  if (!await consumeQuota(`whatsapp:contact:${conversation.id}:${hour}`, 12, new Date((hour + 1) * 3600000))) {
    await finish(claim, "SUPPRESSED", { failureCode: "CONTACT_LIMIT", handoff: true });
    return;
  }
  const day = Math.floor(now / 86400000);
  if (!await consumeQuota(`whatsapp:auto:${day}`, env.WHATSAPP_AUTO_DAILY_LIMIT, new Date((day + 1) * 86400000))) {
    await finish(claim, "SUPPRESSED", { failureCode: "DAILY_LIMIT", handoff: true });
    return;
  }
  let plan: ReplyPlan;
  try {
    plan = await planReply({ text: message.body, kind: message.kind, aiAllowed: conversation.aiAllowed, lastVariantId: conversation.lastVariantId, lastQuantity: conversation.lastQuantity }, {
      appUrl: env.NEXT_PUBLIC_APP_URL,
      aiEnabled: config.aiEnabled,
      listProducts: () => catalogRepository.listProducts(),
      quote: quoteProduct,
      classify: async (text, candidates) => {
        const latest = await prisma.whatsAppConversation.findUnique({ where: { id: conversation.id }, select: { aiAllowed: true, mode: true, leaseToken: true } });
        if (!latest?.aiAllowed || latest.mode !== "BOT" || latest.leaseToken !== claim.token) return;
        const day = Math.floor(Date.now() / 86400000);
        if (!await consumeQuota(`whatsapp:ai:${day}`, env.WHATSAPP_AI_DAILY_LIMIT, new Date((day + 1) * 86400000))) return;
        return classifyIntent(text, candidates);
      },
    });
  } catch {
    plan = { text: "No he podido consultar el sistema de ArtPrint. Te paso con una persona para confirmar los detalles.", handoff: true };
  }
  if (!plan.text || !await beginReply(claim, plan, conversation.mode)) {
    await finish(claim, "SUPPRESSED", { failureCode: "REPLY_NOT_AUTHORIZED" });
    return;
  }
  await deliver(claim, config, plan.text, plan.handoff ? "HUMAN" : conversation.mode);
}

async function deliver(claim: Claim, config: WhatsAppConfig, body: string, expectedMode: WhatsAppMode) {
  const latest = await prisma.whatsAppConversation.findUnique({ where: { id: claim.conversation.id } });
  if (!latest || latest.leaseToken !== claim.token || latest.mode !== expectedMode || !latest.leaseUntil || latest.leaseUntil <= new Date() || !withinServiceWindow(latest.lastInboundAt)) {
    await finish(claim, "SUPPRESSED", { failureCode: "REPLY_NOT_AUTHORIZED" });
    return "SUPPRESSED" as const;
  }
  let providerId: string;
  try {
    providerId = await sendWhatsAppText(config, claim.conversation.phone, body);
  } catch {
    // A timeout is ambiguous: never automatically repeat an outbound send.
    await finish(claim, "UNCERTAIN", { failureCode: "META_SEND_NOT_CONFIRMED", handoff: true });
    return "UNCERTAIN" as const;
  }
  // If this write fails after Meta accepted, recovery will mark UNCERTAIN instead of sending again.
  await finish(claim, "SENT", { providerId });
  return "SENT" as const;
}

export async function drainWhatsAppQueue(config: WhatsAppConfig, maxMessages = 2) {
  await recoverExpiredLeases();
  await prisma.rateLimitBucket.deleteMany({ where: { key: { startsWith: "whatsapp:" }, resetAt: { lt: new Date(Date.now() - 2 * 86400000) } } });
  let processed = 0;
  for (let i = 0; i < maxMessages; i++) {
    const claim = await claimNext();
    if (!claim) break;
    await processClaim(claim, config);
    processed++;
  }
  return processed;
}

export async function setConversationMode(id: string, mode: "BOT" | "HUMAN", actorId: string) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.whatsAppConversation.updateMany({ where: { id, mode: { not: "STOPPED" } }, data: { mode } });
    if (!updated.count) return false;
    if (mode === "HUMAN") await tx.whatsAppMessage.updateMany({ where: { conversationId: id, direction: "INBOUND", state: "QUEUED" }, data: { state: "SUPPRESSED", failureCode: "HUMAN_MODE" } });
    await tx.auditLog.create({ data: { actorId, action: "WHATSAPP_MODE_CHANGED", entityType: "WhatsAppConversation", entityId: id, after: { mode } } });
    return true;
  });
}

export async function manualWhatsAppReply(config: WhatsAppConfig, id: string, requestId: string, body: string, actorId: string) {
  const token = randomUUID();
  const result = await prisma.$transaction(async (tx) => {
    const previous = await tx.whatsAppMessage.findUnique({ where: { id: requestId } });
    if (previous) return previous.conversationId === id && previous.direction === "OUTBOUND" && previous.body === body ? { previous: previous.state } : { error: "REQUEST_CONFLICT" } as const;
    const conversation = await tx.whatsAppConversation.findUnique({ where: { id } });
    if (!conversation || conversation.mode !== "HUMAN" || !withinServiceWindow(conversation.lastInboundAt)) return { error: "HUMAN_WINDOW_REQUIRED" } as const;
    const locked = await tx.whatsAppConversation.updateMany({ where: { id, mode: "HUMAN", leaseToken: null, lastInboundAt: { gte: new Date(Date.now() - (23 * 3600000 + 59 * 60000)) } }, data: { leaseToken: token, leaseUntil: new Date(Date.now() + leaseMs) } });
    if (!locked.count) return { error: "CONVERSATION_BUSY" } as const;
    const message = await tx.whatsAppMessage.create({ data: { id: requestId, conversationId: id, direction: "OUTBOUND", state: "SENDING", kind: "text", body, occurredAt: new Date(), claimToken: token } });
    await tx.auditLog.create({ data: { actorId, action: "WHATSAPP_MANUAL_REPLY", entityType: "WhatsAppConversation", entityId: id, metadata: { messageId: message.id } } });
    return { claim: { message, conversation, token } };
  });
  if ("previous" in result) return { state: result.previous };
  if ("error" in result) return { error: result.error };
  return { state: await deliver(result.claim, config, body, "HUMAN") };
}
