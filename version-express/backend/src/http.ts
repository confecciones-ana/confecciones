import type { ErrorRequestHandler, Request, Response } from "express";
import multer from "multer";
import { z } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const id = z.union([z.string(), z.number().int().safe().transform(String)])
  .refine((value) => /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9_223_372_036_854_775_807n, "Identificador inválido.");

export const money = z.union([z.string().trim(), z.number().finite().transform(String)])
  .refine((value) => /^\d{1,12}(?:\.\d{1,2})?$/.test(value), "Ingresa un importe válido en COP.");
export const requiredText = (max: number) => z.string().trim().min(1).max(max);
export const optionalText = (max: number) => z.string().trim().max(max).default("");
export const fecha = z.iso.date();
export const blankToNull = (value: unknown) => value === "" || value === undefined ? null : value;
export const checked = z.union([z.boolean(), z.literal("true"), z.literal("false"), z.literal("on")])
  .transform((value) => value === true || value === "true" || value === "on");
export const stockMovement = z.enum(["entrada", "salida", "ajuste"]);
export const paymentMethod = z.enum(["efectivo", "transferencia", "nequi"]);
export const productState = z.enum(["publicado", "oculto", "baja"]);
export const orderState = z.enum(["pendiente", "confirmado", "en_proceso", "listo", "entregado", "cancelado"]);
export const requestState = z.enum(["enviada", "en_conversacion", "aceptada", "rechazada"]);

export function rowOr404<T>(row: T | undefined, label: string): T {
  if (!row) throw new HttpError(404, `${label} no existe.`);
  return row;
}

export function optionalFilter<T extends z.ZodType>(schema: T, value: unknown): z.output<T> | null {
  return value === "" || value === undefined ? null : schema.parse(value);
}

export function noStore(_request: Request, response: Response, next: () => void) {
  response.setHeader("Cache-Control", "private, no-store");
  next();
}

export const onError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    const field = issue?.path.join(".");
    return res.status(400).json({ error: field ? `Revisa el campo ${field}.` : "Revisa los datos ingresados." });
  }
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ error: error.code === "LIMIT_FILE_SIZE" ? "Cada foto puede pesar hasta 6 MB." : "Revisa el número de fotos y campos enviados." });
  }
  if (error && typeof error === "object" && "code" in error) {
    if (error.code === "23505") return res.status(409).json({ error: "Ya existe un registro con ese dato." });
    if (error.code === "23503" || error.code === "23001") return res.status(409).json({ error: "Hay registros relacionados. Reasígnalos antes de continuar." });
    if (error.code === "42501") return res.status(403).json({ error: "Esta cuenta no puede realizar esa operación." });
    if (error.code === "P0002") return res.status(404).json({ error: "El registro no existe." });
    if (["23514", "22003", "22023", "P0001"].includes(String(error.code))) {
      const detail = "message" in error && typeof error.message === "string" && /^TALLER: /.test(error.message)
        ? error.message.slice(8)
        : "La operación no cumple las reglas del taller. Revisa los datos, el saldo o las existencias.";
      return res.status(409).json({ error: detail });
    }
  }
  if (error && typeof error === "object" && "status" in error && error.status === 400) {
    return res.status(400).json({ error: "El contenido de la petición no es válido." });
  }
  console.error("Error interno en la API", error instanceof Error ? error.name : typeof error);
  return res.status(500).json({ error: "No se pudo completar la operación. Intenta de nuevo." });
};
