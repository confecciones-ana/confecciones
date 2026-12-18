import express from "express";
import cors from "cors";
import helmet from "helmet";
import { adminBrand, adminCategories, adminProducts, adminUpload } from "./admin-catalog.js";
import { adminCustomers, adminInventory, adminOrders, dashboard } from "./admin-orders.js";
import { authRoutes, requireAdmin, requireAuth, signedIn } from "./auth.js";
import { orderHistory } from "./order-history.js";
import { catalogRoutes, publicConfig } from "./catalog.js";
import { config, frontendOrigin } from "./config.js";
import { db } from "./db.js";
import { HttpError, noStore, onError } from "./http.js";
import { mediaRoutes } from "./media.js";
import { adminRequests, customerRequests } from "./requests.js";

const app = express();
app.disable("x-powered-by");
if (config.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "same-site" } }));
app.use(cors({ origin(origin, callback) { callback(null, !origin || origin === frontendOrigin); }, maxAge: 600 }));
app.use(express.json({ limit: "128kb" }));
app.use("/api", noStore);

app.get("/api/health", async (_req, res) => {
  try {
    await db.query("select 1");
    res.json({ estado: "listo" });
  } catch {
    res.status(503).json({ error: "PostgreSQL no está disponible." });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/config", publicConfig);
app.use("/api/catalogo", catalogRoutes);
app.use("/api/solicitudes", customerRequests);
app.get("/api/pedidos/mios", requireAuth, async (req, res) => {
  const user = signedIn(req);
  if (user.rol !== "cliente") throw new HttpError(403, "Esta opción es exclusiva de clientes.");
  res.json(await orderHistory({ userId: user.id }, req.query.pagina));
});
app.use("/api/media", mediaRoutes);

const admin = express.Router();
admin.use(requireAuth, requireAdmin);
admin.use("/config", adminBrand);
admin.use("/categorias", adminCategories);
admin.use("/productos", adminProducts);
admin.use("/inventario", adminInventory);
admin.use("/clientes", adminCustomers);
admin.use("/solicitudes", adminRequests);
admin.use("/pedidos", adminOrders);
admin.use(dashboard);
app.use("/api/admin", admin);
app.post("/api/upload", requireAuth, requireAdmin, ...adminUpload);

app.use((_req, _res, next) => next(new HttpError(404, "La ruta no existe.")));
app.use(onError);

const server = app.listen(config.PORT, "0.0.0.0", () => console.log(`Taller de Doña Ana · API en el puerto ${config.PORT}`));
server.requestTimeout = 120_000;
server.headersTimeout = 20_000;
server.on("error", (error) => {
  console.error("La API no pudo iniciar", (error as NodeJS.ErrnoException).code ?? error.name);
  process.exitCode = 1;
  void db.end();
});

function stop() {
  const timer = setTimeout(() => process.exit(1), 12_000);
  timer.unref();
  server.close(() => { void db.end().finally(() => clearTimeout(timer)); });
}

process.once("SIGINT", stop);
process.once("SIGTERM", stop);
