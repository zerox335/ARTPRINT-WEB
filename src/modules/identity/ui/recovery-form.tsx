"use client";
import Link from "next/link";
import { useState,type FormEvent } from "react";
export function RecoveryForm({reset=false,configured=true}:{reset?:boolean;configured?:boolean}){
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [success,setSuccess]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");
    const data=new FormData(event.currentTarget);
    try{
      if(reset&&data.get("password")!==data.get("confirm"))throw new Error("Las contraseñas no coinciden.");
      const response=await fetch("/api/auth/"+(reset?"reset":"recover"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(reset?{password:data.get("password"),token:window.location.hash.slice(1)}:{email:data.get("email")})});
      const result=await response.json();setMessage(result.message??"No pudimos continuar.");
      if(response.ok){setSuccess(true);if(reset)window.history.replaceState(null,"",window.location.pathname);}
    }catch(error){setMessage(error instanceof Error?error.message:"Intenta nuevamente.");}finally{setBusy(false);}
  }
  return <div className="auth-card recovery-card"><h1>{reset?"Elige una nueva contraseña":"Recupera tu cuenta"}</h1>{!configured&&!reset?<p>La recuperación por correo todavía no está habilitada. Escríbenos desde el botón de WhatsApp para recibir orientación.</p>:!success&&<form onSubmit={submit}>{reset?<><label>Nueva contraseña<input type="password" autoComplete="new-password" name="password" required minLength={10} maxLength={72}/></label><label>Repetir contraseña<input type="password" autoComplete="new-password" name="confirm" required minLength={10} maxLength={72}/></label><p className="password-help">Usa mayúscula, minúscula, número y al menos 10 caracteres.</p></>:<label>Correo de tu cuenta<input type="email" autoComplete="email" name="email" required/></label>}<button className="button button-gradient button-block" disabled={busy}>{busy?"Un momento…":reset?"Guardar contraseña":"Enviar enlace"}</button></form>}{message&&<p role="status">{message}</p>}<Link className="text-link" href="/ingresar">Volver a ingresar</Link>{reset&&<Link className="text-link" href="/recuperar-contrasena">Solicitar otro enlace</Link>}</div>;
}
