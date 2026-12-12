"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";

const icons = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  products: "M8 4 3 7l2 5 3-1v9h8v-9l3 1 2-5-5-3c-1 3-7 3-8 0Z",
  categories: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  inventory: "M3 8h18v12H3zM2.5 4h19v4h-19zM10 12h4",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6",
  requests: "M4 5h16v12H9l-5 4zM8 9h8m-8 4h5",
  customers: "M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 20v-1a7 7 0 0 1 14 0v1z",
  settings: "M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-6 1v4",
  more: "M4 12h2m5 0h2m5 0h2",
};

const primary = [
  { href: "/admin", label: "Inicio", icon: "home" },
  { href: "/admin/pedidos", label: "Pedidos", icon: "orders" },
  { href: "/admin/inventario", label: "Inventario", icon: "inventory" },
] as const;

const secondary = [
  { href: "/admin/productos", label: "Productos", icon: "products" },
  { href: "/admin/productos#categorias", label: "Categorías", icon: "categories" },
  { href: "/admin/solicitudes", label: "Solicitudes", icon: "requests" },
  { href: "/admin/clientes", label: "Clientes", icon: "customers" },
  { href: "/admin/configuracion", label: "Configuración", icon: "settings" },
] as const;

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]} />
  </svg>;
}

export function WorkspaceNav({ mode, children }: { mode: "desktop" | "mobile"; children?: ReactNode }) {
  const pathname = usePathname();
  const more = useRef<HTMLDetailsElement>(null);
  const active = (href: string) => pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
  const link = (entry: (typeof primary | typeof secondary)[number]) => (
    <Link key={entry.href} href={entry.href} aria-current={active(entry.href) ? "page" : undefined}
      onClick={mode === "mobile" ? () => more.current?.removeAttribute("open") : undefined}>
      <Icon name={entry.icon} />
      <span>{entry.label}</span>
    </Link>
  );

  if (mode === "desktop") {
    return <nav className="workspace-nav" aria-label="Gestión del taller">{[...primary, ...secondary].map(link)}</nav>;
  }

  return (
    <nav className="admin-mobile-nav" aria-label="Gestión del taller">
      {primary.map(link)}
      <details ref={more} data-current={secondary.some(({ href }) => active(href)) || undefined}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !more.current?.open) return;
          more.current.open = false;
          more.current.querySelector("summary")?.focus();
        }}>
        <summary><Icon name="more" /><span>Más</span></summary>
        <div className="admin-more">{secondary.map(link)}{children}</div>
      </details>
    </nav>
  );
}
