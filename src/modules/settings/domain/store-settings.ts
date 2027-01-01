import { z } from "zod";

const money = z.number().int().min(0).max(1_000_000);
const sizes = z.object({ SMALL: money, MEDIUM: money, LARGE: money });
export const techniques = ["DTF", "Sublimación", "Vinilo textil", "Vinilo premium", "UV", "Sublimación 3D"] as const;
export const storeSettingsSchema = z.object({
  whatsappNumber: z.union([z.literal(""), z.string().regex(/^[1-9]\d{9,14}$/)]),
  nequiNumber: z.union([z.literal(""), z.string().regex(/^3[0-9]{9}$/)]).default("3105880340"),
  paymentEmail: z.union([z.literal(""), z.string().email().max(200)]).default(""),
  shipping: z.object({ standard: money, freeMinimum: z.number().int().min(1).max(100_000_000).nullable() }),
  area: sizes,
  sleeve: sizes,
  personalizedTextPrice: money,
  techniqueModifiers: z.object(Object.fromEntries(techniques.map((technique) => [technique, money])) as Record<typeof techniques[number], typeof money>),
  volumeTiers: z.array(z.object({ minimum: z.number().int().min(2).max(1000), discountPercent: z.number().int().min(0).max(80) })).max(3),
}).superRefine((data, ctx) => {
  if (new Set(data.volumeTiers.map((tier) => tier.minimum)).size !== data.volumeTiers.length) ctx.addIssue({ code: "custom", path: ["volumeTiers"], message: "Los mínimos de descuento deben ser distintos" });
});
export type StoreSettings = z.infer<typeof storeSettingsSchema>;
export type ShippingSettings = StoreSettings["shipping"];

export const defaultStoreSettings: StoreSettings = {
  whatsappNumber: "573026017386", nequiNumber: "3105880340", paymentEmail: "", shipping: { standard: 9000, freeMinimum: 150000 },
  area: { SMALL: 5000, MEDIUM: 8000, LARGE: 12000 },
  sleeve: { SMALL: 0, MEDIUM: 2000, LARGE: 4000 },
  personalizedTextPrice: 3000,
  techniqueModifiers: { DTF: 0, Sublimación: 0, "Vinilo textil": 2000, "Vinilo premium": 2500, UV: 4000, "Sublimación 3D": 5000 },
  volumeTiers: [{ minimum: 12, discountPercent: 5 }, { minimum: 25, discountPercent: 10 }, { minimum: 50, discountPercent: 15 }],
};
