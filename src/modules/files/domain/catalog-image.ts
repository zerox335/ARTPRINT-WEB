import sharp from "sharp";
import { UploadValidationError, validateUploadedImage } from "./file-validation";

const MAX_BYTES = 3_800_000;
const MAX_SIDE = 2400;
const MAX_PIXELS = 40_000_000;

function isRaster(bytes: Buffer): boolean {
  const ascii = (start: number, end: number) => bytes.subarray(start, end).toString("ascii");
  return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
    (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") ||
    ["GIF87a", "GIF89a"].includes(ascii(0, 6)) ||
    bytes.subarray(0, 4).equals(Buffer.from([73, 73, 42, 0])) ||
    bytes.subarray(0, 4).equals(Buffer.from([77, 77, 0, 42])) ||
    (ascii(4, 8) === "ftyp" && ["avif", "avis", "heic", "heix", "mif1", "msf1", "hevc", "hevx"].includes(ascii(8, 12)));
}

/** Only used for signed-in administrators. Always re-encode; never publish raw SVG or other untrusted markup. */
export async function normalizeCatalogImage(file: File) {
  if (!file.size || file.size > MAX_BYTES) throw new UploadValidationError("La imagen debe pesar menos de 3,8 MB después de optimizarla.");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isRaster(bytes)) throw new UploadValidationError("No conseguimos leer este formato. Prueba abrirlo en tu editor y exportarlo como PNG o JPG.");
  try {
    const input = sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS, pages: 1 });
    const metadata = await input.metadata();
    if (!metadata.width || !metadata.height || metadata.width > 12000 || metadata.height > 12000 ||
      !["png", "jpeg", "webp", "gif", "tiff", "heif"].includes(metadata.format ?? "")) {
      throw new Error("Unsupported image");
    }
    let side = MAX_SIDE;
    for (let attempt = 0; attempt < 6; attempt++) {
      const optimized = await input.clone().autoOrient().resize({ width: side, height: side, fit: "inside", withoutEnlargement: true }).webp({ quality: 94, alphaQuality: 100 }).toBuffer();
      if (optimized.length <= MAX_BYTES) {
        return validateUploadedImage(new File([Uint8Array.from(optimized)], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" }));
      }
      side = Math.round(side * 0.75);
    }
  } catch {
    throw new UploadValidationError("No se pudo convertir la imagen. Puede estar dañada, tener demasiados píxeles o usar un formato no compatible. Exporta como PNG o JPG.");
  }
  throw new UploadValidationError("No conseguimos reducir la imagen al tamaño admitido.");
}
