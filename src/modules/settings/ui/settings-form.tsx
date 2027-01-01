"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { techniques, type StoreSettings } from "@/src/modules/settings/domain/store-settings";

const sizeLabels = { SMALL: "Pequeña", MEDIUM: "Mediana", LARGE: "Grande" } as const;
export function SettingsForm({ initial }: { initial: StoreSettings }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setSuccess(false);
    try {
      const form = new FormData(event.currentTarget);
      const number = (key: string) => Number(form.get(key));
      const sizes = (prefix: string) => ({ SMALL: number(prefix + "SMALL"), MEDIUM: number(prefix + "MEDIUM"), LARGE: number(prefix + "LARGE") });
      const result = await fetch("/api/admin/configuracion", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        whatsappNumber: String(form.get("whatsappNumber") ?? "").trim(),
        nequiNumber: String(form.get("nequiNumber") ?? "").trim(), paymentEmail: String(form.get("paymentEmail") ?? "").trim(),
        shipping: { standard: number("shipping"), freeMinimum: form.get("freeMinimum") === "" ? null : number("freeMinimum") },
        area: sizes("area"), sleeve: sizes("sleeve"), personalizedTextPrice: number("text"),
        techniqueModifiers: Object.fromEntries(techniques.map((technique) => [technique, number(technique)])),
        volumeTiers: [0,1,2].flatMap((index) => form.get("min" + index) === "" ? [] : [{ minimum: number("min" + index), discountPercent: number("percent" + index) }]),
      }) });
      const data = await result.json() as { message?: string; issues?: { message: string }[] };
      if (!result.ok) throw new Error(data.issues?.[0]?.message ?? data.message ?? "No se pudo guardar");
      setMessage(data.message ?? "Guardado"); setSuccess(true); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Error al guardar"); }
    finally { setBusy(false); }
  }
  return <form className="catalog-builder" onSubmit={submit}>
    <section className="builder-section"><h2>Contacto y envíos</h2><div className="form-grid"><label>WhatsApp público (sin + ni espacios)<input name="whatsappNumber" pattern="[1-9][0-9]{9,14}" defaultValue={initial.whatsappNumber} placeholder="573001234567" /></label><label>Tarifa nacional (COP)<input name="shipping" type="number" min="0" max="1000000" required defaultValue={initial.shipping.standard} /></label><label>Envío gratuito desde (deja vacío para desactivar)<input name="freeMinimum" type="number" min="1" max="100000000" defaultValue={initial.shipping.freeMinimum ?? ""} /></label></div></section>
    <section className="builder-section"><h2>Pagos por Nequi</h2><div className="form-grid"><label>Número Nequi (10 dígitos)<input name="nequiNumber" inputMode="numeric" pattern="3[0-9]{9}" defaultValue={initial.nequiNumber} /></label><label>Correo para comprobantes (opcional)<input name="paymentEmail" type="email" defaultValue={initial.paymentEmail} /></label></div><p>El pedido queda pendiente hasta que verifiques el movimiento real de Nequi.</p></section>
    <section className="builder-section"><h2>Precios extra por área de impresión (COP)</h2><div className="form-grid">{(["area", "sleeve"] as const).flatMap((prefix) => Object.entries(sizeLabels).map(([size,label]) => <label key={prefix + size}>{prefix === "area" ? "Área normal" : "Manga"} · {label}<input name={prefix + size} type="number" min="0" max="1000000" required defaultValue={initial[prefix][size as keyof typeof sizeLabels]} /></label>))}<label>Texto personalizado<input name="text" type="number" min="0" max="1000000" required defaultValue={initial.personalizedTextPrice} /></label></div></section>
    <section className="builder-section"><h2>Recargos de técnica (COP por unidad)</h2><div className="form-grid">{techniques.map((technique) => <label key={technique}>{technique}<input name={technique} type="number" min="0" max="1000000" required defaultValue={initial.techniqueModifiers[technique]} /></label>)}</div></section>
    <section className="builder-section"><h2>Descuentos por volumen</h2><p>Deja vacío el mínimo de una fila si no la vas a utilizar. Se aplica el descuento del mayor mínimo alcanzado.</p><div className="form-grid">{[0,1,2].flatMap((index) => [
      <label key={"min" + index}>Desde {index + 1} · unidades<input name={"min" + index} type="number" min="2" max="1000" defaultValue={initial.volumeTiers[index]?.minimum ?? ""} /></label>,
      <label key={"percent" + index}>Descuento {index + 1} (%)<input name={"percent" + index} type="number" min="0" max="80" defaultValue={initial.volumeTiers[index]?.discountPercent ?? 0} /></label>,
    ])}</div></section>
    <div className="builder-submit"><button className="button button-gradient" type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar configuración"}</button>{message && <p role="status" className={success ? "admin-success" : "inline-alert"}>{message}</p>}</div>
  </form>;
}
