import { NextRequest, NextResponse } from "next/server";
import { backendUrl, sessionCookie } from "@/lib/api";

const uploadLimit = 4_000_000;
const authPaths = ["/api/auth/login", "/api/auth/register", "/api/auth/profile"];

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  if (!path.length || path.some((segment) => /[/\\]/.test(segment) || segment === "." || segment === "..")) {
    return NextResponse.json({ error: "Ruta inválida." }, { status: 400 });
  }
  const pathname = "/api/" + path.map(encodeURIComponent).join("/");
  const isMutation = !["GET", "HEAD"].includes(request.method);
  const cookie = { httpOnly: true, secure: request.nextUrl.protocol === "https:" || Boolean(process.env.VERCEL), sameSite: "lax", path: "/" } as const;
  if (isMutation) {
    const origin = request.headers.get("origin");
    if ((origin && origin !== request.nextUrl.origin) || request.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ error: "Origen no autorizado." }, { status: 403 });
    }
  }

  if (pathname === "/api/auth/logout" && request.method === "POST") {
    const response = NextResponse.json({ ok: true });
    response.cookies.set(sessionCookie, "", { ...cookie, maxAge: 0 });
    return response;
  }

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  const token = request.cookies.get(sessionCookie)?.value;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let upstream: Response;
  try {
    let body: ArrayBuffer | undefined;
    if (isMutation && request.body) {
      if (Number(request.headers.get("content-length")) > uploadLimit) {
        return NextResponse.json({ error: "La carga supera 4 MB. Reduce el tamaño de las fotos." }, { status: 413 });
      }
      body = await request.arrayBuffer();
      if (body.byteLength > uploadLimit) {
        return NextResponse.json({ error: "La carga supera 4 MB. Reduce el tamaño de las fotos." }, { status: 413 });
      }
    }
    upstream = await fetch(backendUrl(pathname + request.nextUrl.search), {
      method: request.method, headers, body, cache: "no-store", signal: AbortSignal.timeout(25000), redirect: "error",
    });
  } catch {
    return NextResponse.json({ error: "El servidor del taller no está disponible." }, { status: 503 });
  }

  if (upstream.ok && authPaths.includes(pathname) && request.method === "POST") {
    const { token: jwt, ...result } = await upstream.json();
    const response = NextResponse.json(result, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
    if (typeof jwt === "string") response.cookies.set(sessionCookie, jwt, { ...cookie, maxAge: 60 * 60 * 8 });
    return response;
  }

  const responseHeaders = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  const mediaType = upstream.headers.get("content-type");
  if (mediaType) responseHeaders.set("content-type", mediaType);
  return new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
