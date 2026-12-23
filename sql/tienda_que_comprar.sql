-- "Qué comprar" del panel: qué miran, qué agregan al carrito y qué buscan. Correr UNA vez, después de tienda_lonecesito.sql.
-- Se puede volver a correr sin romper nada.
-- Es ANÓNIMO: solo cuenta por día (producto o palabra buscada + cantidad). No guarda quién fue, ni sesión, ni IP.

create table if not exists public.tienda_conteo (
  tienda_id text not null references public.tienda_sitios(id) on delete cascade,
  dia       date not null,
  tipo      text not null check (tipo in ('visto','carrito','busca','sin','agotado')),
  clave     text not null check (length(clave) between 1 and 60),   -- id del producto o lo que se buscó
  n         int  not null default 1,
  primary key (tienda_id, dia, tipo, clave)
);
alter table public.tienda_conteo enable row level security;   -- sin políticas: se entra solo por las funciones de abajo
revoke all on public.tienda_conteo from anon, authenticated;

create or replace function public.tienda_dia() returns date language sql stable as $$
  select (now() at time zone 'America/Argentina/Cordoba')::date;
$$;

-- La llama la tienda pública. e: [{tipo, clave}] (hasta 20 por vez).
create or replace function public.tienda_anotar(t text, e jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare c jsonb; x record; hoy date := public.tienda_dia();
begin
  if e is null or jsonb_typeof(e) <> 'array' or jsonb_array_length(e) > 20 then raise exception 'Datos inválidos'; end if;
  select contenido into c from tienda_sitios where id = t;
  if not found then raise exception 'Tienda inexistente'; end if;
  for x in select distinct j->>'tipo' tipo, trim(j->>'clave') clave from jsonb_array_elements(e) j order by 1, 2 loop
    if x.tipo in ('visto', 'carrito') then
      if not exists (select 1 from jsonb_array_elements(c->'productos') p where p->>'id' = x.clave) then continue; end if;
    elsif x.tipo in ('busca', 'sin', 'agotado') then
      -- solo palabras: nada de mails ni teléfonos
      if x.clave is null or length(x.clave) not between 3 and 40 or x.clave !~ '^[a-z0-9ñ ]+$' or x.clave ~ '[0-9]{5,}' then continue; end if;
      -- tope de búsquedas distintas por día, para que nadie pueda llenar la base
      if not exists (select 1 from tienda_conteo where tienda_id = t and dia = hoy and tipo = x.tipo and clave = x.clave)
         and (select count(*) from tienda_conteo where tienda_id = t and dia = hoy and tipo = x.tipo) >= 300 then continue; end if;
    else continue;
    end if;
    insert into tienda_conteo as k (tienda_id, dia, tipo, clave) values (t, hoy, x.tipo, x.clave)
      on conflict (tienda_id, dia, tipo, clave) do update set n = k.n + 1;
  end loop;
end $$;

-- La llama el panel: todo sumado de los últimos "dias" días.
create or replace function public.tienda_resumen_compras(t text, dias int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := public.tienda_dia() - greatest(1, least(365, coalesce(dias, 30))) + 1;
begin
  if not coalesce(public.tienda_es_admin(t), false) then raise exception 'Sin permiso'; end if;
  return jsonb_build_object(
    'inicio', (select min(dia) from tienda_conteo where tienda_id = t),
    'conteo', coalesce((select jsonb_object_agg(tipo, m) from (
        select tipo, jsonb_object_agg(clave, s) m from (
          select tipo, clave, sum(n)::int s from tienda_conteo where tienda_id = t and dia >= d group by tipo, clave) a
        group by tipo) b), '{}'::jsonb),
    'vendido', coalesce((select jsonb_object_agg(pid, s) from (
        select i->>'id' pid, sum((i->>'cant')::int)::int s from tienda_pedidos p, jsonb_array_elements(p.items) i
         where p.tienda_id = t and p.estado in ('pagado', 'confirmado', 'entregado')
           and (p.creado at time zone 'America/Argentina/Cordoba')::date >= d group by 1) v), '{}'::jsonb));
end $$;

revoke execute on function public.tienda_anotar(text, jsonb), public.tienda_resumen_compras(text, int) from public, anon, authenticated;
grant execute on function public.tienda_anotar(text, jsonb) to anon, authenticated;
grant execute on function public.tienda_resumen_compras(text, int) to authenticated;
