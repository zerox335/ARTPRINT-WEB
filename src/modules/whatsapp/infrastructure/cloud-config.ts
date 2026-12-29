import { env } from "@/src/shared/env";

export function whatsappConfig() {
  const { WHATSAPP_ENABLED, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_GRAPH_VERSION, WHATSAPP_ACCESS_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN, WHATSAPP_WORKER_SECRET } = env;
  if (WHATSAPP_ENABLED !== "true" || env.DEMO_MODE === "true" || !env.DATABASE_URL || !env.NEXT_PUBLIC_APP_URL.startsWith("https://") || !WHATSAPP_PHONE_NUMBER_ID || !WHATSAPP_GRAPH_VERSION || !WHATSAPP_ACCESS_TOKEN || !WHATSAPP_APP_SECRET || !WHATSAPP_VERIFY_TOKEN || !WHATSAPP_WORKER_SECRET) return null;
  return { phoneId: WHATSAPP_PHONE_NUMBER_ID, version: WHATSAPP_GRAPH_VERSION, accessToken: WHATSAPP_ACCESS_TOKEN, appSecret: WHATSAPP_APP_SECRET, verifyToken: WHATSAPP_VERIFY_TOKEN, workerSecret: WHATSAPP_WORKER_SECRET, aiEnabled: env.WHATSAPP_AI_ENABLED === "true" && Boolean(env.OPENAI_API_KEY) };
}

export type WhatsAppConfig = NonNullable<ReturnType<typeof whatsappConfig>>;
