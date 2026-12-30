// Catalog photos and mockups are previews, not the original artwork for printing.
const MAX_UPLOAD_BYTES = 3_800_000;
const MAX_SIDE = 2400;

export async function prepareCatalogImage(file: File): Promise<File> {
  // Keep the original if it is small and already a supported raster format.
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte);
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  const webp = String.fromCharCode(...header.slice(0, 4)) === "RIFF" && String.fromCharCode(...header.slice(8, 12)) === "WEBP";
  const kind = png ? "png" : jpeg ? "jpeg" : webp ? "webp" : "";
  if (!kind) throw new Error("Selecciona una imagen PNG, JPG o WEBP válida, no un archivo renombrado.");
  if (file.size > 25 * 1024 * 1024) throw new Error("La imagen pesa más de 25 MB. Reduce su tamaño y vuelve a intentarlo.");
  const canonical = new File([file], file.name.replace(/\.[^.]+$/, "") + (jpeg ? ".jpg" : "." + kind), { type: "image/" + kind });
  const bitmap = await createImageBitmap(canonical).catch(() => { throw new Error("No se puede abrir la imagen. Exporta nuevamente desde tu editor."); });
  try {
    if (bitmap.width < 100 || bitmap.height < 100) throw new Error("Usa una imagen de al menos 100 × 100 píxeles.");
    if (bitmap.width > 12000 || bitmap.height > 12000) throw new Error("La imagen supera 12000 × 12000 píxeles.");
    if (file.size <= MAX_UPLOAD_BYTES && Math.max(bitmap.width, bitmap.height) <= MAX_SIDE) return canonical;
    let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Este navegador no permite optimizar imágenes.");
    for (let attempt = 0; attempt < 7; attempt++) {
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      if (Math.min(canvas.width, canvas.height) < 100) throw new Error("La imagen es demasiado estrecha para optimizarla conservando su forma.");
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.9));
      if (blob && blob.size <= MAX_UPLOAD_BYTES) {
        const extension = blob.type === "image/webp" ? ".webp" : ".png";
        return new File([blob], canonical.name.replace(/\.[^.]+$/, extension), { type: blob.type });
      }
      scale *= 0.75;
    }
    throw new Error("No conseguimos reducir la imagen. Intenta exportarla a un tamaño menor.");
  } finally {
    bitmap.close();
  }
}
