"use client";

import Image from "next/image";
import { ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { prepareCatalogImage } from "./prepare-catalog-image";

export type AdminUploadedAsset = {
  id: string;
  url: string;
  name: string;
  mimeType: string;
  width: number;
  height: number;
};

export function AdminImageUploader({ label, hint, value, onUploaded, onRemove, onUploadChange, disabled = false }: { label: string; hint: string; value?: AdminUploadedAsset; onUploaded: (asset: AdminUploadedAsset) => void; onRemove?: () => void; onUploadChange?: (delta: number) => void; disabled?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function upload(file?: File) {
    if (!file || disabled || uploading) return;
    onUploadChange?.(1);
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.set("purpose", "catalog");
      form.set("file", await prepareCatalogImage(file));
      const response = await fetch("/api/uploads", { method: "POST", body: form });
      if (response.status === 413) throw new Error("Imagen demasiado pesada para el servidor. Intenta otra imagen.");
      const body = await response.json().catch(() => ({})) as { asset?: { id: string; url: string; mimeType: string; width?: number; height?: number }; message?: string };
      if (!response.ok || !body.asset?.width || !body.asset.height) throw new Error(body.message ?? "No pudimos subir la imagen");
      onUploaded({ ...body.asset, name: file.name, width: body.asset.width, height: body.asset.height });
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "No pudimos subir la imagen");
    } finally {
      setUploading(false);
      onUploadChange?.(-1);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="admin-uploader">
      <div className="admin-uploader-heading"><strong>{label}</strong><small>{hint}</small></div>
      {value ? <div className="admin-uploaded-image"><Image unoptimized src={value.url} alt={`Vista previa de ${value.name}`} width={value.width} height={value.height} /><div><strong>{value.name}</strong><small>{value.width} × {value.height} px</small></div><div className="admin-upload-actions"><button type="button" disabled={uploading || disabled} onClick={() => inputRef.current?.click()} aria-label="Reemplazar imagen" title="Reemplazar imagen">{uploading ? <LoaderCircle className="spin-icon" size={17}/> : <ImagePlus size={17}/>}</button>{onRemove && <button type="button" disabled={uploading || disabled} onClick={onRemove} aria-label={`Quitar ${value.name}`} title="Quitar imagen"><Trash2 size={17} /></button>}</div></div> : <button className="admin-upload-trigger" type="button" onClick={() => inputRef.current?.click()} disabled={uploading || disabled}>{uploading ? <LoaderCircle className="spin-icon" size={20} /> : <ImagePlus size={20} />}<span>{uploading ? "Preparando y subiendo…" : "Seleccionar imagen"}</span></button>}
      <input ref={inputRef} className="sr-only" type="file" disabled={uploading || disabled} accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif,.tif,.tiff,.heic,.heif,.ico,.svg" onChange={(event) => void upload(event.target.files?.[0])} />
      {uploading && value && <p role="status">Subiendo imagen… Espera a que termine antes de guardar.</p>}
      {error && <p className="inline-alert" role="alert">{error}</p>}
    </div>
  );
}
