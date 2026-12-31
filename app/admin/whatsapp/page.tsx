import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/src/infrastructure/database/prisma";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { whatsappConfig, whatsappMissingSettings } from "@/src/modules/whatsapp/infrastructure/cloud-config";
import { withinServiceWindow } from "@/src/modules/whatsapp/domain/incoming";
import { ConversationControls, QueueControls } from "@/src/modules/whatsapp/ui/conversation-controls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Conversaciones de WhatsApp", robots: { index: false, follow: false } };
const modes = { BOT: "Asistente", HUMAN: "Atención humana", STOPPED: "Baja solicitada" } as const;
const states = { QUEUED: "En cola", PROCESSING: "En proceso", SENDING: "Enviando", SENT: "Aceptado por Meta", SUPPRESSED: "Sin respuesta automática", UNCERTAIN: "Envío sin confirmar" } as const;
const date = (value: Date) => new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "short", timeZone: "America/Bogota" }).format(value);

export default async function WhatsAppAdminPage({ searchParams }: { searchParams: Promise<{ conversation?: string; mode?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/ingresar?next=/admin/whatsapp");
  if (!["ADMIN", "CUSTOMER_SUPPORT"].includes(user.role)) redirect("/mi-cuenta");
  const config = whatsappConfig();
  const missing=whatsappMissingSettings();
  const { conversation: selectedId, mode } = await searchParams;
  const filter = mode === "HUMAN" || mode === "BOT" || mode === "STOPPED" ? mode : undefined;
  const [conversations, needsHuman, queued] = await Promise.all([
    prisma.whatsAppConversation.findMany({ where: filter ? { mode: filter } : {}, orderBy: { lastInboundAt: "desc" }, take: 50, select: { id: true, phone: true, mode: true, lastInboundAt: true, messages: { orderBy: { occurredAt: "desc" }, take: 1, select: { body: true, direction: true, kind: true } } } }),
    prisma.whatsAppConversation.count({ where: { mode: "HUMAN" } }),
    prisma.whatsAppMessage.count({ where: { state: { in: ["QUEUED", "PROCESSING", "SENDING"] } } }),
  ]);
  const selected = typeof selectedId === "string" && selectedId.length <= 100 ? await prisma.whatsAppConversation.findUnique({ where: { id: selectedId }, include: { messages: { orderBy: { occurredAt: "desc" }, take: 40 } } }) : null;
  const active = selected ?? (conversations[0] ? await prisma.whatsAppConversation.findUnique({ where: { id: conversations[0].id }, include: { messages: { orderBy: { occurredAt: "desc" }, take: 40 } } }) : null);
  const lead = active?.lastVariantId ? await prisma.productVariant.findUnique({ where: { id: active.lastVariantId }, select: { sku: true, name: true, product: { select: { name: true } } } }) : null;
  const uncertain = active?.messages.some((message) => message.state === "UNCERTAIN") ?? false;

  return <section className="container admin-page">
    <div className="admin-top"><div><h1>WhatsApp</h1><p>Consultas, cotizaciones y atención humana.</p></div><Link className="button button-secondary" href="/admin">Volver al panel</Link></div>
    <div className="admin-nav"><Link href="/admin">Resumen</Link><Link className="active" href="/admin/whatsapp">WhatsApp</Link>{user.role === "ADMIN" && <Link href="/admin/productos">Productos</Link>}</div>
    {!config && <p className="inline-alert">WhatsApp está desactivado. Configura las credenciales privadas de Meta en el servidor antes de recibir o enviar mensajes.</p>}
    {user.role==="ADMIN"&&missing.length>0&&<details className="summary-card"><summary>Configuración pendiente de WhatsApp / IA</summary><p>Agrega estas variables privadas en Vercel; no compartas sus valores.</p><ul>{missing.map(name=><li key={name}><code>{name}</code></li>)}</ul><p>Webhook: <code>/api/integrations/whatsapp/webhook</code>. La integración de Meta Business en el teléfono no equivale a conectar la API.</p></details>}
    <div className="wa-summary"><span>{config?.aiEnabled ? "IA habilitada con autorización del cliente" : config ? "Respuestas de catálogo activadas" : "Sin conexión"}</span><strong>{needsHuman} en atención humana · {queued} en cola</strong></div>
    <QueueControls connected={Boolean(config)} />
    <div className="wa-inbox">
      <section className="wa-list"><div className="wa-list-head"><h2>Conversaciones</h2><nav aria-label="Filtrar conversaciones"><Link className={!filter ? "active" : ""} href="/admin/whatsapp">Todas</Link><Link className={filter === "HUMAN" ? "active" : ""} href="?mode=HUMAN">Humanas</Link><Link className={filter === "BOT" ? "active" : ""} href="?mode=BOT">Asistente</Link><Link className={filter === "STOPPED" ? "active" : ""} href="?mode=STOPPED">Bajas</Link></nav></div>
        {conversations.length ? conversations.map((item) => <Link key={item.id} className={item.id === active?.id ? "wa-contact selected" : "wa-contact"} href={`?conversation=${encodeURIComponent(item.id)}${filter ? `&mode=${filter}` : ""}`}><div><strong>+{item.phone}</strong><span>{modes[item.mode]}</span></div><small>{item.messages[0]?.body || (item.messages[0] ? "Mensaje de " + item.messages[0].kind : "Sin mensajes")}</small><time>{date(item.lastInboundAt)}</time></Link>) : <p className="wa-empty">No hay conversaciones en esta vista.</p>}
      </section>
      <section className="wa-thread">{active ? <>
        <div className="wa-thread-head"><div><h2>+{active.phone}</h2><p>{modes[active.mode]} · {active.aiAllowed ? "IA autorizada" : "Sin autorización IA"}</p></div>{lead && <div className="wa-lead"><strong>{lead.product.name} · {lead.name}</strong><small>{lead.sku}{active.lastQuantity ? ` · ${active.lastQuantity} ud.` : ""}</small></div>}</div>
        {uncertain && <p className="inline-alert">Existe al menos un envío sin confirmación. No se repite automáticamente; revisa antes de responder.</p>}
        <div className="wa-messages">{[...active.messages].reverse().map((message) => <div className="wa-entry" key={message.id}><div className={message.direction === "INBOUND" ? "wa-bubble received" : "wa-bubble sent"}><small>{message.direction === "INBOUND" ? "Cliente" : "Asesor"} · {date(message.occurredAt)}</small><p>{message.body || `[${message.kind}: archivo no descargado]`}</p>{message.direction === "OUTBOUND" && <small>{states[message.state]}</small>}</div>{message.direction === "INBOUND" && message.reply && <div className="wa-bubble sent"><small>Asistente · {states[message.state]}</small><p>{message.reply}</p></div>}{message.direction === "INBOUND" && !message.reply && message.state !== "SUPPRESSED" && <small>{states[message.state]}</small>}</div>)}</div>
        <ConversationControls key={active.id} id={active.id} mode={active.mode} connected={Boolean(config)} canSend={withinServiceWindow(active.lastInboundAt)} uncertain={uncertain} />
      </> : <div className="wa-empty">Cuando un cliente escriba a tu número conectado, podrás ver su conversación aquí.</div>}</section>
    </div>
  </section>;
}
