import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { api, session } from "@/lib/api";
import type { Brand, LiveStatus } from "./types";
import { Workspace } from "./workspace";
import "./admin.css";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await session();
  if (!user) redirect("/login?destino=admin");
  if (user.rol !== "administradora") redirect("/catalogo");
  const [config, status] = await Promise.all([api<Brand>("/api/admin/config"), api<LiveStatus>("/api/admin/live-status")]);
  return <Workspace brand={config.nombre_comercial} initialStatus={status}>{children}</Workspace>;
}
