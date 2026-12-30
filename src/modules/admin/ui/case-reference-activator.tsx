"use client";

import { CheckCircle2, ExternalLink, Save } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AdminImageUploader, type AdminUploadedAsset } from "@/src/modules/admin/ui/admin-image-uploader";
import type { MaskGeometry } from "@/src/modules/catalog/domain/print-mask";
import { VisualAreaCalibrator, type VisualExclusion } from "@/src/modules/admin/ui/visual-area-calibrator";

type AreaDraft = MaskGeometry & { name: string; x: number; y: number; width: number; height: number; realWidthCm: number; realHeightCm: number };

function NumberField({ label, value, suffix = "%", min = 0, max = 100, onChange }: { label: string; value: number; suffix?: string; min?: number; max?: number; onChange: (value: number) => void }) {
  return <label>{label}<span><input type="number" value={value} min={min} max={max} step="0.1" onChange={(event) => onChange(Number(event.target.value))} /><small>{suffix}</small></span></label>;
}

export function CaseReferenceActivator({ product }: { product: { id: string; name: string; slug: string; brand?: string; series?: string; deviceModel?: string } }) {
  const router = useRouter();
  const [asset, setAsset] = useState<AdminUploadedAsset>();
  const [area, setArea] = useState<AreaDraft>({ shape:"ROUNDED", radius:10, name: "Área posterior", x: 18, y: 7, width: 64, height: 86, realWidthCm: 7.2, realHeightCm: 15.2 });
  const [exclusions, setExclusions] = useState<VisualExclusion[]>([{key:"camera",name:"Cámara",x:20,y:8,width:25,height:22,shape:"ROUNDED",radius:20}]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [published, setPublished] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!asset) { setMessage("Primero sube el mockup exacto de esta referencia"); return; }
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/products/${product.id}/activate-case`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assetId: asset.id, widthPx: asset.width, heightPx: asset.height, area, exclusions: exclusions.map(({key,...item})=>{void key;return item;}) }) });
      const body = await response.json() as { product?: { slug: string }; message?: string; issues?: Array<{ path: string; message: string }> };
      if (!response.ok || !body.product) throw new Error(body.issues?.[0] ? `${body.issues[0].path}: ${body.issues[0].message}` : body.message ?? "No pudimos publicar la referencia");
      setPublished(true);
      setMessage(body.message ?? "Referencia publicada");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No pudimos publicar la referencia");
    } finally {
      setBusy(false);
    }
  }

  return <form className="catalog-builder" onSubmit={submit}>
    <section className="builder-section"><div className="builder-section-title"><span>01</span><div><h2>Mockup exacto</h2><p>Usa una imagen limpia de la carcasa correspondiente a {product.deviceModel ?? product.name}; no una plantilla genérica.</p></div></div><AdminImageUploader label="Imagen base de la carcasa" hint="Sube la imagen exacta de la carcasa." value={asset} onUploaded={setAsset} onRemove={()=>setAsset(undefined)}/>{asset && <><VisualAreaCalibrator src={asset.url} alt={`Mockup de ${product.name}`} width={asset.width} height={asset.height} area={area} onAreaChange={(next) => setArea((current) => ({ ...current, ...next }))} exclusions={exclusions} onExclusionsChange={setExclusions} /></>}</section>
    <section className="builder-section"><div className="builder-section-title"><span>02</span><div><h2>Tamaño real de impresión</h2><p>Introduce las medidas físicas de la zona imprimible.</p></div></div><div className="admin-area-controls"><div className="admin-coordinate-grid"><NumberField label="Ancho real" value={area.realWidthCm} suffix="cm" min={.1} max={100} onChange={value=>setArea(current=>({...current,realWidthCm:value}))}/><NumberField label="Alto real" value={area.realHeightCm} suffix="cm" min={.1} max={100} onChange={value=>setArea(current=>({...current,realHeightCm:value}))}/></div></div></section>
    <div className="builder-submit"><div>{message && <p className={published ? "admin-success" : "inline-alert"}>{published && <CheckCircle2 size={15} />} {message}</p>}{published && <Link href={`/productos/${product.slug}`} target="_blank">Ver producto publicado <ExternalLink size={14} /></Link>}</div><div><Link className="button button-secondary" href="/admin/productos">Cancelar</Link><button className="button button-gradient" disabled={busy || !asset}><Save size={17} /> {busy ? "Publicando…" : "Publicar referencia"}</button></div></div>
  </form>;
}
