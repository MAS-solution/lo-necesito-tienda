// Contenido inicial de la tienda. Lo que Leysa cambie en el panel se guarda en Supabase
// (tienda_sitios.contenido) y pisa esto. El STOCK no vive acá: está en la tabla tienda_stock
// ("stock" de cada producto es solo el valor con el que arranca la tienda).
// Porcentajes (recargos, descuentos) van como número: 10 = 10 %.
var CONTENIDO_BASE = {
  aviso: '',
  portada: {
    lema: 'Marroquinería y más ♥',
    titulo: 'No lo quiero,',
    titulo2: 'LO NECESITO.',
    texto: 'Mochilas, carteras, billeteras, bolsos, accesorios y más. Elegí, armá tu carrito y hacé tu pedido. Retiro en Villa de Soto o envío.'
  },
  contacto: { whatsapp: '', instagram: 'lo.necesito.1' },
  reservaMin: 20,
  // Secciones (botones grandes) y sus categorías (botones chicos), como las ordenó Leysa el 19/12.
  secciones: [
    { nombre: 'Marroquinería', cats: ['Billeteras', 'Mochilas', 'Portacosméticos', 'Portacelulares', 'Carteras y bandoleras', 'Riñoneras', 'Bolsos playeros', 'Bolsos'] },
    { nombre: 'Accesorios', cats: ['Bijou: collares y pulseras', 'Cintos', 'Accesorios para viaje'] }
  ],
  // foto = la principal; fotos = las demás (se ven al tocar el producto). medidas = texto libre.
  productos: [
    { id: 'a1', nombre: 'Bolso playero Amayra yute', cat: 'Bolsos playeros', precio: 19000, stock: 1, foto: 'img/amayra-1-1.jpg', fotos: ['img/amayra-1-2.jpg', 'img/amayra-1-3.jpg'], desc: '', medidas: 'Alto 35 cm · ancho 40 cm' },
    { id: 'a2', nombre: 'Bolso playero Amayra', cat: 'Bolsos playeros', precio: 31000, stock: 1, foto: 'img/amayra-2-1.jpg', fotos: ['img/amayra-2-2.jpg', 'img/amayra-2-3.jpg'], desc: '', medidas: 'Alto 34 cm · ancho 44 cm · profundidad 2 cm (aprox.)' },
    { id: 'a3', nombre: 'Bolso playero Amayra camel', cat: 'Bolsos playeros', precio: 41000, stock: 1, foto: 'img/amayra-3-1.jpg', fotos: ['img/amayra-3-2.jpg', 'img/amayra-3-3.jpg', 'img/amayra-3-4.jpg'], desc: 'Color camel. Forrado.', medidas: 'Alto 41 cm · ancho 53 cm · profundidad 2 cm' },
    { id: 'a4', nombre: 'Bolso playero Amayra camel y chocolate', cat: 'Bolsos playeros', precio: 37500, stock: 1, foto: 'img/amayra-4-1.jpg', fotos: ['img/amayra-4-2.jpg', 'img/amayra-4-3.jpg', 'img/amayra-4-4.jpg', 'img/amayra-4-5.jpg', 'img/amayra-4-6.jpg'], desc: 'Color camel con detalles en chocolate. Forrado.', medidas: 'Alto 42 cm · ancho 39 cm · profundidad 2 cm' },
    { id: 'p1', nombre: 'Mochila matera', cat: 'Mochilas', precio: 38900, stock: 4, foto: 'img/ig-00.jpg', desc: '' },
    { id: 'p2', nombre: 'Mochila urbana cuero eco', cat: 'Mochilas', precio: 42500, stock: 3, foto: 'img/ig-04.jpg', desc: '' },
    { id: 'p3', nombre: 'Bandolera beige', cat: 'Carteras y bandoleras', precio: 27900, stock: 2, foto: 'img/ig-02.jpg', desc: '' },
    { id: 'p4', nombre: 'Riñonera verde oliva', cat: 'Riñoneras', precio: 24900, stock: 5, foto: 'img/ig-03.jpg', desc: '' },
    { id: 'p5', nombre: 'Cartera Ciao Bella', cat: 'Carteras y bandoleras', precio: 46500, stock: 1, foto: 'img/ig-05.jpg', desc: '' },
    { id: 'p6', nombre: 'Cartera taupe doble cierre', cat: 'Carteras y bandoleras', precio: 33900, stock: 2, foto: 'img/ig-11.jpg', desc: '' },
    { id: 'p7', nombre: 'Cartera con solapa', cat: 'Carteras y bandoleras', precio: 36500, stock: 3, foto: 'img/ig-14.jpg', desc: '' },
    { id: 'p8', nombre: 'Billetera con hebilla', cat: 'Billeteras', precio: 18700, stock: 6, foto: 'img/ig-07.jpg', desc: '' },
    { id: 'p9', nombre: 'Billetera con broche', cat: 'Billeteras', precio: 19900, stock: 4, foto: 'img/ig-06.jpg', desc: '' },
    { id: 'p10', nombre: 'Billetera doble cierre', cat: 'Billeteras', precio: 21900, stock: 2, foto: 'img/ig-08.jpg', desc: '' },
    { id: 'p11', nombre: 'Cartuchera organizadora', cat: 'Portacosméticos', precio: 15800, stock: 8, foto: 'img/ig-01.jpg', desc: '' },
    { id: 'p12', nombre: 'Portacosméticos de cuero', cat: 'Portacosméticos', precio: 13500, stock: 4, foto: 'img/ig-09.jpg', desc: '' },
    { id: 'p13', nombre: 'Set portacosméticos rayado', cat: 'Portacosméticos', precio: 16900, stock: 5, foto: 'img/ig-10.jpg', desc: '' },
    { id: 'p14', nombre: 'Neceser trío', cat: 'Portacosméticos', precio: 14900, stock: 3, foto: 'img/ig-13.jpg', desc: '' }
  ],
  entrega: { retiro: true, lugarRetiro: 'Villa de Soto', envio: true, costoEnvio: 3500, textoEnvio: 'Envíos a todo el país' },
  pagos: {
    efectivo: true,
    transferencia: true, alias: '', titular: '',
    // Tarjeta "por WhatsApp" (le cobra ella con su posnet/link): recargo por tarjeta y cuotas
    tarjeta: true,
    tarjetas: [
      { nombre: 'Visa / Master · 1 pago', recargo: 10, cuotas: 1 },
      { nombre: 'Visa / Master · 3 cuotas', recargo: 22, cuotas: 3 },
      { nombre: 'Visa / Master · 6 cuotas', recargo: 38, cuotas: 6 },
      { nombre: 'Naranja · 1 pago', recargo: 12, cuotas: 1 },
      { nombre: 'Naranja · 3 cuotas', recargo: 25, cuotas: 3 }
    ],
    // Tarjeta EN LA PÁGINA con Mercado Pago (el cliente carga la tarjeta y paga ahí mismo).
    // Apagado hasta conectar la cuenta de Mercado Pago de Leysa. Las cuotas las ofrece Mercado Pago.
    web: false,
    recargoWeb: 8
  },
  // Promociones: se activan solas entre "desde" y "hasta" (mes-día). Tema = colores de la página.
  promos: [
    { nombre: 'Día de la Madre', texto: 'Día de la Madre: 15% OFF en carteras y billeteras', tema: 'madre', cats: ['Carteras y bandoleras', 'Billeteras'], desc: 15, desde: '10-01', hasta: '10-19', activa: true },
    { nombre: 'Black Friday', texto: 'BLACK FRIDAY: 20% OFF en toda la tienda', tema: 'black', cats: [], desc: 20, desde: '11-27', hasta: '11-30', activa: true },
    { nombre: 'Navidad', texto: 'Regalos de Navidad: 10% OFF en toda la tienda', tema: 'navidad', cats: [], desc: 10, desde: '12-15', hasta: '12-24', activa: false }
  ],
  pie: { texto: 'Marroquinería y más · Villa de Soto, Córdoba' }
};

// Temas de color para las promos (el diseño lo maneja MAS; ella solo elige cuál).
var TEMAS = { normal: 'Normal (fucsia)', madre: 'Día de la Madre (rosa)', black: 'Black Friday (negro)', navidad: 'Navidad (rojo)' };
