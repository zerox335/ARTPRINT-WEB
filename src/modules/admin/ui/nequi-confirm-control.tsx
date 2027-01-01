"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/src/shared/money";

export function NequiConfirmControl({ orderId, number, total }: { orderId: string; number: string; total: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/confirm-nequi`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: form.get("reference"), amount: Number(form.get("amount")), verified: form.get("verified") === "on" }),
      });
      const data = await response.json() as { message?: string; issues?: { message: string }[] };
      if (!response.ok) throw new Error(data.issues?.[0]?.message ?? data.message ?? "No pudimos confirmar el pago.");
      router.refresh(); setOpen(false);
    } catch (error) { setMessage(error instanceof Error ? error.message : "No pudimos confirmar el pago."); }
    finally { setBusy(false); }
  }
  return <div className="nequi-admin-confirm"><button type="button" className="button button-secondary" onClick={() => setOpen(!open)}>{open ? "Cerrar" : "Confirmar pago Nequi"}</button>{open && <form className="nequi-confirm-form" onSubmit={submit}>
    <strong>{number} · {formatMoney(total)}</strong>
    <label>Referencia real de Nequi<input name="reference" minLength={3} maxLength={100} required placeholder="Referencia del movimiento" /></label>
    <label>Valor recibido (COP)<input name="amount" type="number" min="1" step="1" required /></label>
    <label className="check-field"><input name="verified" type="checkbox" required /> Revisé el movimiento en mi cuenta Nequi y comprobé el valor.</label>
    {message && <small role="alert" className="inline-alert">{message}</small>}
    <button className="button button-gradient" disabled={busy}>{busy ? "Confirmando…" : "Registrar pago recibido"}</button>
  </form>}</div>;
}
