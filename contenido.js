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
    { id: 'a2', nombre: 'Bolso playero Amayra tejido', cat: 'Bolsos playeros', precio: 31000, stock: 1, foto: 'img/amayra-2-1.jpg', fotos: ['img/amayra-2-2.jpg', 'img/amayra-2-3.jpg'], desc: '', medidas: 'Alto 34 cm · ancho 44 cm · profundidad 2 cm (aprox.)' },
    { id: 'a3', nombre: 'Bolso playero Amayra camel', cat: 'Bolsos playeros', precio: 41000, stock: 1, foto: 'img/amayra-3-1.jpg', fotos: ['img/amayra-3-2.jpg', 'img/amayra-3-3.jpg', 'img/amayra-3-4.jpg'], desc: 'Color camel. Forrado.', medidas: 'Alto 41 cm · ancho 53 cm · profundidad 2 cm' },
    { id: 'a4', nombre: 'Bolso playero Amayra camel y chocolate', cat: 'Bolsos playeros', precio: 37500, stock: 1, foto: 'img/amayra-4-1.jpg', fotos: ['img/amayra-4-2.jpg', 'img/amayra-4-3.jpg', 'img/amayra-4-4.jpg', 'img/amayra-4-5.jpg'], desc: 'Color camel con detalles en chocolate. Forrado.', medidas: 'Alto 42 cm · ancho 39 cm · profundidad 2 cm' },
    { id: "m1", nombre: "Mochila de viaje Influencer", cat: "Mochilas", precio: 68000, stock: 1, foto: "img/m1-1.jpg", fotos: ["img/m1-2.jpg", "img/m1-3.jpg", "img/m1-4.jpg", "img/m1-5.jpg", "img/m1-6.jpg"], desc: "Color beige con detalles en aqua. En las últimas fotos se ve por dentro (mismo modelo en otro color).", medidas: "Alto 46 cm · ancho 29 cm · profundidad 16 cm" },
    { id: "m2", nombre: "Mochila Amayra negra", cat: "Mochilas", precio: 66000, stock: 1, foto: "img/m2-1.jpg", fotos: ["img/m2-2.jpg", "img/m2-3.jpg"], desc: "Color negro.", medidas: "Alto 37 cm · ancho 29 cm · profundidad 12 cm" },
    { id: "m3", nombre: "Mochila Street Amayra", cat: "Mochilas", precio: 52000, stock: 1, foto: "img/m3-1.jpg", fotos: ["img/m3-2.jpg", "img/m3-3.jpg", "img/m3-4.jpg"], desc: "Color camel.", medidas: "Alto 34 cm · ancho 26 cm · profundidad 13 cm" },
    { id: "c1", nombre: "Cartera Totebag con neceser Trendy", cat: "Carteras y bandoleras", precio: 58500, stock: 1, foto: "img/c1-1.jpg", fotos: ["img/c1-2.jpg"], desc: "Color beige. Medidas en la imagen.", medidas: "" },
    { id: "c2", nombre: "Cartera Trendy kaki", cat: "Carteras y bandoleras", precio: 57000, stock: 1, foto: "img/c2-1.jpg", fotos: ["img/c2-2.jpg", "img/c2-3.jpg"], desc: "Color kaki, gamuzada. Incluye tira larga regulable y desmontable.", medidas: "Alto 25 cm · ancho 35 cm" },
    { id: "c3", nombre: "Cartera bandolera Amayra camel 16 cm", cat: "Carteras y bandoleras", precio: 28000, stock: 1, foto: "img/c3-1.jpg", fotos: ["img/c3-2.jpg"], desc: "Color camel.", medidas: "Alto 16 cm · ancho 20 cm · profundidad 8 cm (aprox.)" },
    { id: "c4", nombre: "Cartera bandolera Amayra camel 18 cm", cat: "Carteras y bandoleras", precio: 28000, stock: 1, foto: "img/c4-1.jpg", fotos: ["img/c4-2.jpg"], desc: "Color camel.", medidas: "Alto 18 cm · ancho 20 cm · profundidad 8 cm (aprox.)" },
    { id: "c5", nombre: "Cartera bandolera Amayra negra", cat: "Carteras y bandoleras", precio: 34000, stock: 1, foto: "img/c5-1.jpg", fotos: ["img/c5-2.jpg", "img/c5-3.jpg", "img/c5-4.jpg"], desc: "Color negro. Doble cierre y hebilla.", medidas: "Alto 19 cm · ancho 26 cm · profundidad 9 cm" },
    { id: "c6", nombre: "Bandolera Cruz de la Rosa", cat: "Carteras y bandoleras", precio: 54000, stock: 1, foto: "img/c6-1.jpg", fotos: ["img/c6-2.jpg", "img/c6-3.jpg", "img/c6-4.jpg"], desc: "Color negro. Doble cierre, tira ancha regulable.", medidas: "Alto 13 cm · ancho 21 cm · profundidad 8 cm" },
    { id: "r1", nombre: "Riñonera Amayra verde", cat: "Riñoneras", precio: 50000, stock: 1, foto: "img/r1-1.jpg", fotos: ["img/r1-2.jpg", "img/r1-3.jpg", "img/r1-4.jpg"], desc: "Color verde.", medidas: "Alto 22 cm · ancho 35 cm · profundidad 8,5 cm" },
    { id: "r2", nombre: "Riñonera Amayra negra", cat: "Riñoneras", precio: 38000, stock: 1, foto: "img/r2-1.jpg", fotos: ["img/r2-2.jpg"], desc: "Color negro.", medidas: "Alto 20 cm · ancho 29 cm" },
    { id: "p1", nombre: "Portacelular Amayra negro", cat: "Portacelulares", precio: 24500, stock: 1, foto: "img/p1-1.jpg", fotos: ["img/p1-2.jpg", "img/p1-3.jpg", "img/p1-4.jpg", "img/p1-5.jpg"], desc: "Color negro.", medidas: "Alto 12 cm · ancho 19 cm · profundidad 2 cm" },
    { id: "p2", nombre: "Portacelular Amayra camel con tachas", cat: "Portacelulares", precio: 24000, stock: 1, foto: "img/p2-1.jpg", fotos: ["img/p2-2.jpg", "img/p2-3.jpg", "img/p2-4.jpg", "img/p2-5.jpg"], desc: "Color camel, detalles laterales con tachas.", medidas: "Alto 19 cm · ancho 12 cm · profundidad 2 cm" },
    { id: "p3", nombre: "Portacelular Amayra crema con tachas", cat: "Portacelulares", precio: 24000, stock: 1, foto: "img/p3-1.jpg", fotos: ["img/p3-2.jpg", "img/p3-3.jpg", "img/p3-4.jpg", "img/p3-5.jpg"], desc: "Color crema, detalles laterales con tachas.", medidas: "Alto 19 cm · ancho 12 cm · profundidad 2 cm" },
    { id: "p4", nombre: "Portacelular Amayra negro con tachas", cat: "Portacelulares", precio: 24000, stock: 1, foto: "img/p4-1.jpg", fotos: ["img/p4-2.jpg"], desc: "Color negro, detalles laterales con tachas.", medidas: "Alto 19 cm · ancho 12 cm · profundidad 2 cm" },
    { id: "p5", nombre: "Portacelular Amayra negro doble cierre", cat: "Portacelulares", precio: 22500, stock: 1, foto: "img/p5-1.jpg", fotos: ["img/p5-2.jpg", "img/p5-3.jpg", "img/p5-4.jpg"], desc: "Color negro, doble cierre.", medidas: "Alto 19 cm · ancho 12 cm · profundidad 2 cm" },
    { id: "p6", nombre: "Portacelular Amayra negro con cadena", cat: "Portacelulares", precio: 19500, stock: 1, foto: "img/p6-1.jpg", fotos: ["img/p6-2.jpg"], desc: "Color negro.", medidas: "Alto 18,5 cm · ancho 10,5 cm · profundidad 3 cm" },
    { id: "b1", nombre: "Billetera Amayra negra grande", cat: "Billeteras", precio: 15000, stock: 1, foto: "img/b1-1.jpg", fotos: ["img/b1-2.jpg"], desc: "Color negro. Tamaño grande, simple.", medidas: "Alto 10 cm · ancho 19 cm · profundidad 2 cm" },
    { id: "b2", nombre: "Billetera Amayra camel grande", cat: "Billeteras", precio: 15000, stock: 1, foto: "img/b2-1.jpg", fotos: ["img/b2-2.jpg"], desc: "Color camel. Tamaño grande, simple.", medidas: "Alto 10 cm · ancho 19 cm · profundidad 2 cm" },
    { id: "b3", nombre: "Billetera Amayra negra con plateado", cat: "Billeteras", precio: 17000, stock: 1, foto: "img/b3-1.jpg", fotos: ["img/b3-2.jpg"], desc: "Color negro con detalles en plateado. Tamaño grande, simple.", medidas: "Alto 10 cm · ancho 19 cm · profundidad 2 cm" },
    { id: "b4", nombre: "Billetera Amayra camel doble cierre", cat: "Billeteras", precio: 18000, stock: 1, foto: "img/b4-1.jpg", fotos: ["img/b4-2.jpg", "img/b4-3.jpg", "img/b4-4.jpg", "img/b4-5.jpg"], desc: "Color camel, doble cierre.", medidas: "Alto 10,5 cm · ancho 19 cm · profundidad 4 cm" },
    { id: "b5", nombre: "Billetera tarjetero Amayra verde", cat: "Billeteras", precio: 19000, stock: 1, foto: "img/b5-1.jpg", fotos: ["img/b5-2.jpg", "img/b5-3.jpg"], desc: "Color verde.", medidas: "Alto 10 cm · ancho 12 cm · profundidad 2,5 cm" },
    { id: "b6", nombre: "Billetera tarjetero Amayra beige", cat: "Billeteras", precio: 19000, stock: 1, foto: "img/b6-1.jpg", fotos: ["img/b6-2.jpg"], desc: "Color beige.", medidas: "Alto 10 cm · ancho 12 cm · profundidad 2,5 cm" },
    { id: "b7", nombre: "Billetera tarjetero Amayra camel", cat: "Billeteras", precio: 19000, stock: 1, foto: "img/b7-1.jpg", fotos: [], desc: "Color camel, hebilla dorada.", medidas: "Alto 10 cm · ancho 12 cm · profundidad 2,5 cm" },
    { id: "b8", nombre: "Billetera Amayra gris chica", cat: "Billeteras", precio: 15000, stock: 1, foto: "img/b8-1.jpg", fotos: ["img/b8-2.jpg"], desc: "Color gris. Tamaño chico, doble.", medidas: "" },
    { id: "b9", nombre: "Billetera Amayra camel chica con tachas", cat: "Billeteras", precio: 15000, stock: 1, foto: "img/b9-1.jpg", fotos: ["img/b9-2.jpg"], desc: "Color camel. Tamaño chico, doble, tira con tachas.", medidas: "" },
    { id: "b10", nombre: "Billetera Amayra negra chica con tachas", cat: "Billeteras", precio: 15000, stock: 1, foto: "img/b10-1.jpg", fotos: ["img/b10-2.jpg"], desc: "Color negro. Tamaño chico, doble, tira con tachas.", medidas: "" },
    { id: "b11", nombre: "Billetera Amayra verde agua", cat: "Billeteras", precio: 15000, stock: 1, foto: "img/b11-1.jpg", fotos: ["img/b11-2.jpg"], desc: "Color verde agua.", medidas: "Alto 10 cm · ancho 13 cm · profundidad 3 cm" },
    { id: "b12", nombre: "Billetera Amayra camel", cat: "Billeteras", precio: 15000, stock: 1, foto: "img/b12-1.jpg", fotos: ["img/b12-2.jpg"], desc: "Color camel.", medidas: "Alto 10 cm · ancho 13 cm · profundidad 3 cm" },
    { id: "b13", nombre: "Billetera Lima", cat: "Billeteras", precio: 32000, stock: 1, foto: "img/b13-1.jpg", fotos: ["img/b13-2.jpg", "img/b13-3.jpg", "img/b13-4.jpg"], desc: "Color chocolate con detalles en dorado.", medidas: "12,5 x 5 x 10,5 cm" },
    { id: "b14", nombre: "Billetera múltiple", cat: "Billeteras", precio: 29500, stock: 1, foto: "img/b14-1.jpg", fotos: [], desc: "En tonos beige. Incluye espejo.", medidas: "19,5 x 1,5 x 10,4 cm" },
    { id: "b15", nombre: "Billetera Muaa", cat: "Billeteras", precio: 21000, stock: 1, foto: "img/b15-1.jpg", fotos: ["img/b15-2.jpg"], desc: "Negra con detalles en rosa lila. Dos compartimientos: monedero y billetera. Llavero desmontable.", medidas: "" },
    { id: "b16", nombre: "Billetera Trendy bordó", cat: "Billeteras", precio: 14000, stock: 1, foto: "img/b16-1.jpg", fotos: [], desc: "Color bordó. Grande, simple, de un cierre.", medidas: "Ancho 20 cm · alto 10 cm · profundidad 3 cm" },
    { id: "b17", nombre: "Billetera Trendy suela", cat: "Billeteras", precio: 16000, stock: 1, foto: "img/b17-1.jpg", fotos: ["img/b17-2.jpg"], desc: "Color suela. Grande, doble cierre, con correa de mano.", medidas: "" },
    { id: "b18", nombre: "Billetera Trendy camel", cat: "Billeteras", precio: 20500, stock: 1, foto: "img/b18-1.jpg", fotos: ["img/b18-2.jpg"], desc: "Color camel. Grande, con espacio fichero y monedero.", medidas: "" },
    { id: "v1", nombre: "Portadocumentos Chimola", cat: "Accesorios para viaje", precio: 34000, stock: 1, foto: "img/v1-1.jpg", fotos: ["img/v1-2.jpg", "img/v1-3.jpg"], desc: "Color oliva.", medidas: "15 x 1,5 x 11,5 cm" }
  ],
  entrega: { retiro: true, lugarRetiro: 'Villa de Soto', envio: true, aCoordinar: true, costoEnvio: 0, gratisEn: 'Villa de Soto', textoEnvio: 'Envíos dentro de la provincia de Córdoba. Gratis en Villa de Soto. Al resto, el costo se coordina por WhatsApp.' },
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
