// Lógica compartida entre la tienda (index.html) y el panel (panel.html).
// Modo PRUEBA: agregar ?prueba a la dirección (o si no hay Supabase configurado):
// todo queda en este navegador (localStorage): contenido, stock, reservas y pedidos. Sirve para probar sin tocar nada real.
var PRUEBA = /[?&]prueba\b/.test(location.search) || sessionStorage.getItem('ln-prueba') === '1' || !CFG.SB_URL;
if (PRUEBA) sessionStorage.setItem('ln-prueba', '1');
var CLAVE_PRUEBA = 'ln-prueba-v2-' + CFG.TIENDA;       // contenido guardado desde el panel
var CLAVE_DB = 'ln-prueba-db-' + CFG.TIENDA;        // stock, reservas, pedidos (simula las tablas)

function copiar(o) { return JSON.parse(JSON.stringify(o)); }

// Lo guardado pisa la base campo por campo; las listas se reemplazan enteras.
function fusionar(base, extra) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return extra === undefined ? base : extra;
  var r = {};
  Object.keys(base).forEach(function (k) { r[k] = fusionar(base[k], extra ? extra[k] : undefined); });
  if (extra && typeof extra === 'object') Object.keys(extra).forEach(function (k) { if (!(k in r)) r[k] = extra[k]; });
  return r;
}

// Espacios de más en los nombres de categorías ("Cintos ") hacían que un producto quedara suelto en "Otros".
function limpiarCats(c) {
  var t = function (x) { return String(x == null ? '' : x).trim(); };
  (c.secciones || []).forEach(function (s) { s.nombre = t(s.nombre); s.cats = (s.cats || []).map(t); });
  (c.productos || []).forEach(function (p) { p.cat = t(p.cat); });
  (c.promos || []).forEach(function (p) { p.cats = (p.cats || []).map(t); });
  return c;
}

