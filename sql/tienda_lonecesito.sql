-- MAS Web · TIENDAS con carrito (lo necesito. y las que vengan).
-- Supabase GLOBAL de MAS (mpfrcnrdlyjmrlxpttrb). Correr UNA vez en SQL Editor.
-- Necesita lo de Mal Parida ya corrido (mal-parida/sql/tiendas.sql: tienda_sitios, tienda_admins,
-- tienda_versiones, tienda_es_admin, bucket 'tiendas'). Se puede volver a correr sin romper nada.
--
-- Qué agrega:
--   tienda_stock     stock por producto (aparte del contenido, así guardar textos no pisa ventas)
--   tienda_reservas  lo que cada visitante tiene en el carrito (se vence solo)
--   tienda_pedidos   pedidos; el TOTAL lo calcula la base, no el navegador
--   tienda_secretos  Access Token de Mercado Pago de cada tienda (nadie lo lee desde la web)
-- La web pública solo entra por las funciones tienda_ocupado / tienda_reservar / tienda_pedir.

create table if not exists public.tienda_stock (
  tienda_id   text not null references public.tienda_sitios(id) on delete cascade,
  producto    text not null,
  stock       int  not null default 0 check (stock >= 0),
  actualizado timestamptz not null default now(),
  primary key (tienda_id, producto)
);

create table if not exists public.tienda_reservas (
  tienda_id text not null references public.tienda_sitios(id) on delete cascade,
  sesion    text not null,
  producto  text not null,
  cant      int  not null check (cant > 0),
  vence     timestamptz not null,
  primary key (tienda_id, sesion, producto)
);

create table if not exists public.tienda_pedidos (
  id           bigserial primary key,
  tienda_id    text not null references public.tienda_sitios(id) on delete cascade,
  creado       timestamptz not null default now(),
  actualizado  timestamptz not null default now(),
  sesion       text,
  nombre       text not null,
  celular      text,
  direccion    text,
  notas        text,
  items        jsonb not null,             -- [{id, nombre, cant, precio}]
  entrega      text not null,              -- retiro | envio
  pago         text not null,              -- efectivo | transferencia | tarjeta | web
  pago_detalle text,
  subtotal     numeric not null,
  envio        numeric not null default 0,
  recargo      numeric not null default 0,
  total        numeric not null,
  estado       text not null default 'pendiente'
               check (estado in ('pendiente','esperando_pago','pagado','confirmado','entregado','cancelado')),
  stock_descontado boolean not null default false,
  mp_pago_id   text,
  mp_estado    text
);
do $$ begin   -- que el primer pedido sea el N° 1001 (solo si todavía no hay pedidos)
  if not exists (select 1 from public.tienda_pedidos) then alter sequence public.tienda_pedidos_id_seq restart with 1001; end if;
end $$;
create index if not exists tienda_pedidos_tienda on public.tienda_pedidos (tienda_id, creado desc);

create table if not exists public.tienda_secretos (
  tienda_id         text primary key references public.tienda_sitios(id) on delete cascade,
  mp_access_token   text,
  mp_webhook_secret text
);

alter table public.tienda_stock    enable row level security;
alter table public.tienda_reservas enable row level security;
alter table public.tienda_pedidos  enable row level security;
alter table public.tienda_secretos enable row level security;   -- sin políticas: solo el servidor (service_role)

-- Panel: el admin de la tienda ve y cambia su stock y ve sus pedidos. Los pedidos cambian de estado solo por tienda_estado().
drop policy if exists tienda_stock_admin on public.tienda_stock;
create policy tienda_stock_admin on public.tienda_stock for all to authenticated
  using (public.tienda_es_admin(tienda_id)) with check (public.tienda_es_admin(tienda_id));
drop policy if exists tienda_pedidos_admin on public.tienda_pedidos;
create policy tienda_pedidos_admin on public.tienda_pedidos for select to authenticated
  using (public.tienda_es_admin(tienda_id));
grant select, insert, update on public.tienda_stock to authenticated;
grant select on public.tienda_pedidos to authenticated;

-- ---------- precios (MISMA cuenta que calcular() en datos.js) ----------
create or replace function public.tienda_hoy() returns text language sql stable as $$
  select to_char(now() at time zone 'America/Argentina/Cordoba', 'MM-DD');
$$;

create or replace function public.tienda_num(v text) returns numeric language sql immutable as $$
  select case when v ~ '^\s*-?[0-9]+([.,][0-9]+)?\s*$' then replace(trim(v), ',', '.')::numeric else 0 end;
$$;

