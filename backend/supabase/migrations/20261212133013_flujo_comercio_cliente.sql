begin;

create schema checkout_private;
revoke all on schema checkout_private from public;
grant usage on schema checkout_private to authenticated;

create table public.customer_profiles (
  user_id uuid primary key references auth.users on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 1 and 120),
  whatsapp text not null check (whatsapp ~ '^\+[1-9][0-9]{9,14}$'),
  created_at timestamptz not null default now()
);

alter table public.orders
  alter column customer_id drop not null,
  alter column due_date drop not null,
  add column source text not null default 'manual' check (source in ('manual', 'catalogo')),
  add column customer_user_id uuid references public.customer_profiles(user_id),
  add column checkout_idempotency_key uuid,
  add column confirmed_at timestamptz,
  add column amount_paid numeric(12,2) not null default 0,
  add column payment_status text not null default 'pendiente' check (payment_status in ('pendiente', 'abonado', 'pagado')),
  add constraint orders_customer_source check (
    (source = 'manual' and customer_id is not null and due_date is not null
      and customer_user_id is null and checkout_idempotency_key is null and confirmed_at is null)
    or (source = 'catalogo' and customer_id is null and customer_user_id is not null
      and checkout_idempotency_key is not null)
  ),
  add constraint orders_payment_balance check (amount_paid >= 0 and amount_paid <= price),
  add constraint orders_payment_status_matches_balance check (
    payment_status = case when amount_paid = 0 then 'pendiente'
      when amount_paid < price then 'abonado' else 'pagado' end
  ),
  add constraint orders_checkout_idempotency unique (customer_user_id, checkout_idempotency_key);

create index orders_customer_history on public.orders (customer_user_id, received_date desc, id desc)
where customer_user_id is not null;
create index orders_confirmed_catalog on public.orders (confirmed_at) where source = 'catalogo' and status <> 'cancelado';

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders on delete restrict,
  product_id bigint not null references public.products on delete restrict,
  code text not null,
  name text not null,
  size text not null,
  color text not null,
  quantity integer not null check (quantity between 1 and 99),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  unique (order_id, product_id)
);
create index order_items_product on public.order_items (product_id);

create table public.order_payments (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  received_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  idempotency_key uuid,
  unique (order_id, idempotency_key)
);

alter table public.stock_movements
  add column order_id bigint references public.orders on delete restrict,
  add column actor_id uuid references auth.users on delete set null;
create index stock_movements_order on public.stock_movements (order_id) where order_id is not null;

create or replace function public.move_stock(product bigint, amount integer, reason text, movement_date date)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  available integer;
begin
  if not public.is_owner() then
    raise exception 'Permiso insuficiente' using errcode = '42501';
  end if;
  if amount is null or amount = 0 then
    raise exception 'Indica una cantidad mayor que cero' using errcode = '22023';
  end if;
  select stock into available from public.products where id = product and not archived for update;
  if not found then
    raise exception 'Producto no encontrado' using errcode = '22023';
  end if;
  if available + amount < 0 then
    raise exception 'Existencias insuficientes' using errcode = '22023';
  end if;
  update public.products set stock = available + amount where id = product;
  insert into public.stock_movements (product_id, quantity, reason, movement_date, actor_id)
  values (product, amount, reason, movement_date, auth.uid());
end;
$$;

