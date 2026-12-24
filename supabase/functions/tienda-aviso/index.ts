// Aviso en el celular cuando entra un pedido (Web Push). Sin dependencias.
// La llama la base (disparador tienda_pedido_aviso, sql/avisos_pedidos.sql) y el panel para activar y probar.
// La clave privada de los avisos se genera acá la primera vez y queda en tienda_secretos: no pasa por el repo ni por el navegador.
const URL_SB = Deno.env.get('SUPABASE_URL')!;
const SERVICIO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CORS = {
  'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
};
const responder = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const enc = new TextEncoder();
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const unir = (...l: Uint8Array[]) => { const r = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { r.set(x, i); i += x.length; } return r; };

async function rpc(fn: string, args: unknown, clave = SERVICIO, apikey = SERVICIO) {
  const r = await fetch(`${URL_SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey, Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}

// ---------- Web Push: cifrado RFC 8291 (aes128gcm) y firma VAPID RFC 8292 ----------
async function hkdf(sal: Uint8Array, clave: Uint8Array, info: Uint8Array, largo: number) {
  const k = await crypto.subtle.importKey('raw', clave, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, k, largo * 8));
}
async function cifrar(texto: string, p256dh: string, auth: string) {
  const suya = deB64(p256dh);
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const mia = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const pub = await crypto.subtle.importKey('raw', suya, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const comun = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, par.privateKey, 256));
  const ikm = await hkdf(deB64(auth), comun, unir(enc.encode('WebPush: info\0'), suya, mia), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sal, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cuerpo = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, unir(enc.encode(texto), new Uint8Array([2]))));
  return unir(sal, new Uint8Array([0, 0, 16, 0, mia.length]), mia, cuerpo);
}
async function firma(destino: string, publica: string, privada: string) {
  const k = await crypto.subtle.importKey('jwk', JSON.parse(privada), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const parte = (o: unknown) => b64(enc.encode(JSON.stringify(o)));
  const t = parte({ typ: 'JWT', alg: 'ES256' }) + '.' + parte({ aud: new URL(destino).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://lonecesitotienda.com.ar' });
  const s = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(t)));
  return `vapid t=${t}.${b64(s)}, k=${publica}`;
}
type Equipo = { endpoint: string; p256dh: string; auth: string };
type Claves = { publica: string; privada: string };

async function mandar(e: Equipo, v: Claves, aviso: unknown) {
  let estado = 0;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(e.endpoint, {
        method: 'POST', body: await cifrar(JSON.stringify(aviso), e.p256dh, e.auth), redirect: 'manual',
        headers: { TTL: '86400', Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: await firma(e.endpoint, v.publica, v.privada) },
      });
      estado = r.status;
      if (!r.ok) console.error('aviso rechazado', new URL(e.endpoint).host, estado, (await r.text()).slice(0, 200));
    } catch (err) { estado = 0; console.error('aviso sin conexión', String(err)); }
    if (estado && estado !== 429 && estado < 500) break;
    if (i < 2) await new Promise((ok) => setTimeout(ok, 1000 * (i + 1)));
  }
  if (estado === 404 || estado === 410) await rpc('tienda_aviso_borrar', { e: e.endpoint }).catch(() => {});   // ese celu ya no existe
  return estado;
}

async function clavesDe(t: string): Promise<Claves> {
  const hay = await rpc('tienda_aviso_claves', { t });
  if (hay) return hay;
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const publica = b64(new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey)));
  const j = await crypto.subtle.exportKey('jwk', par.privateKey);
  return await rpc('tienda_aviso_claves', { t, publica, privada: JSON.stringify({ kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d }) });   // si otro la creó antes, devuelve esa
}

const plata = (n: number) => '$' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export async function atender(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const d = await req.json().catch(() => ({})) as Record<string, any>;

    if (d.accion === 'pedido') {   // cualquiera puede llamar, pero cada pedido avisa una sola vez y no se devuelve nada
      const p = Number.isSafeInteger(d.id) ? await rpc('tienda_aviso_tomar', { pid: d.id }) : null;
      if (p && p.equipos.length) {
        const v = await clavesDe(p.tienda_id);
        const que = p.items.map((i: any) => `${i.cant} × ${i.nombre}`).join(', ');
        const aviso = {
          titulo: `Nuevo pedido N° ${p.id} · ${plata(p.total)}`,
          texto: `${que.length > 140 ? que.slice(0, 139) + '…' : que}\n${p.nombre} · ${p.entrega === 'envio' ? 'envío' : 'retira'}${p.estado === 'pagado' ? ' · ya pagó' : ''}`,
          tag: 'pedido-' + p.id, pedido: p.id,
        };
        await Promise.all(p.equipos.map((e: Equipo) => mandar(e, v, aviso)));
      }
      return responder({ ok: true });
    }

    // lo demás es del panel: hace falta ser quien administra la tienda
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const t = String(d.t || '');
    const permiso = token && t ? await rpc('tienda_es_admin', { t }, token, req.headers.get('apikey') || token).catch(() => false) : false;
    if (permiso !== true) return responder({ error: 'Sin permiso' }, 403);

    if (d.accion === 'clave') return responder({ publica: (await clavesDe(t)).publica });
    if (d.accion === 'probar') {
      const e = await rpc('tienda_aviso_equipo', { t, e: String(d.endpoint || '') });
      if (!e) return responder({ error: 'Este celu no tiene los avisos activados.' }, 404);
      const estado = await mandar(e, await clavesDe(t), { titulo: 'Aviso de prueba ✓', texto: 'Así te vamos a avisar cuando entre un pedido.', tag: 'prueba' });
      return estado >= 200 && estado < 300 ? responder({ ok: true }) : responder({ error: 'El aviso no salió (' + estado + ').', estado }, 502);
    }
    return responder({ error: 'Acción inválida' }, 400);
  } catch (err) {
    console.error(String(err));
    return responder({ error: 'No se pudo. Probá de nuevo.' }, 500);
  }
}
Deno.serve(atender);
