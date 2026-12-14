// Aviso de Mercado Pago cuando un pago cambia de estado (aprobado después de revisión, devuelto, etc.).
// No confía en lo que llega: con el id va a buscar el pago a Mercado Pago con el Access Token de la tienda.
// Deploy (MP no manda JWT de Supabase): supabase functions deploy mp-webhook --no-verify-jwt --project-ref mpfrcnrdlyjmrlxpttrb
import { createClient } from 'npm:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const tienda = url.searchParams.get('t');
  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const tipo = (body as any)?.type ?? url.searchParams.get('type') ?? url.searchParams.get('topic');
  const id = (body as any)?.data?.id ?? url.searchParams.get('data.id') ?? url.searchParams.get('id');
  if (tipo !== 'payment' || !id || !tienda) return new Response('ok');

  const { data: sec } = await sb.from('tienda_secretos').select('mp_access_token').eq('tienda_id', tienda).maybeSingle();
  if (!sec?.mp_access_token) return new Response('ok');

  const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(id))}`, {
    headers: { Authorization: `Bearer ${sec.mp_access_token}` },
  });
  if (!r.ok) return new Response('reintentar', { status: 500 });   // MP vuelve a avisar
  const pago = await r.json();

  const { data: p } = await sb.from('tienda_pedidos').select('id,tienda_id').eq('id', Number(pago.external_reference)).maybeSingle();
  if (!p || p.tienda_id !== tienda) return new Response('ok');

  await sb.rpc('tienda_marcar_pagado', { pid: p.id, mp_id: String(pago.id), monto: pago.transaction_amount, mp_est: pago.status });
  return new Response('ok');
});