create table public.order_notifications (
  order_id bigint primary key references public.orders on delete restrict,
  status text not null default 'pendiente' check (status in ('pendiente', 'enviada', 'fallida')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index order_notifications_pending on public.order_notifications (next_attempt_at, order_id)
where status = 'pendiente';

create table public.custom_requests (
  id bigint generated always as identity primary key,
  customer_user_id uuid not null references public.customer_profiles(user_id),
  product_id bigint references public.products on delete set null,
  description text not null check (length(btrim(description)) between 1 and 2000),
  status text not null default 'recibida' check (status in ('recibida', 'en_revision', 'resuelta', 'cancelada')),
  created_at timestamptz not null default now()
);
create index custom_requests_customer_history on public.custom_requests (customer_user_id, created_at desc, id desc);
create index custom_requests_product on public.custom_requests (product_id) where product_id is not null;

alter table public.customer_profiles enable row level security;
alter table public.order_items enable row level security;
alter table public.order_payments enable row level security;
alter table public.order_notifications enable row level security;
alter table public.custom_requests enable row level security;
revoke all on public.customer_profiles, public.order_items, public.order_payments,
  public.order_notifications, public.custom_requests from public, anon, authenticated;
grant select on public.customer_profiles, public.order_items, public.order_payments,
  public.order_notifications, public.custom_requests to authenticated;
grant update (status) on public.custom_requests to authenticated;
grant select, update on public.order_notifications to service_role;

create policy customer_profile_read on public.customer_profiles for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_owner()));
create policy order_items_owner_read on public.order_items for select to authenticated
using ((select public.is_owner()));
create policy order_payments_owner_read on public.order_payments for select to authenticated
using ((select public.is_owner()));
create policy order_notifications_owner_read on public.order_notifications for select to authenticated
using ((select public.is_owner()));
create policy custom_requests_read on public.custom_requests for select to authenticated
using (customer_user_id = (select auth.uid()) or (select public.is_owner()));
create policy custom_requests_owner_update on public.custom_requests for update to authenticated
using ((select public.is_owner())) with check ((select public.is_owner()));

create or replace view public.catalog_products with (security_barrier = true) as
select p.id, p.code, p.name, p.description, p.fabric, p.color, p.size, p.price, p.photos,
       p.category_id, c.name as category,
       (p.stock > 0 and p.availability_override is not false) as available,
       case when p.availability_override is false then 0 else p.stock end as stock_available
from public.products p join public.categories c on c.id = p.category_id
where p.published and not p.archived;

create function checkout_private.create_signup_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  profile_name text := btrim(new.raw_user_meta_data ->> 'full_name');
  profile_whatsapp text := btrim(new.raw_user_meta_data ->> 'whatsapp');
begin
  if length(profile_name) between 1 and 120 and profile_whatsapp ~ '^\+[1-9][0-9]{9,14}$' then
    insert into public.customer_profiles (user_id, full_name, whatsapp)
    values (new.id, profile_name, profile_whatsapp);
  end if;
  return new;
end;
$$;

revoke execute on function checkout_private.create_signup_profile() from public, anon, authenticated;
create trigger create_signup_customer_profile after insert on auth.users
for each row execute function checkout_private.create_signup_profile();

