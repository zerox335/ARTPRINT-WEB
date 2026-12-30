"use client";

import Link from "next/link";
import { Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useState } from "react";
import { LogoutButton } from "@/components/logout-button";
import { BrandMark } from "@/components/brand-mark";
import { useCart } from "@/src/modules/cart/ui/cart-provider";

export function SiteHeader({ user }: { user: { name: string; role: string } | null }) {
  const { itemCount } = useCart();
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header">
      <div className="announcement">Envíos a toda Colombia · Prueba digital antes de producir</div>
      <div className="header-inner container">
        <BrandMark />
        <nav className={open ? "main-nav is-open" : "main-nav"} aria-label="Navegación principal">
          <Link href="/catalogo" onClick={() => setOpen(false)}>Productos</Link>
          <Link href="/disenos-listos" onClick={() => setOpen(false)}>Diseños listos</Link>
          <Link href="/catalogo?category=textiles" onClick={() => setOpen(false)}>Textiles</Link>
          <Link href="/catalogo?category=mugs-termos" onClick={() => setOpen(false)}>Mugs</Link>
          <Link href="/carcasas" onClick={() => setOpen(false)}>Carcasas</Link>
          <Link href="/#como-funciona" onClick={() => setOpen(false)}>Cómo funciona</Link>
        </nav>
        <div className="header-actions">
          <Link href="/catalogo" className="icon-button desktop-only" aria-label="Buscar"><Search size={20} /></Link>
          {user ? <details className="header-account" key={user.name + user.role}>
            <summary aria-label="Abrir menú de mi cuenta"><UserRound size={19} /><span><strong>{user.name.split(" ")[0]}</strong>{user.role === "ADMIN" && <small>Admin</small>}</span></summary>
            <div className="header-account-menu"><strong>{user.name}</strong><Link href="/mi-cuenta" onClick={(event)=>event.currentTarget.closest("details")?.removeAttribute("open")}>Mi cuenta</Link>{["ADMIN", "DESIGNER", "PRODUCTION", "CUSTOMER_SUPPORT"].includes(user.role) && <Link href="/admin" onClick={(event)=>event.currentTarget.closest("details")?.removeAttribute("open")}>Administración</Link>}<LogoutButton /></div>
          </details> : <Link href="/ingresar" className="icon-button" aria-label="Iniciar sesión"><UserRound size={20} /></Link>}
          <Link href="/carrito" className="icon-button cart-button" aria-label={`Carrito, ${itemCount} productos`}>
            <ShoppingBag size={21} />{itemCount > 0 && <span>{itemCount}</span>}
          </Link>
          <button className="icon-button menu-button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label="Abrir menú">
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
    </header>
  );
}
