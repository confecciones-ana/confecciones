"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Boxes, House, List, LogOut, Mail, MoreHorizontal, Package, Receipt, Settings, ShoppingBag, Users } from "lucide-react";
import type { LiveStatus } from "./types";

const nav = [
  { label: "Inicio", href: "/admin", icon: House },
  { label: "Solicitudes", href: "/admin/solicitudes", icon: Mail },
  { label: "Pedidos", href: "/admin/pedidos", icon: ShoppingBag },
  { label: "Ventas", href: "/admin/ventas", icon: Receipt },
  { label: "Inventario", href: "/admin/inventario", icon: Boxes },
  { label: "Productos", href: "/admin/productos", icon: Package },
  { label: "Categorías", href: "/admin/categorias", icon: List },
  { label: "Clientes", href: "/admin/clientes", icon: Users },
  { label: "Configuración", href: "/admin/configuracion", icon: Settings },
];

export function Workspace({ brand, initialStatus, children }: { brand: string; initialStatus: LiveStatus; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const previous = useRef(initialStatus);
  const more = useRef<HTMLDetailsElement>(null);
  const [count, setCount] = useState(initialStatus.solicitudes_nuevas);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active: AbortController | null = null;
    let stopped = false;
    async function poll() {
      if (stopped || active || document.visibilityState !== "visible") return;
      active = new AbortController();
      try {
        const response = await fetch("/api/admin/live-status", { cache: "no-store", signal: active.signal });
        if (response.status === 401 || response.status === 403) {
          router.replace("/login?destino=admin");
          return;
        }
        if (!response.ok) throw new Error("No disponible");
        const next: LiveStatus = await response.json();
        if (stopped) return;
        setFailed(false);
        setCount(next.solicitudes_nuevas);
        const old = previous.current;
        const recent = next.solicitudes_recientes[0];
        if (recent && (!old.solicitudes_recientes[0] || BigInt(recent.id) > BigInt(old.solicitudes_recientes[0].id))) {
          setNotice(`Nueva solicitud recibida de ${recent.cliente || "un cliente"}.`);
        }
        const refresh = JSON.stringify(next) !== JSON.stringify(old);
        previous.current = next;
        if (refresh && (pathname === "/admin" || pathname === "/admin/solicitudes")) router.refresh();
      } catch {
        if (!stopped) setFailed(true);
      } finally {
        active = null;
      }
    }
    const interval = window.setInterval(poll, 10000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      stopped = true;
      active?.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [pathname, router]);

  function navLink(entry: (typeof nav)[number]) {
    const current = entry.href === "/admin" ? pathname === entry.href : pathname === entry.href || pathname.startsWith(entry.href + "/");
    return <Link key={entry.href} href={entry.href} aria-current={current ? "page" : undefined} onClick={() => { if (more.current) more.current.open = false; }}>
      <entry.icon size={21} aria-hidden="true" /> <span>{entry.label}</span>
      {entry.href === "/admin/solicitudes" && count > 0 && <strong className="admin-counter" aria-label={`${count} nuevas`}>{count}</strong>}
    </Link>;
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login?destino=admin");
    router.refresh();
  }

  const signOutButton = <button type="button" className="admin-nav-action" onClick={signOut}><LogOut size={21} aria-hidden="true" /> Cerrar sesión</button>;

  return <div className="admin-frame">
    <aside className="admin-sidebar">
      <Link href="/admin" className="admin-brand">{brand}</Link>
      <nav aria-label="Administración">{nav.map(navLink)}</nav>
      {signOutButton}
    </aside>
    <div className="admin-content">
      <header className="admin-top"><span>{brand}</span><span className="admin-badge">Propietaria</span></header>
      <main className="admin-main">{children}</main>
    </div>
    <nav className="admin-bottom" aria-label="Administración móvil">
      {[nav[0], nav[1], nav[2], nav[3]].map(navLink)}
      <details ref={more} onKeyDown={(event) => { if (event.key === "Escape" && more.current) { more.current.open = false; more.current.querySelector("summary")?.focus(); } }}>
        <summary><MoreHorizontal size={21} aria-hidden="true" /><span>Más</span></summary>
        <div className="admin-more">{nav.slice(4).map(navLink)}{signOutButton}</div>
      </details>
    </nav>
    <div className="admin-toasts" aria-live="polite">
      {notice && <div className="admin-notice"><Link href="/admin/solicitudes" onClick={() => setNotice("")}>{notice}</Link><button type="button" onClick={() => setNotice("")}>Cerrar</button></div>}
      {failed && <p className="admin-notice">La actualización automática se reintentará.</p>}
    </div>
  </div>;
}