create function checkout_private.save_customer_profile(p_full_name text, p_whatsapp text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Inicia sesión para guardar tu perfil.' using errcode = '42501';
  end if;
  if p_full_name is null or length(btrim(p_full_name)) not between 1 and 120
    or p_whatsapp is null or btrim(p_whatsapp) !~ '^\+[1-9][0-9]{9,14}$' then
    raise exception 'Indica tu nombre y un WhatsApp con indicativo internacional.' using errcode = '22023';
  end if;
  insert into public.customer_profiles (user_id, full_name, whatsapp)
  values (caller, btrim(p_full_name), btrim(p_whatsapp))
  on conflict (user_id) do update set full_name = excluded.full_name, whatsapp = excluded.whatsapp;
end;
$$;

create function checkout_private.create_customer_order(p_items jsonb, p_idempotency_key uuid)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  result bigint;
  cart jsonb;
  persisted_cart jsonb;
  order_total numeric := 0;
  order_lines jsonb := '[]';
  item record;
begin
  if caller is null then
    raise exception 'Inicia sesión para procesar el pedido.' using errcode = '42501';
  end if;
  -- This row lock serializes retries for the same customer without reserving stock.
  perform 1 from public.customer_profiles where user_id = caller for update;
  if not found then
    raise exception 'Completa tu perfil con un número de WhatsApp.' using errcode = '22023';
  end if;
  if p_idempotency_key is null or coalesce(jsonb_typeof(p_items), '') <> 'array' then
    raise exception 'El carrito no es válido.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'El carrito debe tener entre 1 y 50 productos.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as line(value)
    where jsonb_typeof(value) <> 'object'
      or coalesce(jsonb_typeof(value -> 'product_id'), '') <> 'number'
      or coalesce(value ->> 'product_id', '') !~ '^[1-9][0-9]{0,15}$'
      or coalesce(jsonb_typeof(value -> 'quantity'), '') <> 'number'
      or coalesce(value ->> 'quantity', '') !~ '^[1-9][0-9]?$'
      or (value ? 'expected_unit_price' and (
        jsonb_typeof(value -> 'expected_unit_price') <> 'number'
        or (value ->> 'expected_unit_price') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$'
      ))
  ) then
    raise exception 'El carrito contiene productos o cantidades no válidos.' using errcode = '22023';
  end if;
  if (select count(distinct value ->> 'product_id') from jsonb_array_elements(p_items) as line(value))
    <> jsonb_array_length(p_items) then
    raise exception 'Hay un producto repetido en el carrito.' using errcode = '22023';
  end if;

  select jsonb_agg(jsonb_build_array(line.product_id, line.quantity) order by line.product_id) into cart
  from jsonb_to_recordset(p_items) as line(product_id bigint, quantity integer);
  select id into result from public.orders
  where customer_user_id = caller and checkout_idempotency_key = p_idempotency_key;
  if found then
    select jsonb_agg(jsonb_build_array(product_id, quantity) order by product_id) into persisted_cart
    from public.order_items where order_id = result;
    if cart is distinct from persisted_cart then
      raise exception 'El carrito cambió. Revisa el carrito antes de continuar.' using errcode = '22023';
    end if;
    return result;
  end if;

  for item in
    select p.id, p.code, p.name, p.size, p.color, p.price, p.stock, line.quantity, line.expected_unit_price
    from jsonb_to_recordset(p_items) as line(product_id bigint, quantity integer, expected_unit_price numeric)
    join public.products p on p.id = line.product_id
    where p.published and not p.archived and p.availability_override is not false
    order by p.id for share of p
  loop
    if item.stock < item.quantity then
      raise exception 'Stock insuficiente o producto no disponible. Revisa el carrito.' using errcode = '22023';
    end if;
    if item.expected_unit_price is not null and item.expected_unit_price <> item.price then
      raise exception 'El precio cambió. Revisa el carrito antes de continuar.' using errcode = '22023';
    end if;
    order_total := order_total + item.price * item.quantity;
    order_lines := order_lines || jsonb_build_object(
      'product_id', item.id, 'code', item.code, 'name', item.name, 'size', item.size,
      'color', item.color, 'quantity', item.quantity, 'unit_price', item.price
    );
  end loop;
  if jsonb_array_length(order_lines) <> jsonb_array_length(p_items) then
    raise exception 'Stock insuficiente o producto no disponible. Revisa el carrito.' using errcode = '22023';
  end if;
  if order_total > 9999999999.99 then
    raise exception 'El total del carrito supera el máximo por pedido.' using errcode = '22023';
  end if;

  insert into public.orders (source, customer_user_id, checkout_idempotency_key, description, kind, received_date, price)
  values ('catalogo', caller, p_idempotency_key, 'Pedido de catálogo', 'otro',
    (now() at time zone 'America/Bogota')::date, order_total)
  returning id into result;

  insert into public.order_items (order_id, product_id, code, name, size, color, quantity, unit_price)
  select result, line.product_id, line.code, line.name, line.size, line.color, line.quantity, line.unit_price
  from jsonb_to_recordset(order_lines) as line(product_id bigint, code text, name text, size text,
    color text, quantity integer, unit_price numeric);
  insert into public.order_notifications (order_id) values (result);
  return result;
end;
$$;

create function checkout_private.customer_order_history(p_order_id bigint)
returns table (id bigint, description text, status public.order_status, received_date date,
  due_date date, delivered_date date, cancellation_reason text, price numeric, source text,
  confirmed_at timestamptz, payment_status text, amount_paid numeric, items jsonb)
language sql stable security definer set search_path = ''
as $$
  select o.id, o.description, o.status, o.received_date, o.due_date, o.delivered_date,
    o.cancellation_reason, o.price, o.source, o.confirmed_at, o.payment_status, o.amount_paid,
    coalesce((select jsonb_agg(jsonb_build_object('product_id', i.product_id, 'code', i.code,
      'name', i.name, 'size', i.size, 'color', i.color, 'quantity', i.quantity,
      'unit_price', i.unit_price) order by i.id) from public.order_items i where i.order_id = o.id), '[]')
  from public.orders o
  where o.customer_user_id = (select auth.uid()) and (p_order_id is null or o.id = p_order_id)
  order by o.received_date desc, o.id desc;
