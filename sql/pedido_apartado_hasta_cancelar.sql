-- Un pedido hecho aparta los productos hasta que se confirma o se cancela (antes se liberaba a los 20 min).
-- Los minutos quedan solo para el carrito. Reemplaza dos funciones; no toca tablas ni datos.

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
             and (p.estado = 'pendiente' or (p.estado = 'esperando_pago' and p.creado > now() - interval '30 minutes'))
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
             and (p.estado = 'pendiente' or (p.estado = 'esperando_pago' and p.creado > now() - interval '30 minutes'))), 0);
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

drop function if exists public.tienda_minutos(text);
