import { NextResponse, type NextRequest } from "next/server";
import { shopDestination } from "@confecciones/backend/shop";
import { sessionClient } from "@confecciones/backend/supabase";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const destination = searchParams.get("destino");
  const db = await sessionClient();
  const result = db && (code
    ? await db.auth.exchangeCodeForSession(code)
    : tokenHash && await db.auth.verifyOtp({ token_hash: tokenHash, type: "email" }));
  if (result && !result.error) return NextResponse.redirect(new URL(shopDestination(destination), request.url));

  const retry = new URL("/cuenta", request.url);
  retry.searchParams.set("estado", "confirmacion");
  if (destination === "pedido") retry.searchParams.set("destino", "pedido");
  return NextResponse.redirect(retry);
}
