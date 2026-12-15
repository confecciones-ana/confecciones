CREATE TABLE pagos_anulaciones (
  pago_id bigint PRIMARY KEY REFERENCES pagos(id),
  usuario_id uuid NOT NULL REFERENCES usuarios(id),
  motivo text NOT NULL CHECK (length(btrim(motivo)) BETWEEN 1 AND 500),
  creada_en timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER pagos_anulaciones_inmutables BEFORE UPDATE OR DELETE OR TRUNCATE ON pagos_anulaciones
FOR EACH STATEMENT EXECUTE FUNCTION bloquear_modificacion_libro();

CREATE VIEW pagos_vigentes AS
SELECT p.* FROM pagos p
WHERE NOT EXISTS (SELECT 1 FROM pagos_anulaciones a WHERE a.pago_id = p.id);

CREATE OR REPLACE FUNCTION pedidos_antes_de_guardar()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  pagado numeric;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.estado = 'cancelado' THEN RAISE EXCEPTION 'No se puede crear un pedido cancelado' USING ERRCODE = '22023'; END IF;
    pagado := 0;
  ELSE
    IF OLD.estado = 'cancelado' AND NEW.estado <> 'cancelado' THEN
      RAISE EXCEPTION 'No se puede reabrir un pedido cancelado' USING ERRCODE = '22023';
    END IF;
    IF NEW.tipo <> OLD.tipo OR NEW.solicitud_id IS DISTINCT FROM OLD.solicitud_id THEN
      RAISE EXCEPTION 'No se puede modificar el origen del pedido' USING ERRCODE = '22023';
    END IF;
    IF pedido_descuenta_stock(OLD.tipo, OLD.estado) AND NEW.estado = 'pendiente' AND OLD.estado <> 'pendiente' THEN
      RAISE EXCEPTION 'No se puede volver a pendiente después de descontar stock' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(sum(monto), 0) INTO pagado FROM pagos_vigentes WHERE pedido_id = OLD.id;
  END IF;
  IF pagado > NEW.total THEN
    RAISE EXCEPTION 'El total no puede ser menor que los pagos registrados' USING ERRCODE = '22023';
  END IF;
  NEW.saldo := NEW.total - pagado;
  NEW.estado_pago := CASE WHEN NEW.saldo = 0 THEN 'pagado' WHEN pagado > 0 THEN 'abono' ELSE 'pendiente' END;
  IF NEW.estado = 'entregado' THEN
    NEW.fecha_entrega_real := coalesce(NEW.fecha_entrega_real, (now() AT TIME ZONE 'America/Bogota')::date);
  ELSIF NEW.estado <> 'cancelado' THEN
    NEW.fecha_entrega_real := NULL;
  END IF;
  IF NEW.estado <> 'cancelado' THEN NEW.motivo_cancelacion := ''; END IF;
  RETURN NEW;
END;
$$;