function leerContenido() {
  if (PRUEBA) {
    var g = null;
    try { g = JSON.parse(localStorage.getItem(CLAVE_PRUEBA) || 'null'); } catch (e) {}
    var base = copiar(CONTENIDO_BASE);
    if (!base.contacto.whatsapp) base.contacto.whatsapp = CFG.WA_MAS;   // solo en la prueba: para ver cómo se abre el chat
    return Promise.resolve(limpiarCats(fusionar(base, g)));
  }
  var url = CFG.SB_URL + '/rest/v1/tienda_sitios?id=eq.' + encodeURIComponent(CFG.TIENDA) + '&select=contenido';
  return fetch(url, { headers: { apikey: CFG.SB_KEY, Authorization: 'Bearer ' + CFG.SB_KEY }, cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (filas) { return limpiarCats(fusionar(copiar(CONTENIDO_BASE), filas[0] && filas[0].contenido)); });
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function plata(n) { return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(Math.round(+n || 0)); }
function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isNaN(n) ? 0 : n; }
function soloNumeros(s) { return String(s || '').replace(/\D/g, ''); }
function linkWa(numero, texto) {
  var n = soloNumeros(numero);
  if (n && n.indexOf('54') !== 0) n = '549' + n;   // "351 123-4567" -> 5493511234567
  return 'https://wa.me/' + n + '?text=' + encodeURIComponent(texto);
}

// ---------- secciones y categorías ----------
// Contenido viejo (lista "categorias" sin secciones) se toma como una sola sección.
function secciones(c) {
  if (c.secciones && c.secciones.length) return c.secciones;
  return [{ nombre: 'Productos', cats: c.categorias || [] }];
}
function todasCats(c) { return secciones(c).reduce(function (a, s) { return a.concat(s.cats || []); }, []); }
function seccionDeCat(c, cat) { return secciones(c).filter(function (s) { return (s.cats || []).indexOf(cat) >= 0; })[0]; }
function fotosDe(p) { return [p.foto].concat(p.fotos || []).filter(Boolean); }

// ---------- precios: MISMA cuenta que hace la base (sql/tienda_lonecesito.sql) ----------
function hoyMD() { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Cordoba' }).slice(5); }
function promoEnFecha(p) {
  var h = hoyMD(), d = p.desde || '', a = p.hasta || '';
  if (!d || !a) return false;
  return d <= a ? (h >= d && h <= a) : (h >= d || h <= a);
}
function promosActivas(c) { return (c.promos || []).filter(function (p) { return p.activa && promoEnFecha(p); }); }
function descuentoDe(c, cat) {
  return promosActivas(c).reduce(function (m, p) {
    var aplica = !(p.cats && p.cats.length) || p.cats.indexOf(cat) >= 0;
    return aplica ? Math.max(m, num(p.desc)) : m;
  }, 0);
}
function precioFinal(c, p) { return Math.round(num(p.precio) * (1 - descuentoDe(c, p.cat) / 100)); }

function envioACoordinar(c) { return c.entrega.aCoordinar !== false; }   // el costo se arregla por WhatsApp: no se suma
// El cliente nos escribe por WhatsApp, así que el celular solo hace falta si no hay WhatsApp cargado o si paga en la página.
function pideCelular(c, pago) { return !soloNumeros(c.contacto.whatsapp) || pago === 'web'; }
// lineas: [{p, cant}] · d: {entrega:'retiro'|'envio', pago:'efectivo'|'transferencia'|'tarjeta'|'web', tarjeta: índice}
function calcular(c, lineas, d) {
  var items = lineas.map(function (l) { return { id: l.p.id, nombre: l.p.nombre, cant: l.cant, precio: precioFinal(c, l.p) }; });
  var sub = items.reduce(function (a, i) { return a + i.precio * i.cant; }, 0);
  var envio = d.entrega === 'envio' && c.entrega.envio && !envioACoordinar(c) ? Math.round(num(c.entrega.costoEnvio)) : 0;
  var r = 0, det = '';
  if (d.pago === 'tarjeta') { var t = c.pagos.tarjetas[d.tarjeta || 0]; r = t ? num(t.recargo) : 0; det = t ? t.nombre : ''; }
  if (d.pago === 'web') { r = num(c.pagos.recargoWeb); det = 'Tarjeta en la página (Mercado Pago)'; }
  var recargo = Math.round((sub + envio) * r / 100);
  return { items: items, subtotal: sub, envio: envio, recargo: recargo, total: sub + envio + recargo, pago_detalle: det };
}

// ---------- conexión con la base ----------
function rpc(fn, args, token) {
  return fetch(CFG.SB_URL + '/rest/v1/rpc/' + fn, {
    method: 'POST', cache: 'no-store',
    headers: { apikey: CFG.SB_KEY, Authorization: 'Bearer ' + (token || CFG.SB_KEY), 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  }).then(function (r) {
    return r.json().catch(function () { return null; }).then(function (j) {
      if (!r.ok) throw new Error((j && (j.message || j.hint)) || ('Error ' + r.status));
      return j;
    });
  });
}

// ---------- simulación local de las tablas (modo prueba) ----------
function dbLocal() {
  var d = null;
  try { d = JSON.parse(localStorage.getItem(CLAVE_DB) || 'null'); } catch (e) {}
  if (!d) {
    d = { stock: {}, reservas: [], pedidos: [], seq: 1000 };
    CONTENIDO_BASE.productos.forEach(function (p) { d.stock[p.id] = p.stock || 0; });
  }
  return d;
}
function dbGuardar(d) { localStorage.setItem(CLAVE_DB, JSON.stringify(d)); }
// Un pedido por WhatsApp (sin celular) aparta los productos los mismos minutos que el carrito:
// si no llega el mensaje, nadie lo confirma y se libera solo. Al confirmarlo se descuenta el stock.
function pedidoVencido(p, c) {
  var min = Math.max(5, Math.min(120, num(c.reservaMin) || 20));
  return p.estado === 'pendiente' && !p.celular && Date.now() - new Date(p.creado).getTime() >= min * 60000;
}
function contenidoLocal() { var g = null; try { g = JSON.parse(localStorage.getItem(CLAVE_PRUEBA) || 'null'); } catch (e) {} return fusionar(copiar(CONTENIDO_BASE), g); }
function ocupaStock(p, c) {
  return !p.stock_descontado && ((p.estado === 'pendiente' && !pedidoVencido(p, c)) || (p.estado === 'esperando_pago' && Date.now() - new Date(p.creado).getTime() < 30 * 60000));
}
function ocupadoLocal(d, s) {
  var ahora = Date.now(), otros = {}, mio = {}, c = contenidoLocal();
  d.reservas = d.reservas.filter(function (x) { return new Date(x.vence).getTime() > ahora; });
  d.reservas.forEach(function (x) {
    if (x.s === s) mio[x.p] = { cant: x.cant, vence: x.vence };
    else otros[x.p] = (otros[x.p] || 0) + x.cant;
  });
  d.pedidos.forEach(function (p) {
    if (ocupaStock(p, c)) p.items.forEach(function (i) { otros[i.id] = (otros[i.id] || 0) + i.cant; });
  });
  return { stock: copiar(d.stock), otros: otros, mio: mio, ahora: new Date().toISOString() };
}
function moverStockLocal(d, p, signo) {
  p.items.forEach(function (i) { d.stock[i.id] = Math.max(0, (d.stock[i.id] || 0) + signo * i.cant); });
  p.stock_descontado = signo < 0;
}

// ---------- buscador: por palabras sueltas, sin importar acentos, orden ni plurales ----------
function normal(t) {
  return String(t || '').toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ')
    .replace(/[^a-z0-9ñ]+/g, ' ').trim();
}
function coincide(p, q) {
  var t = normal(p.nombre + ' ' + (p.desc || '') + ' ' + p.cat).replace(/ñ/g, 'n');
  return normal(q).replace(/ñ/g, 'n').split(' ').every(function (w) { return t.indexOf(w.length > 3 ? w.replace(/s$/, '') : w) >= 0; });
}

// ---------- "Qué comprar": conteo anónimo por día (sql/tienda_que_comprar.sql) ----------
function diaCba(ms) { return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Cordoba' }); }
// Cada cosa se cuenta una sola vez por visita. No cuenta a la dueña (navegador con la sesión del panel abierta).
function anotar(eventos) {
  if (!PRUEBA && localStorage.getItem('ln-panel')) return;
  var ya = {};
  try { ya = JSON.parse(sessionStorage.getItem('ln-anotado') || '{}'); } catch (e) {}
  var l = eventos.filter(function (e) { var k = e.tipo + '|' + e.clave; if (ya[k]) return false; ya[k] = 1; return true; });
  if (!l.length) return;
  sessionStorage.setItem('ln-anotado', JSON.stringify(ya));
  if (!PRUEBA) { rpc('tienda_anotar', { t: CFG.TIENDA, e: l }).catch(function () {}); return; }   // si falla, la tienda sigue igual
  var d = dbLocal(), hoy = diaCba(Date.now()); d.conteo = d.conteo || [];
  l.forEach(function (e) {
    var f = d.conteo.filter(function (x) { return x.dia === hoy && x.tipo === e.tipo && x.clave === e.clave; })[0];
    if (f) f.n++; else d.conteo.push({ dia: hoy, tipo: e.tipo, clave: e.clave, n: 1 });
  });
  dbGuardar(d);
}

// ---------- lo que usa la TIENDA ----------
var SESION = sessionStorage.getItem('ln-sesion') || (function () {
  var s = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '');
  sessionStorage.setItem('ln-sesion', s); return s;
})();

var TIENDA_API = {
  ocupado: function () {
    if (!PRUEBA) return rpc('tienda_ocupado', { t: CFG.TIENDA, s: SESION });
    var d = dbLocal(), r = ocupadoLocal(d, SESION); dbGuardar(d); return Promise.resolve(r);
  },
  reservar: function (c, pid, cant) {
    if (!PRUEBA) return rpc('tienda_reservar', { t: CFG.TIENDA, s: SESION, pid: pid, cantidad: cant });
    var d = dbLocal(), o = ocupadoLocal(d, SESION);
    var libre = (d.stock[pid] || 0) - (o.otros[pid] || 0);
    var n = Math.max(0, Math.min(cant, libre)), vence = new Date(Date.now() + num(c.reservaMin || 20) * 60000).toISOString();
    d.reservas = d.reservas.filter(function (x) { return !(x.s === SESION && x.p === pid); });
    if (n > 0) d.reservas.push({ s: SESION, p: pid, cant: n, vence: vence });
    d.reservas.forEach(function (x) { if (x.s === SESION) x.vence = vence; });
    var r = ocupadoLocal(d, SESION); dbGuardar(d); return Promise.resolve(r);
  },
  // datos: {nombre, celular, direccion, notas, entrega, pago, tarjeta}
  pedir: function (c, datos) {
    if (!PRUEBA) return rpc('tienda_pedir', { t: CFG.TIENDA, s: SESION, d: datos });
    var d = dbLocal(), o = ocupadoLocal(d, SESION);
    if (!String(datos.nombre || '').trim()) return Promise.reject(new Error('Falta el nombre'));
    var lineas = Object.keys(o.mio).map(function (pid) {
      var p = c.productos.filter(function (x) { return x.id === pid; })[0];
      return p ? { p: p, cant: o.mio[pid].cant } : null;
    }).filter(Boolean);
    if (!lineas.length) return Promise.reject(new Error('Tu carrito está vacío o se venció la reserva. Volvé a agregar los productos.'));
    if (datos.pago === 'web' && !c.pagos.web) return Promise.reject(new Error('El pago con tarjeta en la página no está habilitado.'));
    var t = calcular(c, lineas, datos);
    var p = {
      id: ++d.seq, creado: new Date().toISOString(), sesion: SESION, nombre: datos.nombre.trim(), celular: datos.celular || '',
      direccion: datos.direccion || '', notas: datos.notas || '', items: t.items,
      entrega: datos.entrega === 'envio' && c.entrega.envio ? 'envio' : 'retiro', pago: datos.pago, pago_detalle: t.pago_detalle,
      subtotal: t.subtotal, envio: t.envio, recargo: t.recargo, total: t.total,
      estado: datos.pago === 'web' ? 'esperando_pago' : 'pendiente', stock_descontado: false, mp_estado: null
    };
    d.pedidos.unshift(p);
    d.reservas = d.reservas.filter(function (x) { return x.s !== SESION; });
    dbGuardar(d); return Promise.resolve(copiar(p));
  },
  // Solo modo prueba: simula lo que en la real hace la función mp-pago + Mercado Pago
  pagoSimulado: function (pedidoId, aprobado) {
    var d = dbLocal(), p = d.pedidos.filter(function (x) { return x.id === pedidoId; })[0];
    if (!p) return Promise.reject(new Error('Pedido no encontrado'));
    p.mp_estado = aprobado ? 'approved' : 'rejected';
    if (aprobado) { p.estado = 'pagado'; if (!p.stock_descontado) moverStockLocal(d, p, -1); }
    dbGuardar(d); return Promise.resolve({ estado: p.mp_estado });
  },
  pagarConMP: function (pedidoId, formData) {
    return fetch(CFG.SB_URL + '/functions/v1/mp-pago', {
      method: 'POST',
      headers: { apikey: CFG.SB_KEY, Authorization: 'Bearer ' + CFG.SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ pedido: pedidoId, sesion: SESION, pago: formData })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || ('Error ' + r.status));
        return j;
      });
    });
  }
};

