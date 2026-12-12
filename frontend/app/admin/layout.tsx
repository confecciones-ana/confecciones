import type { ReactNode } from "react";
import { requireOwner } from "@confecciones/backend/supabase";
import { RestoreSession } from "@/app/components/restore-session";
import { WorkshopMark } from "@/app/components/workshop-mark";
import { getBrand } from "@confecciones/backend/catalog";
import { WorkspaceNav } from "./workspace-nav";
import { signOut } from "@confecciones/backend/actions";
import "./admin.css";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireOwner();
  const brand = await getBrand();
  return (
    <div className="workspace-frame taller-admin">
      <RestoreSession />
      <aside className="workspace-sidebar">
        <WorkshopMark brand={brand} />
        <WorkspaceNav mode="desktop" />
        <form action={signOut}><button type="submit">Cerrar sesión</button></form>
      </aside>
      <div className="workspace-content">
        <header className="workspace-header">
          <span className="admin-desktop-heading">Gestión del taller</span>
          <strong className="admin-mobile-heading">{brand.name}</strong>
          <span className="admin-role">Propietaria</span>
        </header>
        <main className="workspace">{children}</main>
      </div>
      <WorkspaceNav mode="mobile">
        <form action={signOut}><button type="submit">Cerrar sesión</button></form>
      </WorkspaceNav>
    </div>
  );
}
