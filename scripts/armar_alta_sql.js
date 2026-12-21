// Regenera en sql/tienda_lonecesito.sql la parte "alta de lo necesito." (contenido + stock inicial) desde contenido.js.
// Uso: node scripts/armar_alta_sql.js
const fs = require('fs');
eval(fs.readFileSync('contenido.js', 'utf8') + ';global.C=CONTENIDO_BASE;');
const c = JSON.parse(JSON.stringify(C));
c.productos.forEach(p => delete p.stock);
const lit = s => "'" + s.replace(/'/g, "''") + "'";
const alta = "insert into public.tienda_sitios (id, nombre, contenido) values ('lonecesito', 'lo necesito.', " + lit(JSON.stringify(c)) + "::jsonb)\n  on conflict (id) do nothing;\n" +
  "insert into public.tienda_stock (tienda_id, producto, stock) values\n" +
  C.productos.map(p => "  ('lonecesito', " + lit(p.id) + ", " + (p.stock || 0) + ")").join(',\n') + "\n  on conflict do nothing;\n";
const f = 'sql/tienda_lonecesito.sql', s = fs.readFileSync(f, 'utf8');
const a = s.indexOf("insert into public.tienda_sitios (id, nombre, contenido) values ('lonecesito'");
const b = s.indexOf('-- Usuario de Leysa');
if (a < 0 || b < 0) throw new Error('no encuentro la sección de alta');
fs.writeFileSync(f, s.slice(0, a) + alta + '\n' + s.slice(b));
console.log(C.productos.length + ' productos');
