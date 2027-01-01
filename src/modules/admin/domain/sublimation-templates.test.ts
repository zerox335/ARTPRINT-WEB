import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, it, expect } from "vitest";
import { catalogProductUpdateSchema } from "./catalog-product-update";

const sql = readFileSync("prisma/migrations/20261230151000_sublimation_drafts/migration.sql", "utf8");
const templates = ["camiseta","llavero","carcasa","mug","termo","cojin"];
describe("sublimation starter catalog", () => {
  it.each(templates)("loads both images and accepts the editable bounds for %s", async code => {
    const line = sql.split("\n").find(s => s.trim().startsWith("('" + code + "',"))!;
    const [key,name,categoryId,,productType,variant,material,size,x,y,width,height,realWidthCm,realHeightCm,shape,radius,description] =
      JSON.parse("[" + line.trim().replace(/^\(/, "").replace(/\),?$/, "").replaceAll("'", '"') + "]");
    const paths = ["foto","base"].map(kind => "/products/plantillas/" + key + "-" + kind + ".webp");
    for (const path of paths) {
      const metadata = await sharp("public" + path).metadata();
      expect(metadata).toMatchObject({ width: 508, height: 508, format: "webp" });
    }
    const input = { name, categoryId, productType, slug: "plantilla-" + code, description, shortDescription: description,
      highlights: [], status: "DRAFT", basePrice: 0, techniques: ["Sublimación"], leadTime: "Por confirmar",
      gallery: [{ url: paths[0] }], variants: [{ name: variant, material, size, sku: "AP-BASE-" + code.toUpperCase() }],
      mockups: [{ name: "Frente", view: "FRONT", widthPx: 508, heightPx: 508, url: paths[1],
        printAreas: [{ name: "Área principal", x,y,width,height,realWidthCm,realHeightCm,shape,radius }] }] };
    expect(catalogProductUpdateSchema.parse(input).slug).toBe(input.slug);
    const active = { ...input, status: "ACTIVE", basePrice: 15000 };
    expect(catalogProductUpdateSchema.safeParse(active).success).toBe(true);
    expect(catalogProductUpdateSchema.safeParse({ ...active, variants: [{ ...input.variants[0], active: false }] }).success).toBe(false);
    expect(catalogProductUpdateSchema.safeParse({ ...active, basePrice: 0 }).success).toBe(false);
  });
});

import { shirtFabrics, shirtSizes, textileColors, MAX_CATALOG_VARIANTS } from "@/src/modules/catalog/domain/textile-presets";
it("accepts all 120 shirt combinations, and rejects duplicate SKUs",()=>{
  const variants=shirtFabrics.flatMap((f,fi)=>textileColors.flatMap((c,ci)=>shirtSizes.map(size=>({
    sku:`SHIRT-${fi}-${ci}-${size}`,name:`${c.name} / ${size}`,color:c.name,colorHex:c.hex,size,material:f.name,priceModifier:f.price-40000,active:true,trackInventory:true,quantity:0
  }))));
  const input={name:"Camiseta",slug:"camiseta",categoryId:"textiles",productType:"TEXTILE",shortDescription:"Camisetas personalizadas",description:"Camisetas personalizadas de algodón",basePrice:40000,status:"ACTIVE",customizable:false,leadTime:"3 días",techniques:["DTF"],highlights:[],gallery:[{url:"/products/plantillas/camiseta-foto.webp"}],variants,mockups:[]};
  expect(variants).toHaveLength(120);
  expect(catalogProductUpdateSchema.safeParse(input).success).toBe(true);
  expect(catalogProductUpdateSchema.safeParse({...input,variants:[...variants,variants[0]]}).success).toBe(false);
  expect(MAX_CATALOG_VARIANTS).toBeGreaterThan(120);
});