// ---------- lo que usa el PANEL (sb = cliente de supabase-js con la sesión de Leysa) ----------
var PANEL_API = {
  // {inicio: 'AAAA-MM-DD'|null, conteo: {visto|carrito|busca|sin|agotado: {clave: n}}, vendido: {producto: n}}
  compras: function (sb, dias) {
    if (!PRUEBA) return sb.rpc('tienda_resumen_compras', { t: CFG.TIENDA, dias: dias }).then(function (r) { if (r.error) throw r.error; return r.data; });
    var d = dbLocal(), desde = diaCba(Date.now() - (dias - 1) * 864e5), r = { inicio: null, conteo: {}, vendido: {} };
    (d.conteo || []).forEach(function (x) {
      if (!r.inicio || x.dia < r.inicio) r.inicio = x.dia;
      if (x.dia >= desde) { var m = r.conteo[x.tipo] = r.conteo[x.tipo] || {}; m[x.clave] = (m[x.clave] || 0) + x.n; }
    });
    d.pedidos.forEach(function (p) {
      if (['pagado', 'confirmado', 'entregado'].indexOf(p.estado) >= 0 && diaCba(new Date(p.creado).getTime()) >= desde)
        p.items.forEach(function (i) { r.vendido[i.id] = (r.vendido[i.id] || 0) + i.cant; });
    });
    return Promise.resolve(r);
  },
  stock: function (sb) {
    if (PRUEBA) return Promise.resolve(copiar(dbLocal().stock));
    return sb.from('tienda_stock').select('producto,stock').eq('tienda_id', CFG.TIENDA).then(function (r) {
      if (r.error) throw r.error;
      var m = {}; r.data.forEach(function (f) { m[f.producto] = f.stock; }); return m;
    });
  },
  guardarStock: function (sb, cambios) { // {pid: n}
    var ks = Object.keys(cambios);
    if (!ks.length) return Promise.resolve();
    if (PRUEBA) { var d = dbLocal(); ks.forEach(function (k) { d.stock[k] = cambios[k]; }); dbGuardar(d); return Promise.resolve(); }
    var filas = ks.map(function (k) { return { tienda_id: CFG.TIENDA, producto: k, stock: cambios[k] }; });
    return sb.from('tienda_stock').upsert(filas).then(function (r) { if (r.error) throw r.error; });
  },
  pedidos: function (sb) {
    if (PRUEBA) return Promise.resolve(copiar(dbLocal().pedidos));
    return sb.from('tienda_pedidos').select('*').eq('tienda_id', CFG.TIENDA).order('creado', { ascending: false }).limit(150)
      .then(function (r) { if (r.error) throw r.error; return r.data; });
  },
  estado: function (sb, id, nuevo) {
    if (!PRUEBA) return sb.rpc('tienda_estado', { pid: id, nuevo: nuevo }).then(function (r) { if (r.error) throw r.error; });
    var d = dbLocal(), p = d.pedidos.filter(function (x) { return x.id === id; })[0];
    if (!p) return Promise.reject(new Error('Pedido no encontrado'));
    if (['confirmado', 'pagado', 'entregado'].indexOf(nuevo) >= 0 && !p.stock_descontado) {
      var falta = p.items.filter(function (i) { return (d.stock[i.id] || 0) < i.cant; })[0];
      if (falta) return Promise.reject(new Error('Ya no queda stock de ' + falta.nombre));
      moverStockLocal(d, p, -1);
    }
    if ((nuevo === 'cancelado' || nuevo === 'pendiente') && p.stock_descontado) moverStockLocal(d, p, 1);
    p.estado = nuevo; dbGuardar(d); return Promise.resolve();
  }
};
