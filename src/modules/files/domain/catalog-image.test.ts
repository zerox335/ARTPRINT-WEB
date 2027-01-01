import sharp from "sharp";
import { normalizeCatalogImage } from "./catalog-image";

const image = () => sharp({ create: { width: 800, height: 800, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
const file = (bytes: Buffer, name: string, type: string) => new File([Uint8Array.from(bytes)], name, { type });

describe("admin catalog image conversion", () => {
  it("accepts a PNG saved as JPG (the phone case scenario), preserving alpha", async () => {
    const result = await normalizeCatalogImage(file(await image().png().toBuffer(), "honor-x6b.jpg", "image/jpeg"));
    expect(result).toMatchObject({ mimeType: "image/webp", extension: ".webp", widthPx: 800, heightPx: 800 });
    expect((await sharp(result.bytes).metadata()).hasAlpha).toBe(true);
  });
  it.each(["gif", "tiff", "avif"] as const)("converts %s to webp", async (format) => {
    const result = await normalizeCatalogImage(file(await image().toFormat(format).toBuffer(), "foto." + format, "image/" + format));
    expect(result).toMatchObject({ mimeType: "image/webp", widthPx: 800, heightPx: 800 });
  });
  it("reduces large previews without distorting the mockup", async () => {
    const result = await normalizeCatalogImage(file(await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "white" } }).png().toBuffer(), "large.png", "image/png"));
    expect(result).toMatchObject({ widthPx: 2400, heightPx: 1200 });
  });
  it("rejects mock images and executable content", async () => {
    await expect(normalizeCatalogImage(new File(["<svg><script>alert(1)</script></svg>"], "attack.jpg", {type: "image/jpeg"}))).rejects.toThrow("formato");
    await expect(normalizeCatalogImage(file(Buffer.from([137,80,78,71,13,10,26,10]), "broken.png", "image/png"))).rejects.toThrow("dañada");
  });
});
