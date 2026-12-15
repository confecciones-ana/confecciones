import { Router } from "express";
import { z } from "zod";
import { requireAuth, signedIn } from "./auth.js";
import { db, transaction } from "./db.js";
import { blankToNull, fecha, HttpError, id, money, optionalFilter, optionalText, requestState, requiredText, rowOr404 } from "./http.js";
import { attachedFiles, imageUpload, withImages } from "./media.js";
import { requestDateRange } from "./workshop-date.js";

export type RequestRecord = {
  id: string; numero: string; cliente_id: string; producto_referencia_id: string | null; producto: string | null;
  descripcion: string; color: string; tela: string; talla_medidas: string; presupuesto: string | null;
  fecha_deseada: string | null; estado: string; motivo_rechazo: string; leida_admin: boolean; creado_en: Date;
  fotos: { id: string; url: string; orden: number }[]; pedido_id: string | null; pedido_numero: string | null;
  cliente?: string; correo?: string | null; telefono?: string;
};

const fields = `s.*,p.nombre producto,o.id pedido_id,o.numero pedido_numero,
  coalesce((select jsonb_agg(jsonb_build_object('id',f.id::text,'url','/api/media/solicitudes/'||f.id::text,'orden',f.orden)
    order by f.orden,f.id) from solicitud_fotos f where f.solicitud_id=s.id),'[]') fotos`;
const from = `from solicitudes_pedido s join clientes c on c.id=s.cliente_id
  left join productos p on p.id=s.producto_referencia_id left join pedidos o on o.solicitud_id=s.id`;

const newRequest = z.object({
  producto_referencia_id: z.preprocess(blankToNull, id.nullable()),
  descripcion: requiredText(4000), color: optionalText(150), tela: optionalText(150), talla_medidas: optionalText(500),
  presupuesto: z.preprocess(blankToNull, money.nullable()), fecha_deseada: z.preprocess(blankToNull, fecha.nullable()),
});

export const customerRequests = Router();
customerRequests.use(requireAuth);

customerRequests.get("/mias", async (req, res) => {
  const { rows } = await db.query<RequestRecord>(`select ${fields} ${from} where c.usuario_id=$1 order by s.creado_en desc,s.id desc`, [signedIn(req).id]);
  res.json(rows);
});

customerRequests.post("/", imageUpload.array("fotos", 5), async (req, res) => {
  const user = signedIn(req);
  if (user.rol !== "cliente") throw new HttpError(403, "Ingresa con una cuenta de cliente para enviar solicitudes.");
  const input = newRequest.parse(req.body);
  const { min, max } = requestDateRange();
  if (input.fecha_deseada && (input.fecha_deseada < min || input.fecha_deseada > max)) {
    throw new HttpError(400, "Elige una fecha deseada entre mañana y los próximos 90 días.");
  }
  const files = attachedFiles(req);
  const request = await withImages(files, true, (sources) => transaction(async (client) => {
    const { rows: [customer] } = await client.query<{ id: string }>("select id from clientes where usuario_id=$1", [user.id]);
    if (!customer) throw new HttpError(409, "Completa el perfil de cliente para enviar la solicitud.");
    if (input.producto_referencia_id) {
      const { rowCount } = await client.query(`select p.id from productos p join categorias c on c.id=p.categoria_id
        where p.id=$1 and p.estado_publicacion='publicado' and not p.archivado and c.activa for share of p,c`, [input.producto_referencia_id]);
      if (!rowCount) throw new HttpError(404, "El producto de referencia ya no está disponible.");
    }
    const { rows: [created] } = await client.query<{ id: string }>(`insert into solicitudes_pedido
      (cliente_id,producto_referencia_id,descripcion,color,tela,talla_medidas,presupuesto,fecha_deseada)
      values($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [customer.id, input.producto_referencia_id, input.descripcion,
      input.color, input.tela, input.talla_medidas, input.presupuesto, input.fecha_deseada]);
    if (!created) throw new Error("No se devolvió la solicitud creada.");
    for (const [order, source] of sources.entries()) await client.query("insert into solicitud_fotos(solicitud_id,url,orden) values($1,$2,$3)", [created.id, source, order]);
    const { rows: [record] } = await client.query<RequestRecord>(`select ${fields} ${from} where s.id=$1`, [created.id]);
    return rowOr404(record, "La solicitud");
  }));
  res.status(201).json(request);
});

export const adminRequests = Router();
const adminFields = `${fields},c.nombre cliente,c.telefono,u.correo`;
const adminFrom = `${from} left join usuarios u on u.id=c.usuario_id`;

adminRequests.get("/", async (req, res) => {
  const estado = optionalFilter(requestState, req.query.estado);
  const { rows } = await db.query<RequestRecord>(`select ${adminFields} ${adminFrom} where ($1::text is null or s.estado=$1)
    order by s.creado_en desc,s.id desc`, [estado]);
  res.json(rows);
});

adminRequests.get("/:id", async (req, res) => {
  const { rows: [request] } = await db.query<RequestRecord>(`select ${adminFields} ${adminFrom} where s.id=$1`, [id.parse(req.params.id)]);
  res.json(rowOr404(request, "La solicitud"));
});

adminRequests.patch("/:id/leer", async (req, res) => {
  const { rows: [request] } = await db.query("update solicitudes_pedido set leida_admin=true where id=$1 returning id,leida_admin", [id.parse(req.params.id)]);
  res.json(rowOr404(request, "La solicitud"));
});

const updateRequest = z.object({ estado: requestState, motivo_rechazo: optionalText(1000) });

adminRequests.patch("/:id/estado", async (req, res) => {
  const key = id.parse(req.params.id);
  const input = updateRequest.parse(req.body);
  if (input.estado === "aceptada") throw new HttpError(409, "Para aceptar una solicitud, conviértela en pedido.");
  if (input.estado === "rechazada" && !input.motivo_rechazo) throw new HttpError(400, "Escribe el motivo del rechazo.");
  const updated = await transaction(async (client) => {
    const { rows: [current] } = await client.query<{ estado: string }>("select estado from solicitudes_pedido where id=$1 for update", [key]);
    if (rowOr404(current, "La solicitud").estado === "aceptada") throw new HttpError(409, "La solicitud ya se convirtió en un pedido.");
    const { rows: [request] } = await client.query("update solicitudes_pedido set estado=$2,motivo_rechazo=$3,leida_admin=true where id=$1 returning *", [key,
      input.estado, input.estado === "rechazada" ? input.motivo_rechazo : ""]);
    return rowOr404(request, "La solicitud");
  });
  res.json(updated);
});

const convert = z.object({ total: money, fecha_requerida: fecha, urgente: z.boolean().default(false) });

adminRequests.post("/:id/convertir-pedido", async (req, res) => {
  const { total, fecha_requerida, urgente } = convert.parse(req.body);
  const key = id.parse(req.params.id);
  const { rows: [order] } = await db.query("select * from convertir_solicitud($1,$2,$3,$4,$5)",
    [key, total, fecha_requerida, signedIn(req).id, urgente]).catch(async (error: unknown) => {
      if (!(error instanceof Error && "code" in error && error.code === "23505")) throw error;
      const existing = await db.query("select * from pedidos where solicitud_id=$1", [key]);
      if (!existing.rowCount) throw error;
      return existing;
    });
  res.status(200).json(rowOr404(order, "El pedido"));
});
