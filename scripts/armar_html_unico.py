"""Arma 2 HTML de un solo archivo (tienda + panel, en modo prueba, fotos adentro) para mostrar sin servidor.
Uso: python -I scripts/armar_html_unico.py <carpeta lo-necesito-tienda> <carpeta salida>"""
import base64, re, sys, pathlib
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
T, P = 'Tienda lo necesito (prueba).html', 'Panel lo necesito (prueba).html'
def datauri(m):
    f = src / m.group(1)
    if not f.exists(): print('  falta foto (queda sin foto):', m.group(1)); return ''
    return 'data:image/jpeg;base64,' + base64.b64encode(f.read_bytes()).decode()
def js(n):
    t = (src / n).read_text(encoding='utf-8')
    return '<script>\n' + re.sub(r"(img/[\w\-]+\.jpe?g)", datauri, t) + '\n</script>'
for entrada, salida in (('index.html', T), ('panel.html', P)):
    h = (src / entrada).read_text(encoding='utf-8')
    h = h.replace('<script src="config.js?v=7"></script>', "<script>sessionStorage.setItem('ln-prueba','1')</script>\n" + js('config.js'))
    h = h.replace('<script src="contenido.js?v=7"></script>', js('contenido.js')).replace('<script src="datos.js?v=7"></script>', js('datos.js'))
    h = h.replace('panel.html?prueba', P).replace("'index.html' + (PRUEBA ? '?prueba' : '')", repr(T)).replace("location.href = 'index.html?prueba'", 'location.href = ' + repr(T))
    assert 'src="config.js' not in h and "'img/" not in h, entrada
    (out / salida).write_text(h, encoding='utf-8'); print(salida, round((out / salida).stat().st_size / 1e6, 2), 'MB')
