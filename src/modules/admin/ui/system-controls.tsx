"use client";
import { useEffect,useState } from "react";
type Health={driver:string;configured:boolean;reserve:{catalog:boolean;bytes:number;files:number}[]};
export function SystemControls({cronConfigured,resetConfigured}:{cronConfigured:boolean;resetConfigured:boolean}){
  const [health,setHealth]=useState<Health>();const [status,setStatus]=useState("");const [busy,setBusy]=useState(false);
  async function refresh(){const response=await fetch("/api/admin/system",{cache:"no-store"});if(response.ok)setHealth(await response.json());else setStatus("No pudimos consultar el almacenamiento.");}
  useEffect(()=>{let cancelled=false;void fetch("/api/admin/system",{cache:"no-store"}).then(async response=>{if(!cancelled){if(response.ok)setHealth(await response.json());else setStatus("No pudimos consultar el almacenamiento.");}}).catch(()=>{if(!cancelled)setStatus("No pudimos consultar el almacenamiento.");});return()=>{cancelled=true;};},[]);
  async function run(action:"check"|"migrate"|"expire"){
    if(action==="migrate"&&!window.confirm("¿Mover hasta 8 imágenes del respaldo a Supabase después de verificar su integridad?"))return;
    setBusy(true);setStatus("");
    try{const response=await fetch("/api/admin/system",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action})});const body=await response.json();setStatus(body.message??"Operación terminada.");await refresh();}catch{setStatus("No pudimos completar la operación.");}finally{setBusy(false);}
  }
  return <div className="summary-card"><h2>Almacenamiento de imágenes</h2><p>{health ? `${health.driver.toUpperCase()} · ${health.configured?"Configurado, falta comprobar conexión":"Sin credenciales completas"}` : "Consultando…"}</p>{health?.reserve.map(row=><p key={String(row.catalog)}>{row.catalog?"Catálogo":"Diseños de clientes"}: {row.files} archivos · {(row.bytes/1048576).toFixed(2)} MB en respaldo</p>)}<div className="simple-image-actions"><button disabled={busy} onClick={()=>void run("check")}>Probar escritura y lectura</button><button disabled={busy||!health?.reserve.some(r=>r.files)} onClick={()=>void run("migrate")}>Mover respaldo a Supabase</button></div><h2>Pedidos</h2><p>{cronConfigured?"Mantenimiento programado configurado (requiere despliegue y comprobación).":"Mantenimiento automático pendiente de CRON_SECRET."} Las reservas antiguas sin plazo no se cancelan por este proceso.</p><button className="button button-secondary" disabled={busy} onClick={()=>void run("expire")}>Liberar reservas vencidas</button><h2>Recuperación de contraseña</h2><p>{resetConfigured?"Remitente configurado; comprueba un correo de prueba.":"Pendiente configurar el envío de correo."}</p>{status&&<p role="status" aria-live="polite">{status}</p>}</div>;
}
