// Configuración de la tienda. TIENDA = id de la fila en tienda_sitios (Supabase global de MAS).
// MP_PUBLIC_KEY: "Public Key" de PRODUCCIÓN de la cuenta de Mercado Pago de Leysa (es pública, puede ir acá).
// El "Access Token" NUNCA va acá: va en la tabla tienda_secretos (ver COBRO-WEB.md).
// Mientras MP_PUBLIC_KEY esté vacío, el pago con tarjeta en la página funciona solo en modo prueba (simulado).
var CFG = {
  SB_URL: 'https://mpfrcnrdlyjmrlxpttrb.supabase.co',
  SB_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1wZnJjbnJkbHlqbXJseHB0dHJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ5NjIxNzUsImV4cCI6MjExMDUzODE3NX0.SNBQTpLdnd_M5NxgrNO1xnwiaVbesR05tMqdLTvGX4Q',
  TIENDA: 'lonecesito',
  BUCKET: 'tiendas',
  WA_MAS: '5493513107481',
  MP_PUBLIC_KEY: ''
};
