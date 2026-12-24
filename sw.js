// Avisos de pedidos del panel. Solo muestra notificaciones: no guarda páginas ni toca la tienda.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.titulo || 'Entró un pedido', {
    body: d.texto || 'Abrí el panel para verlo.', icon: 'img/panel-192.png', badge: 'img/panel-badge.png',
    tag: d.tag || 'pedido', renotify: true, requireInteraction: true, vibrate: [200, 100, 200], data: { pedido: d.pedido || null }
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var id = e.notification.data && e.notification.data.pedido, url = new URL('panel.html' + (id ? '#pedido-' + id : ''), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
    var c = l.filter(function (x) { return /\/panel(\.html)?([?#]|$)/.test(x.url); })[0];
    if (!c) return self.clients.openWindow(url);
    if (id) c.postMessage({ pedido: id });
    return c.focus();
  }));
});
