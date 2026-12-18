export type Id = string;

export type Category = { id: Id; nombre: string; slug: string; orden: number; activa: boolean };
export type Photo = { id: Id; url: string; orden: number; es_principal?: boolean };
export type RequestSummary = {
  id: Id; numero: string; cliente: string; telefono: string; correo?: string;
  producto: string | null; producto_referencia_id: Id | null; descripcion: string;
  color: string; tela: string; talla_medidas: string; presupuesto: string | null;
  fecha_deseada: string | null; estado: string; motivo_rechazo?: string; leida_admin: boolean;
  creado_en: string; fotos?: Photo[];
  pedido_id?: Id | null; pedido_numero?: string | null;
};
export type LiveStatus = {
  solicitudes_nuevas: number; solicitudes_recientes: RequestSummary[];
  pedidos_urgentes: number; pedidos_vencidos: number; pedidos_hoy: number;
  pedidos_proximos: number; ventas_hoy: number; stock_bajo: number;
};
export type Product = {
  id: Id; codigo: string; categoria_id: Id; categoria?: string; nombre: string; descripcion: string;
  tipo_tela: string; color: string; talla: string; costo: string; precio_venta: string; stock_actual: number;
  stock_minimo: number; estado_publicacion: string; forzar_agotado: boolean; destacado: boolean; archivado: boolean;
  fotos?: Photo[];
};
export type Movement = {
  id: Id; producto_id: Id; producto?: string; tipo: string; cantidad: number; motivo: string;
  saldo_anterior: number; saldo_nuevo: number; fecha_hora: string;
};
export type Customer = { id: Id; nombre: string; telefono: string; correo: string | null; direccion?: string; notas?: string };
export type OrderItem = { id: Id; producto_id: Id | null; descripcion: string; cantidad: number; precio_unitario: string };
export type Payment = { id: Id; monto: string; forma_pago: string; fecha: string; nota: string;
  anulado_en?: string | null; motivo_anulacion?: string | null; anulado_por?: string | null };
export type Order = {
  id: Id; numero: string; cliente_id: Id; cliente?: string; telefono?: string; tipo: string;
  descripcion: string; fecha_recibido: string; fecha_requerida: string; urgente: boolean;
  estado: string; estado_pago: string; total: string; saldo: string; fecha_entrega_real: string | null;
  motivo_cancelacion?: string; items?: OrderItem[]; pagos?: Payment[]; adjuntos?: Photo[];
};
export type Brand = {
  nombre_comercial: string; subtitulo_editorial: string; logo_url: string; banner_url: string;
  color_primario: string; color_secundario: string; whatsapp: string; telefono: string;
  direccion: string; documento_rut: string; cuentas_pago_texto: string;
};
