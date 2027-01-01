import { z } from "zod";

const emptyToUndefined = (value: unknown) => value === "" ? undefined : value;
const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional());
const optionalUrl = z.preprocess(emptyToUndefined, z.string().url().optional());

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: optionalUrl,
  SESSION_SECRET: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  SESSION_COOKIE_NAME: z.string().default("artprint_session"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_WHATSAPP_NUMBER: z.preprocess(emptyToUndefined, z.string().regex(/^[1-9]\d{9,14}$/).optional()),
  DEMO_MODE: z.enum(["true", "false"]).default("true"),
  WHATSAPP_ENABLED: z.enum(["true", "false"]).default("false"),
  WHATSAPP_PHONE_NUMBER_ID: z.preprocess(emptyToUndefined, z.string().regex(/^\d{5,30}$/).optional()),
  WHATSAPP_GRAPH_VERSION: z.preprocess(emptyToUndefined, z.string().regex(/^v[0-9]{1,3}\.0$/).optional()),
  WHATSAPP_ACCESS_TOKEN: optionalString,
  WHATSAPP_APP_SECRET: optionalString,
  WHATSAPP_VERIFY_TOKEN: z.preprocess(emptyToUndefined, z.string().min(24).optional()),
  WHATSAPP_WORKER_SECRET: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  WHATSAPP_AI_ENABLED: z.enum(["true", "false"]).default("false"),
  OPENAI_API_KEY: optionalString,
  OPENAI_MODEL: z.string().min(1).default("gpt-4.1-mini"),
  WHATSAPP_AUTO_DAILY_LIMIT: z.coerce.number().int().min(1).max(10000).default(300),
  WHATSAPP_AI_DAILY_LIMIT: z.coerce.number().int().min(1).max(1000).default(100),
  NEQUI_RESERVATION_HOURS: z.coerce.number().int().min(12).max(168).default(48),
  CRON_SECRET: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  RESEND_API_KEY: optionalString,
  PASSWORD_RESET_FROM: optionalString,
  PAYMENT_PROVIDER: z.enum(["sandbox", "wompi", "mercadopago"]).default("sandbox"),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  LOCAL_STORAGE_PATH: z.string().default(".data/uploads"),
  WOMPI_PUBLIC_KEY: optionalString,
  WOMPI_INTEGRITY_SECRET: optionalString,
  WOMPI_EVENTS_SECRET: optionalString,
  WOMPI_ENVIRONMENT: z.enum(["sandbox", "production"]).default("sandbox"),
  MERCADOPAGO_ACCESS_TOKEN: optionalString,
  MERCADOPAGO_WEBHOOK_SECRET: optionalString,
  S3_ENDPOINT: optionalUrl,
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: optionalString,
  S3_ACCESS_KEY_ID: optionalString,
  S3_SECRET_ACCESS_KEY: optionalString,
  S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("true"),
});

export const env = envSchema.parse(process.env);

export function assertProductionEnv(provider: typeof env.PAYMENT_PROVIDER | "nequi" = env.PAYMENT_PROVIDER): void {
  if (env.NODE_ENV !== "production") return;
  if (env.DEMO_MODE === "true") throw new Error("Real checkout requires DEMO_MODE=false");
  if (!env.NEXT_PUBLIC_APP_URL.startsWith("https://")) throw new Error("Production checkout requires HTTPS");
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL is required in production");
  if (!env.SESSION_SECRET) throw new Error("SESSION_SECRET is required in production");
  if (provider === "wompi" && (env.WOMPI_ENVIRONMENT !== "production" || !env.WOMPI_PUBLIC_KEY?.startsWith("pub_prod_") || !env.WOMPI_INTEGRITY_SECRET || !env.WOMPI_EVENTS_SECRET)) throw new Error("Production Wompi credentials required");
  if (provider === "mercadopago" && (!env.MERCADOPAGO_ACCESS_TOKEN || env.MERCADOPAGO_ACCESS_TOKEN.startsWith("TEST-") || !env.MERCADOPAGO_WEBHOOK_SECRET)) throw new Error("Production Mercado Pago credentials required");
  if (provider === "sandbox") {
    throw new Error("Sandbox payments cannot be enabled in production");
  }
}
