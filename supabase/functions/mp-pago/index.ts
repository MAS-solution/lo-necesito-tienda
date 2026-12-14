// Cobra un pedido de la tienda con la tarjeta que el cliente cargó en el formulario de Mercado Pago (Card Payment Brick).
// La página NUNCA ve los datos de la tarjeta: el Brick los convierte en un "token" de un solo uso y eso es lo que llega acá.
// El monto NO viene del navegador: se usa el total que calculó la base al crear el pedido (tienda_pedir).
// Deploy: supabase functions deploy mp-pago --project-ref mpfrcnrdlyjmrlxpttrb
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_SB = Deno.env.get('SUPABASE_URL')!;
const sb = createClient(URL_SB, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  try {
    const { pedido, sesion, pago } = await req.json();
    if (!pedido || !sesion || !pago?.token) return json({ error: 'Faltan datos del pago' }, 400);

    const { data: p } = await sb.from('tienda_pedidos').select('*').eq('id', pedido).maybeSingle();
    if (!p || p.sesion !== sesion) return json({ error: 'Pedido no encontrado' }, 404);
    if (p.estado === 'pagado') return json({ estado: 'approved' });
    if (p.estado !== 'esperando_pago') return json({ error: 'Este pedido ya no se puede pagar. Armá el carrito de nuevo.' }, 409);
    if (Date.now() - new Date(p.creado).getTime() > 30 * 60_000) {
      return json({ error: 'Pasaron más de 30 minutos y se liberaron los productos. Armá el carrito de nuevo.' }, 409);
    }

    const { data: sec } = await sb.from('tienda_secretos').select('mp_access_token').eq('tienda_id', p.tienda_id).maybeSingle();
    if (!sec?.mp_access_token) return json({ error: 'La tienda todavía no tiene Mercado Pago conectado.' }, 503);

    const cuerpo = {
      transaction_amount: Number(p.total),
      token: pago.token,
      installments: Number(pago.installments) || 1,
      payment_method_id: pago.payment_method_id,
      issuer_id: pago.issuer_id ? Number(pago.issuer_id) : undefined,
      description: `Pedido ${p.id} - ${p.tienda_id}`,
      external_reference: String(p.id),
      notification_url: `${URL_SB}/functions/v1/mp-webhook?t=${encodeURIComponent(p.tienda_id)}`,
      payer: {
        email: pago.payer?.email,
        identification: pago.payer?.identification,
        first_name: String(p.nombre).split(' ')[0],
      },
      additional_info: {
        items: (p.items as { id: string; nombre: string; cant: number; precio: number }[]).map((i) => ({
          id: i.id, title: i.nombre, quantity: i.cant, unit_price: Number(i.precio),
        })),
      },
    };
    const r = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sec.mp_access_token}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': `${p.id}-${String(pago.token).slice(-16)}`,
      },
      body: JSON.stringify(cuerpo),
    });
    const mp = await r.json();
    if (!r.ok) return json({ error: 'Mercado Pago no aceptó el pago. Revisá los datos de la tarjeta.', detalle: mp?.message }, 402);

    await sb.rpc('tienda_marcar_pagado', { pid: p.id, mp_id: String(mp.id), monto: mp.transaction_amount, mp_est: mp.status });
    return json({ estado: mp.status, detalle: mp.status_detail });
  } catch (e) {
    return json({ error: 'No se pudo procesar el pago. Probá de nuevo.', detalle: String((e as Error)?.message ?? e) }, 500);
  }
});
