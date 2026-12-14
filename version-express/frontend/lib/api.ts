import { cache } from "react";
import { cookies } from "next/headers";

export const sessionCookie = "taller_session";

export type SessionUser = {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  rol: "administradora" | "cliente";
  activo: boolean;
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function backendUrl(path: string) {
  if (!path.startsWith("/api/") || path.includes("\\")) throw new Error("Ruta de API inválida");
  const base = process.env.API_BASE_URL || "http://127.0.0.1:4000";
  return new URL(path, base);
}

async function request<T>(path: string, init?: RequestInit, token?: string) {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let response: Response;
  try {
    response = await fetch(backendUrl(path), {
      ...init, headers, cache: "no-store", signal: AbortSignal.timeout(8000), redirect: "error",
    });
  } catch {
    throw new ApiError(503, "El taller no está disponible por el momento.");
  }
  const value = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, value?.error || "No se pudo completar la solicitud.");
  return value as T;
}

export function publicApi<T>(path: string, init?: RequestInit) {
  return request<T>(path, init);
}

export async function api<T>(path: string, init?: RequestInit) {
  const token = (await cookies()).get(sessionCookie)?.value;
  return request<T>(path, init, token);
}

export const session = cache(async () => {
  if (!(await cookies()).has(sessionCookie)) return null;
  try {
    return await api<SessionUser>("/api/auth/me");
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status)) return null;
    throw error;
  }
});