$$;

create function checkout_private.submit_custom_request(p_description text, p_product_id bigint)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  result bigint;
begin
  if caller is null then
    raise exception 'Inicia sesión para enviar una solicitud.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.customer_profiles where user_id = caller) then
    raise exception 'Completa tu perfil con un número de WhatsApp.' using errcode = '22023';
  end if;
  if p_description is null or length(btrim(p_description)) not between 1 and 2000 then
    raise exception 'Describe la prenda personalizada en un máximo de 2000 caracteres.' using errcode = '22023';
  end if;
  if p_product_id is not null and not exists (select 1 from public.catalog_products where id = p_product_id) then
    raise exception 'El producto de referencia no está disponible.' using errcode = '22023';
  end if;
  insert into public.custom_requests (customer_user_id, product_id, description)
  values (caller, p_product_id, btrim(p_description)) returning id into result;
  return result;
end;
$$;

create function checkout_private.confirm_catalog_order(p_order_id bigint, p_due_date date)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  current_order public.orders%rowtype;
  item record;
begin
  if not public.is_owner() then
    raise exception 'Permiso insuficiente.' using errcode = '42501';
  end if;
  select * into current_order from public.orders where id = p_order_id and source = 'catalogo' for update;
  if not found or current_order.status = 'cancelado' then
    raise exception 'El pedido no se puede confirmar.' using errcode = '22023';
  end if;
  if current_order.confirmed_at is not null then
    return;
  end if;
  if p_due_date < current_order.received_date then
    raise exception 'La fecha de entrega no puede ser anterior al pedido.' using errcode = '22023';
  end if;
  for item in
    select p.id, p.stock, p.archived, i.quantity
    from public.order_items i join public.products p on p.id = i.product_id
    where i.order_id = p_order_id order by p.id for update of p
  loop
    if item.stock < item.quantity or item.archived then
      raise exception 'No hay existencias suficientes para confirmar el pedido.' using errcode = '22023';
    end if;
    update public.products set stock = stock - item.quantity where id = item.id;
    insert into public.stock_movements (product_id, quantity, reason, movement_date, order_id, actor_id)
    values (item.id, -item.quantity, 'Confirmación del pedido ' || p_order_id,
      (now() at time zone 'America/Bogota')::date, p_order_id, auth.uid());
  end loop;
  update public.orders set confirmed_at = now(), due_date = coalesce(p_due_date, due_date) where id = p_order_id;
end;
$$;

create function checkout_private.enforce_order_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  item record;
begin
  new.payment_status := case when new.amount_paid = 0 then 'pendiente'
    when new.amount_paid < new.price then 'abonado' else 'pagado' end;

  if old.source <> 'catalogo' then
    return new;
  end if;
  if new.price is distinct from old.price or new.received_date is distinct from old.received_date
    or new.kind is distinct from old.kind or new.description is distinct from old.description then
    raise exception 'Los datos del pedido de catálogo provienen de los productos solicitados.' using errcode = '22023';
  end if;
  if old.status = 'cancelado' and new.status <> 'cancelado' then
    raise exception 'El pedido cancelado no se puede reabrir.' using errcode = '22023';
  end if;
  if new.confirmed_at is null and new.status not in ('recibido', 'cancelado') then
    raise exception 'Confirma el pedido antes de actualizar su estado.' using errcode = '22023';
  end if;
  if new.status = 'cancelado' and old.status <> 'cancelado' then
    if old.status = 'entregado' then
      raise exception 'No se puede cancelar un pedido entregado.' using errcode = '22023';
    end if;
    if old.amount_paid > 0 then
      raise exception 'El pedido tiene pagos registrados y requiere una revisión antes de cancelarlo.' using errcode = '22023';
    end if;
    if old.confirmed_at is not null then
      for item in
        select p.id, i.quantity
        from public.order_items i join public.products p on p.id = i.product_id
        where i.order_id = old.id order by p.id for update of p
      loop
        update public.products set stock = stock + item.quantity where id = item.id;
        insert into public.stock_movements (product_id, quantity, reason, movement_date, order_id, actor_id)
        values (item.id, item.quantity, 'Cancelación del pedido ' || old.id,
          (now() at time zone 'America/Bogota')::date, old.id, auth.uid());
      end loop;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function checkout_private.enforce_order_update() from public, anon, authenticated;
