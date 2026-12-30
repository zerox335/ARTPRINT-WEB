// Catalog photos and mockups are previews, not the original artwork for printing.
const MAX_UPLOAD_BYTES = 3_800_000;
const MAX_SIDE = 2400;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

type DecodedImage = { source: CanvasImageSource; width: number; height: number; close: () => void };

async function decodeImage(file: File): Promise<DecodedImage> {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    // Some browsers decode additional formats (including SVG) via an image element.
    // Never insert uploaded markup into the DOM; the image is only rasterized.
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }
}

export async function prepareCatalogImage(file: File): Promise<File> {
  if (!file.size) throw new Error("La imagen está vacía.");
  if (file.size > MAX_SOURCE_BYTES) throw new Error("La imagen pesa más de 25 MB. Reduce su tamaño y vuelve a intentarlo.");
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte);
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  const webp = String.fromCharCode(...header.slice(0, 4)) === "RIFF" && String.fromCharCode(...header.slice(8, 12)) === "WEBP";
  const kind = png ? "png" : jpeg ? "jpeg" : webp ? "webp" : "";
  const name = file.name.replace(/\.[^.]+$/, "");
  const canonical = kind ? new File([file], name + (jpeg ? ".jpg" : "." + kind), { type: "image/" + kind }) : file;

  let decoded: DecodedImage;
  try {
    decoded = await decodeImage(canonical);
  } catch {
    // TIFF/AVIF and other raster formats that the browser cannot decode
    // may still be read by the server's existing Sharp decoder.
    if (file.size <= MAX_UPLOAD_BYTES) return canonical;
    throw new Error("Tu navegador no puede abrir esta imagen y pesa demasiado para convertirla en el servidor. Exporta a PNG o JPG.");
  }
  try {
    if (!decoded.width || !decoded.height || decoded.width > 12000 || decoded.height > 12000) throw new Error("La imagen supera las dimensiones admitidas (12000 × 12000 px).");
    if (kind && file.size <= MAX_UPLOAD_BYTES && Math.max(decoded.width, decoded.height) <= MAX_SIDE) return canonical;
    let scale = Math.min(1, MAX_SIDE / Math.max(decoded.width, decoded.height));
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Este navegador no permite optimizar imágenes.");
    for (let attempt = 0; attempt < 7; attempt++) {
      canvas.width = Math.max(1, Math.round(decoded.width * scale));
      canvas.height = Math.max(1, Math.round(decoded.height * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.94));
      if (blob && blob.size <= MAX_UPLOAD_BYTES) {
        const extension = blob.type === "image/webp" ? ".webp" : ".png";
        return new File([blob], name + extension, { type: blob.type });
      }
      scale *= 0.75;
    }
    throw new Error("No conseguimos reducir la imagen. Intenta exportarla a un tamaño menor.");
  } finally {
    decoded.close();
  }
}
