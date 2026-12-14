BEGIN;

DO $$
BEGIN
  IF coalesce(current_setting('taller.demo_admin_hash', true), '') = ''
    OR coalesce(current_setting('taller.demo_customer_hash', true), '') = '' THEN
    RAISE EXCEPTION 'Ejecuta npm run db:seed para cargar el catálogo de demostración con contraseñas configuradas.';
  END IF;
END;
$$;

INSERT INTO usuarios (nombre, correo, telefono, password_hash, rol, acepto_datos_en)
VALUES ('Ana · demostración', 'admin@donaana.com', '', current_setting('taller.demo_admin_hash'), 'administradora', now()),
       ('Cliente de demostración', 'cliente@correo.com', '573000000101', current_setting('taller.demo_customer_hash'), 'cliente', now())
ON CONFLICT (correo) DO NOTHING;

INSERT INTO clientes (usuario_id, nombre, telefono)
SELECT id, nombre, telefono FROM usuarios WHERE correo = 'cliente@correo.com' AND rol = 'cliente'
ON CONFLICT (usuario_id) DO NOTHING;

UPDATE config_negocio SET whatsapp = '573144408595' WHERE id = 1 AND whatsapp = '';

INSERT INTO categorias (nombre, slug, orden) VALUES
  ('Mascotas', 'mascotas', 1), ('Ajuares de bebé', 'ajuares-de-bebe', 2), ('Vestidos de dama', 'vestidos-de-dama', 3),
  ('Ropa de niña', 'ropa-de-nina', 4), ('Pijamas', 'pijamas', 5), ('Bolsas ecológicas', 'bolsas-ecologicas', 6)
ON CONFLICT (slug) DO NOTHING;

CREATE TEMP TABLE seed_articulos (
  categoria text, nombre text, descripcion text, tela text, color text, talla text, costo numeric,
  precio numeric, unidades integer, destacado boolean, fotos text[]
) ON COMMIT DROP;

INSERT INTO seed_articulos VALUES
  ('vestidos-de-dama', 'Vestido Alba', 'Vestido de corte amplio y cintura ajustable. Fotografías de referencia para la demostración.', 'Lino', 'Terracota', 'M', 49000, 128000, 5, true,
    ARRAY['1595777457583-95e059d581b8','1515886657613-9f3515b0c78f']),
  ('vestidos-de-dama', 'Vestido Jardín', 'Vestido ligero para ocasiones de día. Fotografías de referencia para la demostración.', 'Viscosa', 'Verde', 'S', 47000, 115000, 4, false,
    ARRAY['1515886657613-9f3515b0c78f','1595777457583-95e059d581b8']),
  ('pijamas', 'Pijama Calma', 'Conjunto de dos piezas con cintura suave. Fotografías de referencia para la demostración.', 'Algodón', 'Salvia', 'M', 32000, 78000, 8, true,
    ARRAY['1598554747436-c9293d6a588f','1489987707025-afc232f7ea0f']),
  ('pijamas', 'Pijama Nube', 'Conjunto liviano para estar en casa. Fotografías de referencia para la demostración.', 'Doble gasa', 'Marfil', 'L', 29000, 72000, 4, false,
    ARRAY['1489987707025-afc232f7ea0f','1598554747436-c9293d6a588f']),
  ('ajuares-de-bebe', 'Ajuar Primer Abrazo', 'Ajuar de fibras suaves para los primeros meses. Fotografías de referencia para la demostración.', 'Muselina', 'Crema', '0–3 meses', 35000, 85000, 5, true,
    ARRAY['1519689680058-324335c77eba','1566207474742-de921626ad0c']),
  ('ropa-de-nina', 'Blusa Amelia', 'Blusa holgada con acabado suave. Fotografías de referencia para la demostración.', 'Algodón', 'Rosa', '6', 21000, 55000, 2, false,
    ARRAY['1596755094514-f87e34085b2c','1576566588028-4147f3842f27']),
  ('bolsas-ecologicas', 'Bolsa Mercado', 'Bolsa reutilizable de base reforzada. Fotografías de referencia para la demostración.', 'Lona', 'Natural', 'Única', 13500, 35000, 9, true,
    ARRAY['1553062407-98eeb64c6a62','1483985988355-763728e1935b']),
  ('mascotas', 'Pañuelo Paseo', 'Pañuelo ajustable por nudo. Fotografías de referencia para la demostración.', 'Algodón tejido', 'Oliva', 'M', 6500, 24000, 4, false,
    ARRAY['1551488831-00ddcb6c6bd3','1551232864-3f0890e580d9']);

CREATE TEMP TABLE seed_productos ON COMMIT DROP AS
WITH insertados AS (
  INSERT INTO productos (categoria_id, nombre, descripcion, tipo_tela, color, talla, costo, precio_venta, estado_publicacion, destacado)
  SELECT c.id, s.nombre, s.descripcion, s.tela, s.color, s.talla, s.costo, s.precio, 'publicado', s.destacado
  FROM seed_articulos s JOIN categorias c ON c.slug = s.categoria
  WHERE NOT EXISTS (SELECT 1 FROM productos p WHERE p.categoria_id = c.id AND p.nombre = s.nombre)
  RETURNING id, nombre
)
SELECT i.id, s.unidades, s.fotos FROM insertados i JOIN seed_articulos s ON s.nombre = i.nombre;

INSERT INTO producto_fotos (producto_id, url, orden, es_principal)
SELECT p.id, 'https://images.unsplash.com/photo-' || photo || '?auto=format&fit=crop&w=900&q=80', position - 1, position = 1
FROM seed_productos p CROSS JOIN LATERAL unnest(p.fotos) WITH ORDINALITY AS f(photo, position);

SELECT registrar_movimiento(p.id, 'entrada', p.unidades, 'Existencias iniciales de demostración', u.id)
FROM seed_productos p CROSS JOIN usuarios u WHERE u.correo = 'admin@donaana.com' AND u.rol = 'administradora';

COMMIT;
