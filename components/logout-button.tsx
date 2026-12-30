"use client";
import { LogOut } from "lucide-react";
import { useState } from "react";

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("No pudimos cerrar sesión. Inténtalo de nuevo.");
      window.location.replace("/");
    } catch { setError("No pudimos cerrar sesión. Inténtalo de nuevo."); setBusy(false); }
  }
  return <><button className="account-logout" type="button" disabled={busy} onClick={() => void logout()}><LogOut size={16} /> {busy ? "Cerrando…" : "Cerrar sesión"}</button>{error && <small role="alert">{error}</small>}</>;
}
