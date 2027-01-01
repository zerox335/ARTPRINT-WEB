"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

const options: Record<string, string[]> = { PENDING_PAYMENT: ["CANCELLED"], PAID: ["DESIGN_REVIEW", "CANCELLED"], DESIGN_REVIEW: ["APPROVED", "CANCELLED"], WAITING_CUSTOMER_APPROVAL: ["DESIGN_REVIEW", "CANCELLED"], APPROVED: ["IN_PRODUCTION", "CANCELLED"], IN_PRODUCTION: ["QUALITY_CONTROL", "CANCELLED"], QUALITY_CONTROL: ["IN_PRODUCTION", "READY"], READY: ["SHIPPED", "DELIVERED"], SHIPPED: ["DELIVERED"] };

export function OrderStatusControl({ orderId, status }: { orderId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const allowed = options[status] ?? [];
  if (!allowed.length) return <span className="admin-muted">Sin acciones</span>;
  async function change(nextStatus: string) {
    if (!nextStatus) return;
    if (nextStatus === "CANCELLED" && !window.confirm("¿Cancelar este pedido? Si ya hubo un pago, revisa el reembolso por separado.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/orders/${orderId}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: nextStatus, note: "Actualización desde panel administrativo" }) });
      if (!response.ok) {
        const data = await response.json() as { message?: string };
        throw new Error(data.message ?? "No pudimos actualizar el estado");
      }
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos actualizar el estado");
    } finally {
      setBusy(false);
    }
  }
  return <div><select aria-label="Cambiar estado" value="" disabled={busy} onChange={(event) => void change(event.target.value)}><option value="" disabled>{busy ? "Actualizando…" : "Mover a…"}</option>{allowed.map((option) => <option key={option}>{option}</option>)}</select>{error && <small className="inline-alert" role="alert">{error}</small>}</div>;
}
