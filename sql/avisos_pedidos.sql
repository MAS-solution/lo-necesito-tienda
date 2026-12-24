-- lo necesito. · Aviso en el celular de Leysa cuando entra un pedido.
-- Correr en el Supabase GLOBAL de MAS, DESPUÉS de publicar la función tienda-aviso (supabase/functions/tienda-aviso).
-- Se puede volver a correr sin romper nada.
create extension if not exists pg_net;

-- celulares y computadoras que pidieron avisos
create table if not exists public.tienda_avisos (
  endpoint  text primary key,
  tienda_id text not null references public.tienda_sitios(id) on delete cascade,
  p256dh    text not null,
  auth      text not null,
  creado    timestamptz not null default now()
);
create index if not exists tienda_avisos_tienda on public.tienda_avisos (tienda_id);
alter table public.tienda_avisos enable row level security;   -- sin políticas: solo por las funciones de abajo
revoke all on public.tienda_avisos from anon, authenticated;

alter table public.tienda_secretos add column if not exists aviso_publica text, add column if not exists aviso_privada text;

-- cuándo se avisó cada pedido; los que ya existían quedan como avisados
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tienda_pedidos' and column_name = 'avisado') then
    alter table public.tienda_pedidos add column avisado timestamptz;
    update public.tienda_pedidos set avisado = now();
  end if;
end $$;

-- ---------- panel: activar / desactivar en este equipo ----------
create or replace function public.tienda_aviso_alta(t text, e text, clave text, secreto text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.tienda_es_admin(t) then raise exception 'Sin permiso'; end if;
  -- solo los servicios de avisos de Google, Apple, Mozilla y Microsoft
  if e is null or length(e) > 1000 or e !~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' then
    raise exception 'Este navegador no permite avisos';
  end if;
  if coalesce(clave, '') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(secreto, '') !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'Datos inválidos'; end if;
  insert into tienda_avisos (endpoint, tienda_id, p256dh, auth) values (e, t, clave, secreto)
    on conflict (endpoint) do update set tienda_id = excluded.tienda_id, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from tienda_avisos where tienda_id = t and endpoint not in (select endpoint from tienda_avisos where tienda_id = t order by creado desc limit 10);
end $$;

create or replace function public.tienda_aviso_baja(t text, e text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.tienda_es_admin(t) then raise exception 'Sin permiso'; end if;
  delete from tienda_avisos where tienda_id = t and endpoint = e;
end $$;

-- ---------- solo para el servidor (función tienda-aviso) ----------
-- marca el pedido como avisado y devuelve qué mandar; la segunda vez devuelve null
create or replace function public.tienda_aviso_tomar(pid bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p tienda_pedidos;
begin
  update tienda_pedidos set avisado = now() where id = pid and avisado is null and estado in ('pendiente', 'pagado') returning * into p;
  if not found then return null; end if;
  return jsonb_build_object('id', p.id, 'tienda_id', p.tienda_id, 'nombre', p.nombre, 'items', p.items, 'total', p.total, 'entrega', p.entrega, 'estado', p.estado,
    'equipos', coalesce((select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)) from tienda_avisos where tienda_id = p.tienda_id), '[]'::jsonb));
end $$;

create or replace function public.tienda_aviso_claves(t text, publica text default null, privada text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if publica is not null and privada is not null then
    insert into tienda_secretos (tienda_id, aviso_publica, aviso_privada) values (t, publica, privada)
      on conflict (tienda_id) do update set aviso_publica = excluded.aviso_publica, aviso_privada = excluded.aviso_privada
      where tienda_secretos.aviso_privada is null;
  end if;
  select jsonb_build_object('publica', aviso_publica, 'privada', aviso_privada) into r from tienda_secretos where tienda_id = t and aviso_privada is not null;
  return r;
end $$;

create or replace function public.tienda_aviso_equipo(t text, e text) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth) from tienda_avisos where tienda_id = t and endpoint = e;
$$;

create or replace function public.tienda_aviso_borrar(e text) returns void
language sql security definer set search_path = public as $$ delete from tienda_avisos where endpoint = e; $$;

-- ---------- disparador: la base avisa apenas entra el pedido (o cuando se aprueba el pago con tarjeta) ----------
create or replace function public.tienda_pedido_aviso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.avisado is null and new.estado in ('pendiente', 'pagado') then
    begin
      perform net.http_post(
        url := 'https://mpfrcnrdlyjmrlxpttrb.supabase.co/functions/v1/tienda-aviso',
        body := jsonb_build_object('accion', 'pedido', 'id', new.id),
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1wZnJjbnJkbHlqbXJseHB0dHJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ5NjIxNzUsImV4cCI6MjExMDUzODE3NX0.SNBQTpLdnd_M5NxgrNO1xnwiaVbesR05tMqdLTvGX4Q', 'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1wZnJjbnJkbHlqbXJseHB0dHJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ5NjIxNzUsImV4cCI6MjExMDUzODE3NX0.SNBQTpLdnd_M5NxgrNO1xnwiaVbesR05tMqdLTvGX4Q'),   -- clave pública, la misma de config.js
        timeout_milliseconds := 15000);
    exception when others then raise warning 'aviso de pedido: %', sqlerrm;   -- el pedido entra igual aunque falle el aviso
    end;
  end if;
  return null;
end $$;
drop trigger if exists tienda_pedido_aviso on public.tienda_pedidos;
create trigger tienda_pedido_aviso after insert or update of estado on public.tienda_pedidos
  for each row execute function public.tienda_pedido_aviso();

-- permisos (Supabase da execute a anon y authenticated por defecto: se saca a mano)
revoke execute on function public.tienda_aviso_alta(text, text, text, text), public.tienda_aviso_baja(text, text), public.tienda_aviso_tomar(bigint),
  public.tienda_aviso_claves(text, text, text), public.tienda_aviso_equipo(text, text), public.tienda_aviso_borrar(text), public.tienda_pedido_aviso() from public, anon, authenticated;
grant execute on function public.tienda_aviso_alta(text, text, text, text), public.tienda_aviso_baja(text, text) to authenticated;
grant execute on function public.tienda_aviso_tomar(bigint), public.tienda_aviso_claves(text, text, text), public.tienda_aviso_equipo(text, text),
  public.tienda_aviso_borrar(text) to service_role;
