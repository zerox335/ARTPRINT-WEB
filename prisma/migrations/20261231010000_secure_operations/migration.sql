-- Prisma is the only application database access path. Prevent accidental exposure via the Supabase Data API.
DO $$
DECLARE t RECORD; r TEXT;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    AND tablename IN ('User', 'Session', 'Address', 'Category', 'Product', 'ProductVariant', 'ProductImage', 'Mockup', 'PrintArea', 'UploadedAsset', 'Customization', 'CustomizationElement', 'Cart', 'CartItem', 'Order', 'OrderItem', 'Payment', 'PaymentEvent', 'DesignProof', 'DesignApproval', 'OrderStatusHistory', 'PriceRule', 'Inventory', 'AuditLog', 'BusinessEvent', 'RateLimitBucket', 'InventoryReservation', 'WhatsAppConversation', 'WhatsAppMessage', 'StoreConfiguration', '_prisma_migrations')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')
    LOOP
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', t.tablename, r);
    END LOOP;
  END LOOP;
END $$;

CREATE SCHEMA IF NOT EXISTS artprint_private;
REVOKE ALL ON SCHEMA artprint_private FROM PUBLIC;
CREATE TABLE artprint_private.rate_limit (
  key TEXT PRIMARY KEY, hits INTEGER NOT NULL, reset_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX rate_limit_expiration ON artprint_private.rate_limit(reset_at);
CREATE TABLE artprint_private.upload_session (
  id UUID PRIMARY KEY, owner TEXT NOT NULL, catalog BOOLEAN NOT NULL, name TEXT NOT NULL,
  mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 12582912),
  expires_at TIMESTAMPTZ NOT NULL, finalizing BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX upload_session_expiry ON artprint_private.upload_session(expires_at);
CREATE TABLE artprint_private.upload_chunk (
  session_id UUID NOT NULL REFERENCES artprint_private.upload_session(id) ON DELETE CASCADE,
  part INTEGER NOT NULL CHECK(part BETWEEN 0 AND 3),
  body BYTEA NOT NULL CHECK(octet_length(body) BETWEEN 1 AND 3670016),
  PRIMARY KEY(session_id,part)
);
CREATE TABLE artprint_private.password_reset (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES public."User"(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX password_reset_user ON artprint_private.password_reset(user_id);
CREATE INDEX password_reset_expiration ON artprint_private.password_reset(expires_at);
REVOKE ALL ON ALL TABLES IN SCHEMA artprint_private FROM PUBLIC;
DO $$ DECLARE r TEXT;
BEGIN
  FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
    EXECUTE format('REVOKE ALL ON SCHEMA artprint_private FROM %I',r);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA artprint_private FROM %I',r);
  END LOOP;
END $$;

ALTER TABLE public."Order" ADD COLUMN "reservationExpiresAt" TIMESTAMP(3);
CREATE INDEX "Order_status_reservationExpiresAt_idx" ON public."Order"("status", "reservationExpiresAt");
