import "dotenv/config";
import { resolve } from "node:path";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  TALLER_DEMO: z.enum(["0", "1"]).default("0"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_URL: z.url().default("http://localhost:3100"),
  DATABASE_URL: z.string().regex(/^postgres(?:ql)?:\/\//),
  DATABASE_SSL: z.enum(["disable", "require"]).default("disable"),
  JWT_SECRET: z.string().min(32),
  TRUST_PROXY: z.enum(["0", "1"]).default("0"),
  UPLOAD_DIR: z.string().default("uploads"),
  CLOUDINARY_CLOUD_NAME: z.string().default(""),
  CLOUDINARY_API_KEY: z.string().default(""),
  CLOUDINARY_API_SECRET: z.string().default(""),
  SMTP_URL: z.string().default(""),
  SMTP_FROM: z.string().default(""),
});

const result = envSchema.safeParse(process.env);
if (!result.success) {
  throw new Error(`Variables de entorno inválidas: ${result.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
}

export const config = result.data;
export const frontendOrigin = new URL(config.FRONTEND_URL).origin;
export const uploadDir = resolve(config.UPLOAD_DIR);
export const hasCloudinary = Boolean(config.CLOUDINARY_CLOUD_NAME && config.CLOUDINARY_API_KEY && config.CLOUDINARY_API_SECRET);

if (config.NODE_ENV === "production" && !hasCloudinary && config.TALLER_DEMO !== "1") {
  throw new Error("Configura las tres variables CLOUDINARY_* para conservar imágenes en producción.");
}