create trigger checkout_order_update before update on public.orders
for each row execute function checkout_private.enforce_order_update();

create function checkout_private.record_order_payment(p_order_id bigint, p_amount numeric, p_idempotency_key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  current_order public.orders%rowtype;
  recorded_amount numeric;
begin
  if not public.is_owner() then
    raise exception 'Permiso insuficiente.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 9999999999.99 or p_amount <> round(p_amount, 2) then
    raise exception 'Indica un monto de pago válido.' using errcode = '22023';
  end if;
  select * into current_order from public.orders where id = p_order_id for update;
  if not found or current_order.status = 'cancelado'
    or (current_order.source = 'catalogo' and current_order.confirmed_at is null) then
    raise exception 'El pedido no admite pagos en su estado actual.' using errcode = '22023';
  end if;
  if p_idempotency_key is not null then
    select amount into recorded_amount from public.order_payments
    where order_id = p_order_id and idempotency_key = p_idempotency_key;
    if found then
      if recorded_amount <> p_amount then
        raise exception 'El monto difiere del pago que ya se registró.' using errcode = '22023';
      end if;
      return;
    end if;
  end if;
  if p_amount > current_order.price - current_order.amount_paid then
    raise exception 'El monto supera el saldo pendiente.' using errcode = '22023';
  end if;
  insert into public.order_payments (order_id, amount, received_by, idempotency_key)
  values (p_order_id, p_amount, auth.uid(), p_idempotency_key);
  update public.orders set amount_paid = amount_paid + p_amount where id = p_order_id;
end;
$$;

-- Only the public invoker wrappers are exposed by the Data API.
create function public.save_customer_profile(p_full_name text, p_whatsapp text)
returns void language sql security invoker set search_path = ''
as $$ select checkout_private.save_customer_profile(p_full_name, p_whatsapp); $$;

create function public.create_customer_order(p_items jsonb, p_idempotency_key uuid)
returns bigint language sql security invoker set search_path = ''
as $$ select checkout_private.create_customer_order(p_items, p_idempotency_key); $$;

create function public.customer_order_history(p_order_id bigint default null)
returns table (id bigint, description text, status public.order_status, received_date date,
  due_date date, delivered_date date, cancellation_reason text, price numeric, source text,
  confirmed_at timestamptz, payment_status text, amount_paid numeric, items jsonb)
language sql stable security invoker set search_path = ''
as $$ select * from checkout_private.customer_order_history(p_order_id); $$;

create function public.submit_custom_request(p_description text, p_product_id bigint default null)
returns bigint language sql security invoker set search_path = ''
as $$ select checkout_private.submit_custom_request(p_description, p_product_id); $$;

create function public.confirm_catalog_order(p_order_id bigint, p_due_date date default null)
returns void language sql security invoker set search_path = ''
as $$ select checkout_private.confirm_catalog_order(p_order_id, p_due_date); $$;

create function public.record_order_payment(p_order_id bigint, p_amount numeric, p_idempotency_key uuid default null)
returns void language sql security invoker set search_path = ''
as $$ select checkout_private.record_order_payment(p_order_id, p_amount, p_idempotency_key); $$;

revoke execute on all functions in schema checkout_private from public, anon;
grant execute on function checkout_private.save_customer_profile(text, text),
  checkout_private.create_customer_order(jsonb, uuid), checkout_private.customer_order_history(bigint),
  checkout_private.submit_custom_request(text, bigint), checkout_private.confirm_catalog_order(bigint, date),
  checkout_private.record_order_payment(bigint, numeric, uuid) to authenticated;

revoke execute on function public.save_customer_profile(text, text), public.create_customer_order(jsonb, uuid),
  public.customer_order_history(bigint), public.submit_custom_request(text, bigint),
  public.confirm_catalog_order(bigint, date), public.record_order_payment(bigint, numeric, uuid) from public, anon;
grant execute on function public.save_customer_profile(text, text), public.create_customer_order(jsonb, uuid),
  public.customer_order_history(bigint), public.submit_custom_request(text, bigint), public.confirm_catalog_order(bigint, date),
  public.record_order_payment(bigint, numeric, uuid) to authenticated;

commit;
