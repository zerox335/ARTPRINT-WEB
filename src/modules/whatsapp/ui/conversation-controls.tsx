"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function QueueControls({ connected }: { connected: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function process() {
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/admin/whatsapp/process", { method: "POST" });
      const result = await response.json() as { processed?: number; message?: string };
      if (!response.ok) throw new Error(result.message ?? "No pudimos procesar la cola");
      setNotice(`${result.processed ?? 0} mensaje(s) procesados.`);
      router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "No se pudo procesar"); }
    finally { setBusy(false); }
  }
  return <div className="wa-actions"><button className="button button-secondary" type="button" onClick={() => router.refresh()}>Actualizar</button><button className="button button-secondary" type="button" onClick={() => void process()} disabled={!connected || busy}>{busy ? "Procesando…" : "Procesar pendientes"}</button>{notice && <p role="status">{notice}</p>}</div>;
}

export function ConversationControls({ id, mode, canSend, connected, uncertain }: { id: string; mode: "BOT" | "HUMAN" | "STOPPED"; canSend: boolean; connected: boolean; uncertain: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const requestId = useRef<string | null>(null);
  async function action(input: object) {
    const response = await fetch(`/api/admin/whatsapp/${encodeURIComponent(id)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
    const result = await response.json() as { message?: string; state?: string };
    if (!response.ok) throw new Error(result.message ?? "No se pudo completar la acción");
    return result;
  }
  async function changeMode() {
    setBusy(true); setNotice("");
    try {
      if (mode === "BOT") await action({ action: "mode", mode: "HUMAN" });
      else {
        if (!window.confirm("¿Reactivar respuestas automáticas para este contacto?")) return;
        await action({ action: "mode", mode: "BOT" });
      }
      router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "No se pudo cambiar el estado"); }
    finally { setBusy(false); }
  }
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!body.trim() || busy || !canSend || mode !== "HUMAN") return;
    if (uncertain && !window.confirm("Hay un envío anterior sin confirmar. Verifica que no sea una respuesta repetida antes de continuar. ¿Enviar este nuevo mensaje?")) return;
    setBusy(true); setNotice("");
    try {
      requestId.current ??= crypto.randomUUID();
      const result = await action({ action: "reply", text: body, requestId: requestId.current });
      if (result.state === "SENT") setNotice("Meta aceptó el mensaje.");
      else setNotice("El envío no está confirmado. Actualiza y verifica antes de repetir.");
      if (result.state !== "SENDING") { setBody(""); requestId.current = null; }
      router.refresh();
    } catch (error) { setNotice((error instanceof Error ? error.message : "No se pudo verificar el envío") + ". Conservamos la referencia del intento para evitar duplicarlo."); router.refresh(); }
    finally { setBusy(false); }
  }
  return <div className="wa-control">
    {mode === "STOPPED" ? <p className="inline-alert">El contacto solicitó dejar de recibir respuestas. Solo él puede reactivar el asistente.</p> : <div className="wa-actions"><button className="button button-secondary" disabled={busy} type="button" onClick={() => void changeMode()}>{mode === "BOT" ? "Tomar conversación" : "Reactivar asistente"}</button></div>}
    {mode === "HUMAN" && <form onSubmit={send} className="form-grid wa-compose"><label className="full-field">Respuesta manual<textarea value={body} onChange={(event) => { setBody(event.target.value); /* Keep the same id for retries of an uncertain request. */ }} rows={3} maxLength={1200} required disabled={!connected || !canSend || busy} placeholder="Escribe aquí tu respuesta…" /></label><button className="button button-gradient" type="submit" disabled={!connected || !canSend || busy || !body.trim()}>{busy ? "Procesando…" : "Enviar respuesta"}</button>{!canSend && <small>La ventana de atención terminó. Espera un nuevo mensaje del cliente.</small>}</form>}
    {notice && <p role="status" className="wa-notice">{notice}</p>}
  </div>;
}
