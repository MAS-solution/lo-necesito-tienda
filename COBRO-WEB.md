# lo necesito. · Poner en marcha la tienda y el cobro con tarjeta

## Cómo funciona

1. El cliente agrega productos al carrito. Mientras los tiene ahí, quedan **guardados para él** (20 min, configurable) y nadie más los puede comprar.
2. Completa nombre, celular, entrega y forma de pago, y aprieta "Hacer pedido". La **base calcula el total** (precio, promo del día, envío, recargo): el navegador no puede cambiarlo.
3. Según la forma de pago:
   - **Efectivo / Transferencia / Tarjeta cobrada por ella**: el pedido entra como **Nuevo**, aparta el stock y el cliente lo manda por WhatsApp (o el comprobante de la transferencia). Leysa lo **Confirma** en el panel y ahí se descuenta el stock; si lo cancela, el stock se libera.
   - **Tarjeta en la página**: se abre el formulario de **Mercado Pago dentro de la tienda**. El cliente carga número, vencimiento, código, DNI y elige las cuotas. Si se aprueba, el pedido queda **Pagado**, el stock se descuenta solo y la plata entra a la cuenta de Mercado Pago de Leysa.
4. Los datos de la tarjeta **nunca pasan por la página ni por nuestra base**: los toma Mercado Pago y nos devuelve un código de un solo uso. Por eso no hace falta certificación de seguridad propia (PCI).

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | la tienda |
| `panel.html` | el panel de Leysa: pedidos, productos con stock, categorías, formas de pago, promos, entrega, portada, versiones |
| `contenido.js` | contenido inicial (lo que ella guarda en el panel lo pisa) |
| `datos.js` | cuentas de precios + conexión con la base + simulación del modo prueba |
| `config.js` | Supabase, id de la tienda, **Public Key** de Mercado Pago |
| `sql/tienda_lonecesito.sql` | tablas y funciones (stock, reservas, pedidos, secretos) |
| `supabase/functions/mp-pago` | cobra la tarjeta (servidor) |
| `supabase/functions/mp-webhook` | recibe los avisos de Mercado Pago (pagos que se aprueban después, devoluciones) |

**Modo prueba:** `index.html?prueba` y `panel.html?prueba`. Todo queda en el navegador y la tarjeta es simulada. Para ver un rechazo, poné RECHAZADA como titular.

## Paso a paso para dejarla andando (sin cobro con tarjeta)

1. **SQL**: Supabase (proyecto mas-consultorios) → SQL Editor → pegar y correr `sql/tienda_lonecesito.sql`. Se puede volver a correr sin romper nada.
2. **Usuario de Leysa**: Authentication → Users → Add user (su mail y una contraseña). Después correr:
   `insert into public.tienda_admins (tienda_id, email) values ('lonecesito', 'SU-MAIL') on conflict do nothing;`
3. **Publicar** (igual que Mal Parida): repo + GitHub Pages + dominio. Ella entra al panel en `/panel.html`.
4. En el panel: su **WhatsApp**, el **alias** para transferir, los precios y el stock reales.

## Para prender el cobro con tarjeta en la página

**Lo hace Leysa (la cuenta tiene que ser de ella, porque la plata va a ella):**
1. Tener cuenta de **Mercado Pago** a su nombre, con la identidad validada.
2. Entrar a <https://www.mercadopago.com.ar/developers/panel/app> → **Crear aplicación** → tipo "Pagos online", producto **Checkout Bricks**, "¿Usás plataforma de e-commerce?" → No.
3. En la aplicación, ir a **Credenciales de producción** (completa los datos del negocio y la URL de la tienda) y pasarnos:
   - **Public Key** (empieza con `APP_USR-`): es pública, va en la página.
   - **Access Token** (empieza con `APP_USR-`, es largo): es **secreto**. Que lo pase por un medio privado y nunca por un grupo.
4. Elegir en su cuenta en **cuántos días quiere cobrar** el dinero (Tu negocio → Costos). Cuanto antes lo cobra, más alta es la comisión. Con eso se decide el **Recargo por pagar con tarjeta en la página** del panel.

**Lo hacemos nosotros:**
1. Guardar el Access Token (no va al repo):
   ```sql
   insert into public.tienda_secretos (tienda_id, mp_access_token) values ('lonecesito', 'APP_USR-...')
     on conflict (tienda_id) do update set mp_access_token = excluded.mp_access_token;
   ```
2. Subir las 2 funciones (una vez, desde esta carpeta, con el CLI de Supabase logueado):
   ```
   npx supabase functions deploy mp-pago --project-ref mpfrcnrdlyjmrlxpttrb
   npx supabase functions deploy mp-webhook --no-verify-jwt --project-ref mpfrcnrdlyjmrlxpttrb
   ```
   (`SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` ya las tienen las funciones; no hay que cargar nada más).
3. Poner la Public Key en `config.js` → `MP_PUBLIC_KEY: 'APP_USR-...'` y publicar.
4. Leysa tilda **"Cobrar con tarjeta en la página"** en el panel (Formas de pago). Mientras no haya Public Key, la tienda real **no muestra** esa opción aunque esté tildada.
5. **Probar con plata real de poco monto**: un producto de prueba de $ 100, pagarlo con una tarjeta propia, ver que entra como Pagado y devolverlo desde Mercado Pago.

## Cuotas, recargos y devoluciones

- **Cuotas en la página**: las ofrece Mercado Pago, con el interés que cobra Mercado Pago al cliente. Si Leysa quiere ofrecer **cuotas sin interés**, se activan en su cuenta de Mercado Pago y el costo lo paga ella.
- **Recargo en la página (%)**: cubre la comisión de Mercado Pago. Se suma al total antes de pagar y el cliente lo ve.
- **"Tarjeta cobrada por vos"**: es lo de antes, una tabla con el recargo por tarjeta y cuotas para cuando ella cobra con posnet o link. Se puede apagar.
- **Devolver un pago**: desde la app de Mercado Pago (Actividad → el pago → Devolver). Después, en el panel, Cancelar el pedido para que vuelva el stock.
- **Contracargos** (el cliente desconoce la compra con su banco): conviene guardar la prueba de entrega (foto, mensaje de retiro, número de seguimiento del envío).

## Cosas a tener en cuenta

- Un pedido "Pagando con tarjeta" aparta el stock **30 minutos**. Si no paga, se libera solo.
- Cada visitante puede tener hasta 30 productos distintos y hacer 5 pedidos por hora: así nadie bloquea la tienda a propósito.
- El precio y el total los calcula la base (`tienda_pedir`) y el pago se cobra por ese total. El webhook va a buscar el pago a Mercado Pago con el token, así que un aviso falso no puede marcar nada como pagado.
