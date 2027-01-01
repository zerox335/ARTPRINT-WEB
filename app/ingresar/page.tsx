import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentUser } from "@/src/modules/identity/infrastructure/session";
import { authDestination } from "@/src/modules/identity/domain/auth-redirect";
import { AuthForm } from "@/src/modules/identity/ui/auth-form";
export const metadata: Metadata = { title: "Ingresar", robots: { index: false, follow: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) { const [user, query] = await Promise.all([currentUser(), searchParams]); if (user) redirect(authDestination(typeof query.next === "string" ? query.next : null)); return <section className="auth-page"><div className="auth-visual"><Image src="/brand/artprint-studio.jpg" alt="Estudio ArtPrint" fill sizes="(max-width: 900px) 0px, 50vw" priority /><div><p>PERSONALIZA</p><h2>Del primer trazo<br />a tus manos.</h2></div></div><Suspense fallback={<div className="page-loader"><span /></div>}><AuthForm /></Suspense></section>; }
