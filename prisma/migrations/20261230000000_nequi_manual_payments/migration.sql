-- Update the two numbers requested by the store owner without replacing prices or other settings.
INSERT INTO "StoreConfiguration" ("id", "data", "updatedAt")
VALUES ('main', '{"whatsappNumber":"573026017386","nequiNumber":"3105880340","paymentEmail":"","shipping":{"standard":9000,"freeMinimum":150000},"area":{"SMALL":5000,"MEDIUM":8000,"LARGE":12000},"sleeve":{"SMALL":0,"MEDIUM":2000,"LARGE":4000},"personalizedTextPrice":3000,"techniqueModifiers":{"DTF":0,"Sublimación":0,"Vinilo textil":2000,"Vinilo premium":2500,"UV":4000,"Sublimación 3D":5000},"volumeTiers":[{"minimum":12,"discountPercent":5},{"minimum":25,"discountPercent":10},{"minimum":50,"discountPercent":15}]}'::jsonb, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO UPDATE SET "data" = "StoreConfiguration"."data" || jsonb_build_object('whatsappNumber', '573026017386', 'nequiNumber', '3105880340'), "updatedAt" = CURRENT_TIMESTAMP;

-- A verified Nequi reference may settle only one order, even across concurrent requests.
CREATE UNIQUE INDEX "Payment_nequi_transfer_unique" ON "Payment" ("providerPaymentId")
WHERE "provider" = 'nequi' AND "providerPaymentId" IS NOT NULL;
