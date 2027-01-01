-- CreateEnum
CREATE TYPE "WhatsAppMode" AS ENUM ('BOT', 'HUMAN', 'STOPPED');

-- CreateEnum
CREATE TYPE "WhatsAppDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "WhatsAppMessageState" AS ENUM ('QUEUED', 'PROCESSING', 'SENDING', 'SENT', 'SUPPRESSED', 'UNCERTAIN');

-- CreateTable
CREATE TABLE "WhatsAppConversation" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "mode" "WhatsAppMode" NOT NULL DEFAULT 'BOT',
    "aiAllowed" BOOLEAN NOT NULL DEFAULT false,
    "lastInboundAt" TIMESTAMP(3) NOT NULL,
    "lastVariantId" TEXT,
    "lastQuantity" INTEGER,
    "leaseToken" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "providerMessageId" TEXT,
    "direction" "WhatsAppDirection" NOT NULL,
    "state" "WhatsAppMessageState" NOT NULL DEFAULT 'QUEUED',
    "kind" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "reply" TEXT,
    "replyProviderId" TEXT,
    "failureCode" TEXT,
    "claimToken" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConversation_phone_key" ON "WhatsAppConversation"("phone");

-- CreateIndex
CREATE INDEX "WhatsAppConversation_mode_lastInboundAt_idx" ON "WhatsAppConversation"("mode", "lastInboundAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppMessage_providerMessageId_key" ON "WhatsAppMessage"("providerMessageId");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_state_createdAt_idx" ON "WhatsAppMessage"("state", "createdAt");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_conversationId_occurredAt_idx" ON "WhatsAppMessage"("conversationId", "occurredAt");

-- AddForeignKey
ALTER TABLE "WhatsAppMessage" ADD CONSTRAINT "WhatsAppMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "WhatsAppConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