create or replace function public.tienda_descuento(c jsonb, cat text) returns numeric language sql stable as $$
  select coalesce(max(public.tienda_num(p->>'desc')), 0)
  from jsonb_array_elements(coalesce(c->'promos', '[]'::jsonb)) p
  where coalesce((p->>'activa')::boolean, false)
    and coalesce(p->>'desde', '') <> '' and coalesce(p->>'hasta', '') <> ''
    and case when p->>'desde' <= p->>'hasta'
             then public.tienda_hoy() between p->>'desde' and p->>'hasta'
             else public.tienda_hoy() >= p->>'desde' or public.tienda_hoy() <= p->>'hasta' end
    and (jsonb_array_length(coalesce(p->'cats', '[]'::jsonb)) = 0 or (p->'cats') ? cat);
$$;

-- Minutos que se guarda el carrito. Un pedido por WhatsApp (sin celular) aparta ese mismo tiempo: si no se confirma, se libera.
create or replace function public.tienda_minutos(t text) returns int language sql stable as $$
  select greatest(5, least(120, coalesce(nullif(public.tienda_num((select contenido->>'reservaMin' from public.tienda_sitios where id = t)), 0), 20)::int));
$$;

-- ---------- lo que está ocupado (stock, carritos de otros, pedidos sin cerrar) ----------
create or replace function public.tienda_ocupado(t text, s text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  delete from tienda_reservas where vence < now();
  return jsonb_build_object(
    'stock', coalesce((select jsonb_object_agg(producto, stock) from tienda_stock where tienda_id = t), '{}'::jsonb),
    'otros', coalesce((select jsonb_object_agg(producto, n) from (
        select producto, sum(n)::int n from (
          select producto, cant n from tienda_reservas where tienda_id = t and sesion <> coalesce(s, '')
          union all
          select i->>'id', (i->>'cant')::int from tienda_pedidos p, jsonb_array_elements(p.items) i
           where p.tienda_id = t and not p.stock_descontado
             and ((p.estado = 'pendiente' and (coalesce(p.celular, '') <> '' or p.creado > now() - make_interval(mins => public.tienda_minutos(t)))) or (p.estado = 'esperando_pago' and p.creado > now() - interval '30 minutes'))
        ) x group by producto) y), '{}'::jsonb),
    'mio', coalesce((select jsonb_object_agg(producto, jsonb_build_object('cant', cant, 'vence', vence))
                       from tienda_reservas where tienda_id = t and sesion = s), '{}'::jsonb),
    'ahora', now());
end $$;

-- ---------- poner/quitar del carrito (cant = cuántos quiero en total de ese producto) ----------
create or replace function public.tienda_reservar(t text, s text, pid text, cantidad int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st int; ot int; n int; mins int; v timestamptz; c jsonb;
begin
  if s is null or length(s) < 8 or length(s) > 64 then raise exception 'Sesión inválida'; end if;
  if cantidad is null or cantidad < 0 or cantidad > 50 then raise exception 'Cantidad inválida'; end if;
  select contenido into c from tienda_sitios where id = t;
  if not found then raise exception 'Tienda inexistente'; end if;
  if cantidad > 0 and not exists (select 1 from jsonb_array_elements(c->'productos') p
                               where p->>'id' = pid and not coalesce((p->>'oculto')::boolean, false)) then
    raise exception 'Ese producto ya no está a la venta';
  end if;
  if (select count(*) from tienda_reservas where tienda_id = t and sesion = s and producto <> pid) >= 30 then
    raise exception 'Demasiados productos en el carrito';
  end if;
  mins := greatest(5, least(120, coalesce(nullif(public.tienda_num(c->>'reservaMin'), 0), 20)::int));
  perform 1 from tienda_stock where tienda_id = t and producto = pid for update;   -- de a uno por producto
  delete from tienda_reservas where vence < now();
  select coalesce((select stock from tienda_stock where tienda_id = t and producto = pid), 0) into st;
  select coalesce(sum(r.cant), 0) into ot from tienda_reservas r where r.tienda_id = t and r.producto = pid and r.sesion <> s;
  ot := ot + coalesce((select sum((i->>'cant')::int) from tienda_pedidos p, jsonb_array_elements(p.items) i
           where p.tienda_id = t and i->>'id' = pid and not p.stock_descontado
             and ((p.estado = 'pendiente' and (coalesce(p.celular, '') <> '' or p.creado > now() - make_interval(mins => public.tienda_minutos(t)))) or (p.estado = 'esperando_pago' and p.creado > now() - interval '30 minutes'))), 0);
  n := greatest(0, least(cantidad, st - ot));
  v := now() + make_interval(mins => mins);
  if n = 0 then
    delete from tienda_reservas where tienda_id = t and sesion = s and producto = pid;
  else
    insert into tienda_reservas (tienda_id, sesion, producto, cant, vence) values (t, s, pid, n, v)
      on conflict (tienda_id, sesion, producto) do update set cant = excluded.cant, vence = excluded.vence;
  end if;
  update tienda_reservas set vence = v where tienda_id = t and sesion = s;   -- tocar el carrito renueva todo
  return public.tienda_ocupado(t, s);
end $$;

-- ---------- hacer el pedido con lo que hay en el carrito ----------
-- d: {nombre, celular, direccion, notas, entrega:'retiro'|'envio', pago:'efectivo'|'transferencia'|'tarjeta'|'web', tarjeta: índice}
create or replace function public.tienda_pedir(t text, s text, d jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c jsonb; it jsonb := '[]'::jsonb; sub numeric := 0; env numeric := 0; rec numeric := 0; tot numeric;
        r record; pr jsonb; precio numeric; ent text; pg text; det text; tj jsonb; nom text; est text; nid bigint;
begin
  nom := left(trim(coalesce(d->>'nombre', '')), 80);
  if nom = '' then raise exception 'Falta el nombre'; end if;
  if (select count(*) from tienda_pedidos where tienda_id = t and sesion = s and creado > now() - interval '1 hour') >= 5 then
    raise exception 'Hiciste muchos pedidos seguidos. Escribinos por WhatsApp.';
  end if;
  select contenido into c from tienda_sitios where id = t;
  if not found then raise exception 'Tienda inexistente'; end if;
  -- el celular solo hace falta si la tienda no tiene WhatsApp cargado o si paga en la página
  if (coalesce(c#>>'{contacto,whatsapp}', '') !~ '[0-9]' or d->>'pago' = 'web')
     and length(regexp_replace(coalesce(d->>'celular', ''), '\D', '', 'g')) < 8 then raise exception 'Falta el celular'; end if;
  delete from tienda_reservas where vence < now();

  for r in select producto, cant from tienda_reservas where tienda_id = t and sesion = s order by producto loop
    select p into pr from jsonb_array_elements(c->'productos') p where p->>'id' = r.producto;
    if pr is null then continue; end if;
    precio := round(public.tienda_num(pr->>'precio') * (1 - public.tienda_descuento(c, pr->>'cat') / 100));
    it := it || jsonb_build_array(jsonb_build_object('id', r.producto, 'nombre', pr->>'nombre', 'cant', r.cant, 'precio', precio));
    sub := sub + precio * r.cant;
  end loop;
  if jsonb_array_length(it) = 0 then
    raise exception 'Tu carrito está vacío o se venció la reserva. Volvé a agregar los productos.';
  end if;

  ent := case when d->>'entrega' = 'envio' and coalesce((c#>>'{entrega,envio}')::boolean, true) then 'envio' else 'retiro' end;
  if ent = 'envio' then
    if length(trim(coalesce(d->>'direccion', ''))) < 6 then raise exception 'Falta la dirección de envío'; end if;
    if not coalesce((c#>>'{entrega,aCoordinar}')::boolean, true) then env := round(public.tienda_num(c#>>'{entrega,costoEnvio}')); end if;
  end if;

  pg := d->>'pago';
  if pg = 'efectivo' and coalesce((c#>>'{pagos,efectivo}')::boolean, true) then null;
  elsif pg = 'transferencia' and coalesce((c#>>'{pagos,transferencia}')::boolean, true) then null;
  elsif pg = 'tarjeta' and coalesce((c#>>'{pagos,tarjeta}')::boolean, true) then
    tj := (c#>'{pagos,tarjetas}') -> coalesce(public.tienda_num(d->>'tarjeta')::int, 0);
    if tj is null then raise exception 'Elegí la tarjeta'; end if;
    rec := round((sub + env) * public.tienda_num(tj->>'recargo') / 100);
    det := tj->>'nombre';
  elsif pg = 'web' and coalesce((c#>>'{pagos,web}')::boolean, false) then
    rec := round((sub + env) * public.tienda_num(c#>>'{pagos,recargoWeb}') / 100);
    det := 'Tarjeta en la página (Mercado Pago)';
  else
    raise exception 'Esa forma de pago no está disponible';
  end if;

  tot := sub + env + rec;
  est := case when pg = 'web' then 'esperando_pago' else 'pendiente' end;
  insert into tienda_pedidos (tienda_id, sesion, nombre, celular, direccion, notas, items, entrega, pago, pago_detalle,
                              subtotal, envio, recargo, total, estado)
  values (t, s, nom, left(d->>'celular', 30), case when ent = 'envio' then left(d->>'direccion', 200) end, left(d->>'notas', 500),
          it, ent, pg, det, sub, env, rec, tot, est)
  returning id into nid;
  delete from tienda_reservas where tienda_id = t and sesion = s;   -- ahora lo aparta el pedido
  return jsonb_build_object('id', nid, 'creado', now(), 'nombre', nom, 'celular', d->>'celular', 'direccion', d->>'direccion',
    'notas', d->>'notas', 'items', it, 'entrega', ent, 'pago', pg, 'pago_detalle', det,
    'subtotal', sub, 'envio', env, 'recargo', rec, 'total', tot, 'estado', est);
end $$;

-- ---------- stock: descontar / devolver lo de un pedido (interna) ----------
create or replace function public.tienda_mover_stock(pid bigint, signo int) returns void
language plpgsql security definer set search_path = public as $$
declare p tienda_pedidos; i jsonb;
begin
  select * into p from tienda_pedidos where id = pid;
  for i in select * from jsonb_array_elements(p.items) loop
    insert into tienda_stock (tienda_id, producto, stock) values (p.tienda_id, i->>'id', greatest(0, signo * (i->>'cant')::int))
      on conflict (tienda_id, producto) do update set stock = greatest(0, tienda_stock.stock + signo * (i->>'cant')::int), actualizado = now();
  end loop;
  update tienda_pedidos set stock_descontado = (signo < 0) where id = pid;
end $$;

-- ---------- panel: cambiar el estado de un pedido ----------
create or replace function public.tienda_estado(pid bigint, nuevo text) returns void
language plpgsql security definer set search_path = public as $$
declare p tienda_pedidos; falta text;
begin
  select * into p from tienda_pedidos where id = pid for update;
  if not found or not public.tienda_es_admin(p.tienda_id) then raise exception 'Sin permiso'; end if;
  if nuevo not in ('pendiente', 'confirmado', 'entregado', 'cancelado') then raise exception 'Estado inválido'; end if;
  if nuevo in ('confirmado', 'entregado') and not p.stock_descontado then
    perform 1 from tienda_stock where tienda_id = p.tienda_id and producto in (select i->>'id' from jsonb_array_elements(p.items) i) order by producto for update;
    select i->>'nombre' into falta from jsonb_array_elements(p.items) i
      left join tienda_stock k on k.tienda_id = p.tienda_id and k.producto = i->>'id'
     where coalesce(k.stock, 0) < (i->>'cant')::int limit 1;
    if falta is not null then raise exception 'Ya no queda stock de %', falta; end if;
    perform public.tienda_mover_stock(pid, -1);
  end if;
  if nuevo in ('cancelado', 'pendiente') and p.stock_descontado then perform public.tienda_mover_stock(pid, 1); end if;
  update tienda_pedidos set estado = case when nuevo = 'confirmado' and p.estado = 'entregado' and p.mp_estado = 'approved' then 'pagado' else nuevo end,
                            actualizado = now() where id = pid;
end $$;

-- ---------- Mercado Pago: lo llama SOLO el servidor (funciones mp-pago y mp-webhook) ----------
create or replace function public.tienda_marcar_pagado(pid bigint, mp_id text, monto numeric, mp_est text) returns text
language plpgsql security definer set search_path = public as $$
declare p tienda_pedidos;
begin
  select * into p from tienda_pedidos where id = pid for update;
  if not found then raise exception 'Pedido inexistente'; end if;
  update tienda_pedidos set mp_pago_id = mp_id, mp_estado = mp_est, actualizado = now() where id = pid;
  if mp_est = 'approved' and monto >= p.total - 1 and p.estado in ('esperando_pago', 'pendiente', 'cancelado') then
    if not p.stock_descontado then perform public.tienda_mover_stock(pid, -1); end if;
    update tienda_pedidos set estado = 'pagado' where id = pid;
    return 'pagado';
  end if;
  return p.estado;
end $$;

-- permisos de las funciones
revoke execute on function public.tienda_ocupado(text, text), public.tienda_reservar(text, text, text, int),
  public.tienda_pedir(text, text, jsonb), public.tienda_mover_stock(bigint, int), public.tienda_estado(bigint, text),
  public.tienda_marcar_pagado(bigint, text, numeric, text) from public;
grant execute on function public.tienda_ocupado(text, text), public.tienda_reservar(text, text, text, int),
  public.tienda_pedir(text, text, jsonb) to anon, authenticated;
grant execute on function public.tienda_estado(bigint, text) to authenticated;
grant execute on function public.tienda_marcar_pagado(bigint, text, numeric, text) to service_role;

-- ---------- alta de lo necesito. ----------
-- El contenido arranca con los productos (la base necesita conocerlos para calcular precios); el resto sale de contenido.js.
insert into public.tienda_sitios (id, nombre, contenido) values ('lonecesito', 'lo necesito.', '{"aviso":"","portada":{"lema":"Marroquinería y más ♥","titulo":"No lo quiero,","titulo2":"LO NECESITO.","texto":"Mochilas, carteras, billeteras, bolsos, accesorios y más. Elegí, armá tu carrito y hacé tu pedido. Retiro en Villa de Soto o envío."},"contacto":{"whatsapp":"","instagram":"lo.necesito.1"},"reservaMin":20,"secciones":[{"nombre":"Marroquinería","cats":["Billeteras","Mochilas","Portacosméticos","Portacelulares","Carteras y bandoleras","Riñoneras","Bolsos playeros","Bolsos"]},{"nombre":"Accesorios","cats":["Bijou: collares y pulseras","Cintos","Accesorios para viaje"]}],"productos":[{"id":"a1","nombre":"Bolso playero Amayra yute","cat":"Bolsos playeros","precio":19000,"foto":"img/amayra-1-1.jpg","fotos":["img/amayra-1-2.jpg","img/amayra-1-3.jpg"],"desc":"","medidas":"Alto 35 cm · ancho 40 cm"},{"id":"a2","nombre":"Bolso playero Amayra tejido","cat":"Bolsos playeros","precio":31000,"foto":"img/amayra-2-1.jpg","fotos":["img/amayra-2-2.jpg","img/amayra-2-3.jpg"],"desc":"","medidas":"Alto 34 cm · ancho 44 cm · profundidad 2 cm (aprox.)"},{"id":"a3","nombre":"Bolso playero Amayra camel","cat":"Bolsos playeros","precio":41000,"foto":"img/amayra-3-1.jpg","fotos":["img/amayra-3-2.jpg","img/amayra-3-3.jpg","img/amayra-3-4.jpg"],"desc":"Color camel. Forrado.","medidas":"Alto 41 cm · ancho 53 cm · profundidad 2 cm"},{"id":"a4","nombre":"Bolso playero Amayra camel y chocolate","cat":"Bolsos playeros","precio":37500,"foto":"img/amayra-4-1.jpg","fotos":["img/amayra-4-2.jpg","img/amayra-4-3.jpg","img/amayra-4-4.jpg","img/amayra-4-5.jpg"],"desc":"Color camel con detalles en chocolate. Forrado.","medidas":"Alto 42 cm · ancho 39 cm · profundidad 2 cm"},{"id":"m1","nombre":"Mochila de viaje Influencer","cat":"Mochilas","precio":68000,"foto":"img/m1-1.jpg","fotos":["img/m1-2.jpg","img/m1-3.jpg","img/m1-4.jpg","img/m1-5.jpg","img/m1-6.jpg"],"desc":"Color beige con detalles en aqua. En las últimas fotos se ve por dentro (mismo modelo en otro color).","medidas":"Alto 46 cm · ancho 29 cm · profundidad 16 cm"},{"id":"m2","nombre":"Mochila Amayra negra","cat":"Mochilas","precio":66000,"foto":"img/m2-1.jpg","fotos":["img/m2-2.jpg","img/m2-3.jpg"],"desc":"Color negro.","medidas":"Alto 37 cm · ancho 29 cm · profundidad 12 cm"},{"id":"m3","nombre":"Mochila Street Amayra","cat":"Mochilas","precio":52000,"foto":"img/m3-1.jpg","fotos":["img/m3-2.jpg","img/m3-3.jpg","img/m3-4.jpg"],"desc":"Color camel.","medidas":"Alto 34 cm · ancho 26 cm · profundidad 13 cm"},{"id":"c1","nombre":"Cartera Totebag con neceser Trendy","cat":"Carteras y bandoleras","precio":58500,"foto":"img/c1-1.jpg","fotos":["img/c1-2.jpg"],"desc":"Color beige. Medidas en la imagen.","medidas":""},{"id":"c2","nombre":"Cartera Trendy kaki","cat":"Carteras y bandoleras","precio":57000,"foto":"img/c2-1.jpg","fotos":["img/c2-2.jpg","img/c2-3.jpg"],"desc":"Color kaki, gamuzada. Incluye tira larga regulable y desmontable.","medidas":"Alto 25 cm · ancho 35 cm"},{"id":"c3","nombre":"Cartera bandolera Amayra camel 16 cm","cat":"Carteras y bandoleras","precio":28000,"foto":"img/c3-1.jpg","fotos":["img/c3-2.jpg"],"desc":"Color camel.","medidas":"Alto 16 cm · ancho 20 cm · profundidad 8 cm (aprox.)"},{"id":"c4","nombre":"Cartera bandolera Amayra camel 18 cm","cat":"Carteras y bandoleras","precio":28000,"foto":"img/c4-1.jpg","fotos":["img/c4-2.jpg"],"desc":"Color camel.","medidas":"Alto 18 cm · ancho 20 cm · profundidad 8 cm (aprox.)"},{"id":"c5","nombre":"Cartera bandolera Amayra negra","cat":"Carteras y bandoleras","precio":34000,"foto":"img/c5-1.jpg","fotos":["img/c5-2.jpg","img/c5-3.jpg","img/c5-4.jpg"],"desc":"Color negro. Doble cierre y hebilla.","medidas":"Alto 19 cm · ancho 26 cm · profundidad 9 cm"},{"id":"c6","nombre":"Bandolera Cruz de la Rosa","cat":"Carteras y bandoleras","precio":54000,"foto":"img/c6-1.jpg","fotos":["img/c6-2.jpg","img/c6-3.jpg","img/c6-4.jpg"],"desc":"Color negro. Doble cierre, tira ancha regulable.","medidas":"Alto 13 cm · ancho 21 cm · profundidad 8 cm"},{"id":"r1","nombre":"Riñonera Amayra verde","cat":"Riñoneras","precio":50000,"foto":"img/r1-1.jpg","fotos":["img/r1-2.jpg","img/r1-3.jpg","img/r1-4.jpg"],"desc":"Color verde.","medidas":"Alto 22 cm · ancho 35 cm · profundidad 8,5 cm"},{"id":"r2","nombre":"Riñonera Amayra negra","cat":"Riñoneras","precio":38000,"foto":"img/r2-1.jpg","fotos":["img/r2-2.jpg"],"desc":"Color negro.","medidas":"Alto 20 cm · ancho 29 cm"},{"id":"p1","nombre":"Portacelular Amayra negro","cat":"Portacelulares","precio":24500,"foto":"img/p1-1.jpg","fotos":["img/p1-2.jpg","img/p1-3.jpg","img/p1-4.jpg","img/p1-5.jpg"],"desc":"Color negro.","medidas":"Alto 12 cm · ancho 19 cm · profundidad 2 cm"},{"id":"p2","nombre":"Portacelular Amayra camel con tachas","cat":"Portacelulares","precio":24000,"foto":"img/p2-1.jpg","fotos":["img/p2-2.jpg","img/p2-3.jpg","img/p2-4.jpg","img/p2-5.jpg"],"desc":"Color camel, detalles laterales con tachas.","medidas":"Alto 19 cm · ancho 12 cm · profundidad 2 cm"},{"id":"p3","nombre":"Portacelular Amayra crema con tachas","cat":"Portacelulares","precio":24000,"foto":"img/p3-1.jpg","fotos":["img/p3-2.jpg","img/p3-3.jpg","img/p3-4.jpg","img/p3-5.jpg"],"desc":"Color crema, detalles laterales con tachas.","medidas":"Alto 19 cm · ancho 12 cm · profundidad 2 cm"},{"id":"p4","nombre":"Portacelular Amayra negro con tachas","cat":"Portacelulares","precio":24000,"foto":"img/p4-1.jpg","fotos":["img/p4-2.jpg"],"desc":"Color negro, detalles laterales con tachas.","medidas":"Alto 19 cm · ancho 12 cm · profundidad 2 cm"},{"id":"p5","nombre":"Portacelular Amayra negro doble cierre","cat":"Portacelulares","precio":22500,"foto":"img/p5-1.jpg","fotos":["img/p5-2.jpg","img/p5-3.jpg","img/p5-4.jpg"],"desc":"Color negro, doble cierre.","medidas":"Alto 19 cm · ancho 12 cm · profundidad 2 cm"},{"id":"p6","nombre":"Portacelular Amayra negro con cadena","cat":"Portacelulares","precio":19500,"foto":"img/p6-1.jpg","fotos":["img/p6-2.jpg"],"desc":"Color negro.","medidas":"Alto 18,5 cm · ancho 10,5 cm · profundidad 3 cm"},{"id":"b1","nombre":"Billetera Amayra negra grande","cat":"Billeteras","precio":15000,"foto":"img/b1-1.jpg","fotos":["img/b1-2.jpg"],"desc":"Color negro. Tamaño grande, simple.","medidas":"Alto 10 cm · ancho 19 cm · profundidad 2 cm"},{"id":"b2","nombre":"Billetera Amayra camel grande","cat":"Billeteras","precio":15000,"foto":"img/b2-1.jpg","fotos":["img/b2-2.jpg"],"desc":"Color camel. Tamaño grande, simple.","medidas":"Alto 10 cm · ancho 19 cm · profundidad 2 cm"},{"id":"b3","nombre":"Billetera Amayra negra con plateado","cat":"Billeteras","precio":17000,"foto":"img/b3-1.jpg","fotos":["img/b3-2.jpg"],"desc":"Color negro con detalles en plateado. Tamaño grande, simple.","medidas":"Alto 10 cm · ancho 19 cm · profundidad 2 cm"},{"id":"b4","nombre":"Billetera Amayra camel doble cierre","cat":"Billeteras","precio":18000,"foto":"img/b4-1.jpg","fotos":["img/b4-2.jpg","img/b4-3.jpg","img/b4-4.jpg","img/b4-5.jpg"],"desc":"Color camel, doble cierre.","medidas":"Alto 10,5 cm · ancho 19 cm · profundidad 4 cm"},{"id":"b5","nombre":"Billetera tarjetero Amayra verde","cat":"Billeteras","precio":19000,"foto":"img/b5-1.jpg","fotos":["img/b5-2.jpg","img/b5-3.jpg"],"desc":"Color verde.","medidas":"Alto 10 cm · ancho 12 cm · profundidad 2,5 cm"},{"id":"b6","nombre":"Billetera tarjetero Amayra beige","cat":"Billeteras","precio":19000,"foto":"img/b6-1.jpg","fotos":["img/b6-2.jpg"],"desc":"Color beige.","medidas":"Alto 10 cm · ancho 12 cm · profundidad 2,5 cm"},{"id":"b7","nombre":"Billetera tarjetero Amayra camel","cat":"Billeteras","precio":19000,"foto":"img/b7-1.jpg","fotos":[],"desc":"Color camel, hebilla dorada.","medidas":"Alto 10 cm · ancho 12 cm · profundidad 2,5 cm"},{"id":"b8","nombre":"Billetera Amayra gris chica","cat":"Billeteras","precio":15000,"foto":"img/b8-1.jpg","fotos":["img/b8-2.jpg"],"desc":"Color gris. Tamaño chico, doble.","medidas":""},{"id":"b9","nombre":"Billetera Amayra camel chica con tachas","cat":"Billeteras","precio":15000,"foto":"img/b9-1.jpg","fotos":["img/b9-2.jpg"],"desc":"Color camel. Tamaño chico, doble, tira con tachas.","medidas":""},{"id":"b10","nombre":"Billetera Amayra negra chica con tachas","cat":"Billeteras","precio":15000,"foto":"img/b10-1.jpg","fotos":["img/b10-2.jpg"],"desc":"Color negro. Tamaño chico, doble, tira con tachas.","medidas":""},{"id":"b11","nombre":"Billetera Amayra verde agua","cat":"Billeteras","precio":15000,"foto":"img/b11-1.jpg","fotos":["img/b11-2.jpg"],"desc":"Color verde agua.","medidas":"Alto 10 cm · ancho 13 cm · profundidad 3 cm"},{"id":"b12","nombre":"Billetera Amayra camel","cat":"Billeteras","precio":15000,"foto":"img/b12-1.jpg","fotos":["img/b12-2.jpg"],"desc":"Color camel.","medidas":"Alto 10 cm · ancho 13 cm · profundidad 3 cm"},{"id":"b13","nombre":"Billetera Lima","cat":"Billeteras","precio":32000,"foto":"img/b13-1.jpg","fotos":["img/b13-2.jpg","img/b13-3.jpg","img/b13-4.jpg"],"desc":"Color chocolate con detalles en dorado.","medidas":"12,5 x 5 x 10,5 cm"},{"id":"b14","nombre":"Billetera múltiple","cat":"Billeteras","precio":29500,"foto":"img/b14-1.jpg","fotos":[],"desc":"En tonos beige. Incluye espejo.","medidas":"19,5 x 1,5 x 10,4 cm"},{"id":"b15","nombre":"Billetera Muaa","cat":"Billeteras","precio":21000,"foto":"img/b15-1.jpg","fotos":["img/b15-2.jpg"],"desc":"Negra con detalles en rosa lila. Dos compartimientos: monedero y billetera. Llavero desmontable.","medidas":""},{"id":"b16","nombre":"Billetera Trendy bordó","cat":"Billeteras","precio":14000,"foto":"img/b16-1.jpg","fotos":[],"desc":"Color bordó. Grande, simple, de un cierre.","medidas":"Ancho 20 cm · alto 10 cm · profundidad 3 cm"},{"id":"b17","nombre":"Billetera Trendy suela","cat":"Billeteras","precio":16000,"foto":"img/b17-1.jpg","fotos":["img/b17-2.jpg"],"desc":"Color suela. Grande, doble cierre, con correa de mano.","medidas":""},{"id":"b18","nombre":"Billetera Trendy camel","cat":"Billeteras","precio":20500,"foto":"img/b18-1.jpg","fotos":["img/b18-2.jpg"],"desc":"Color camel. Grande, con espacio fichero y monedero.","medidas":""},{"id":"v1","nombre":"Portadocumentos Chimola","cat":"Accesorios para viaje","precio":34000,"foto":"img/v1-1.jpg","fotos":["img/v1-2.jpg","img/v1-3.jpg"],"desc":"Color oliva.","medidas":"15 x 1,5 x 11,5 cm"}],"entrega":{"retiro":true,"lugarRetiro":"Villa de Soto","envio":true,"costoEnvio":3500,"textoEnvio":"Envíos a todo el país"},"pagos":{"efectivo":true,"transferencia":true,"alias":"","titular":"","tarjeta":true,"tarjetas":[{"nombre":"Visa / Master · 1 pago","recargo":10,"cuotas":1},{"nombre":"Visa / Master · 3 cuotas","recargo":22,"cuotas":3},{"nombre":"Visa / Master · 6 cuotas","recargo":38,"cuotas":6},{"nombre":"Naranja · 1 pago","recargo":12,"cuotas":1},{"nombre":"Naranja · 3 cuotas","recargo":25,"cuotas":3}],"web":false,"recargoWeb":8},"promos":[{"nombre":"Día de la Madre","texto":"Día de la Madre: 15% OFF en carteras y billeteras","tema":"madre","cats":["Carteras y bandoleras","Billeteras"],"desc":15,"desde":"10-01","hasta":"10-19","activa":true},{"nombre":"Black Friday","texto":"BLACK FRIDAY: 20% OFF en toda la tienda","tema":"black","cats":[],"desc":20,"desde":"11-27","hasta":"11-30","activa":true},{"nombre":"Navidad","texto":"Regalos de Navidad: 10% OFF en toda la tienda","tema":"navidad","cats":[],"desc":10,"desde":"12-15","hasta":"12-24","activa":false}],"pie":{"texto":"Marroquinería y más · Villa de Soto, Córdoba"}}'::jsonb)
  on conflict (id) do nothing;
insert into public.tienda_stock (tienda_id, producto, stock) values
  ('lonecesito', 'a1', 1),
  ('lonecesito', 'a2', 1),
  ('lonecesito', 'a3', 1),
  ('lonecesito', 'a4', 1),
  ('lonecesito', 'm1', 1),
  ('lonecesito', 'm2', 1),
  ('lonecesito', 'm3', 1),
  ('lonecesito', 'c1', 1),
  ('lonecesito', 'c2', 1),
  ('lonecesito', 'c3', 1),
  ('lonecesito', 'c4', 1),
  ('lonecesito', 'c5', 1),
  ('lonecesito', 'c6', 1),
  ('lonecesito', 'r1', 1),
  ('lonecesito', 'r2', 1),
  ('lonecesito', 'p1', 1),
  ('lonecesito', 'p2', 1),
  ('lonecesito', 'p3', 1),
  ('lonecesito', 'p4', 1),
  ('lonecesito', 'p5', 1),
  ('lonecesito', 'p6', 1),
  ('lonecesito', 'b1', 1),
  ('lonecesito', 'b2', 1),
  ('lonecesito', 'b3', 1),
  ('lonecesito', 'b4', 1),
  ('lonecesito', 'b5', 1),
  ('lonecesito', 'b6', 1),
  ('lonecesito', 'b7', 1),
  ('lonecesito', 'b8', 1),
  ('lonecesito', 'b9', 1),
  ('lonecesito', 'b10', 1),
  ('lonecesito', 'b11', 1),
  ('lonecesito', 'b12', 1),
  ('lonecesito', 'b13', 1),
  ('lonecesito', 'b14', 1),
  ('lonecesito', 'b15', 1),
  ('lonecesito', 'b16', 1),
  ('lonecesito', 'b17', 1),
  ('lonecesito', 'b18', 1),
  ('lonecesito', 'v1', 1)
  on conflict do nothing;

-- Usuario de Leysa para el panel: crearlo en Authentication > Users (mail + contraseña) y después:
-- insert into public.tienda_admins (tienda_id, email) values ('lonecesito', 'MAIL-DE-LEYSA') on conflict do nothing;

-- Mercado Pago (cuando Leysa tenga sus credenciales de PRODUCCIÓN; ver COBRO-WEB.md):
-- insert into public.tienda_secretos (tienda_id, mp_access_token) values ('lonecesito', 'APP_USR-...')
--   on conflict (tienda_id) do update set mp_access_token = excluded.mp_access_token;
