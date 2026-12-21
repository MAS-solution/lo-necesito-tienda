# Carga los productos que Leysa mando por WhatsApp el 20/12 (fotos en _entrada/21-12/fotos).
import os, sys, json, re
from PIL import Image
RAIZ = sys.argv[1]
SRC = os.path.join(RAIZ, '_entrada', '21-12', 'fotos')
M = 'Mochilas'; C = 'Carteras y bandoleras'; R = 'Riñoneras'; P = 'Portacelulares'; B = 'Billeteras'; V = 'Accesorios para viaje'
# id, nombre, cat, precio, desc, medidas, fotos
PR = [
 ('m1','Mochila de viaje Influencer',M,68000,'Color beige con detalles en aqua. En las últimas fotos se ve por dentro (mismo modelo en otro color).','Alto 46 cm · ancho 29 cm · profundidad 16 cm',['1740-0','1740-1','1740-2','1745-0','1745-1','1745-2']),
 ('m2','Mochila Amayra negra',M,66000,'Color negro.','Alto 37 cm · ancho 29 cm · profundidad 12 cm',['1746-0','1746-1','1746-2']),
 ('m3','Mochila Street Amayra',M,52000,'Color camel.','Alto 34 cm · ancho 26 cm · profundidad 13 cm',['1752-0','1752-1','1753-0','1753-1']),
 ('c1','Cartera Totebag con neceser Trendy',C,58500,'Color beige. Medidas en la imagen.','',['1759-0','1759-1']),
 ('c2','Cartera Trendy kaki',C,57000,'Color kaki, gamuzada. Incluye tira larga regulable y desmontable.','Alto 25 cm · ancho 35 cm',['1803-0','1803-1','1803-2']),
 ('c3','Cartera bandolera Amayra camel',C,28000,'Color camel.','Alto 16 cm · ancho 20 cm · profundidad 8 cm (aprox.)',['1807-0','1807-1']),
 ('c4','Cartera bandolera Amayra camel con hebilla',C,28000,'Color camel.','Alto 18 cm · ancho 20 cm · profundidad 8 cm (aprox.)',['1813-0','1813-1']),
 ('c5','Cartera bandolera Amayra negra',C,34000,'Color negro. Doble cierre y hebilla.','Alto 19 cm · ancho 26 cm · profundidad 9 cm',['1816-0a','1816-1a','1816-2a','1816-3a']),
 ('c6','Bandolera Cruz de la Rosa',C,54000,'Color negro. Doble cierre, tira ancha regulable.','Alto 13 cm · ancho 21 cm · profundidad 8 cm',['1820-0a','1820-1a','1821-0a','1821-1a']),
 ('r1','Riñonera Amayra verde',R,50000,'Color verde.','Alto 22 cm · ancho 35 cm · profundidad 8,5 cm',['1827-0a','1827-1a','1827-2a','1827-3a']),
 ('r2','Riñonera Amayra negra',R,38000,'Color negro.','Alto 20 cm · ancho 29 cm',['1830-0','1830-1']),
 ('p1','Portacelular Amayra negro',P,24500,'Color negro.','Alto 12 cm · ancho 19 cm · profundidad 2 cm',['1835-0a','1835-1a','1835-2a','1835-3a','extra-1835-1']),
 ('p2','Portacelular Amayra camel con tachas',P,24000,'Color camel, detalles laterales con tachas.','Alto 19 cm · ancho 12 cm · profundidad 2 cm',['1843-0a','1843-1a','1843-2a','1843-3a','extra-1843-9']),
 ('p3','Portacelular Amayra crema con tachas',P,24000,'Color crema, detalles laterales con tachas.','Alto 19 cm · ancho 12 cm · profundidad 2 cm',['1845-0a','1845-1a','1845-2a','1845-3a','extra-1845-2']),
 ('p4','Portacelular Amayra negro con tachas',P,24000,'Color negro, detalles laterales con tachas.','Alto 19 cm · ancho 12 cm · profundidad 2 cm',['1845-4','1845-5']),
 ('p5','Portacelular Amayra negro doble cierre',P,22500,'Color negro, doble cierre.','Alto 19 cm · ancho 12 cm · profundidad 2 cm',['1847-0a','1847-1a','1847-2a','1847-3a']),
 ('p6','Portacelular Amayra negro con cadena',P,19500,'Color negro.','Alto 18,5 cm · ancho 10,5 cm · profundidad 3 cm',['1849-4','1849-5']),
 ('b1','Billetera Amayra negra grande',B,15000,'Color negro. Tamaño grande, simple.','Alto 10 cm · ancho 19 cm · profundidad 2 cm',['2155-0','2155-1']),
 ('b2','Billetera Amayra camel grande',B,15000,'Color camel. Tamaño grande, simple.','Alto 10 cm · ancho 19 cm · profundidad 2 cm',['2156-0','2155-1']),
 ('b3','Billetera Amayra negra con plateado',B,17000,'Color negro con detalles en plateado. Tamaño grande, simple.','Alto 10 cm · ancho 19 cm · profundidad 2 cm',['2158-0','2158-1']),
 ('b4','Billetera Amayra camel doble cierre',B,18000,'Color camel, doble cierre.','Alto 10,5 cm · ancho 19 cm · profundidad 4 cm',['2201-0a','2201-1a','2201-2a','2201-3a','extra-2201-3']),
 ('b5','Billetera tarjetero Amayra verde',B,19000,'Color verde.','Alto 10 cm · ancho 12 cm · profundidad 2,5 cm',['2206-0','2206-1','2206-2']),
 ('b6','Billetera tarjetero Amayra beige',B,19000,'Color beige.','Alto 10 cm · ancho 12 cm · profundidad 2,5 cm',['2208-0','2206-1']),
 ('b7','Billetera tarjetero Amayra camel',B,19000,'Color camel, hebilla dorada.','Alto 10 cm · ancho 12 cm · profundidad 2,5 cm',['2214-0']),
 ('b8','Billetera Amayra gris chica',B,15000,'Color gris. Tamaño chico, doble.','',['2217-0','2226-1']),
 ('b9','Billetera Amayra camel chica con tachas',B,15000,'Color camel. Tamaño chico, doble, tira con tachas.','',['2222-0','2223-0']),
 ('b10','Billetera Amayra negra chica con tachas',B,15000,'Color negro. Tamaño chico, doble, tira con tachas.','',['2223-1','2223-0']),
 ('b11','Billetera Amayra verde agua',B,15000,'Color verde agua.','Alto 10 cm · ancho 13 cm · profundidad 3 cm',['2226-0','2226-1']),
 ('b12','Billetera Amayra camel',B,15000,'Color camel.','Alto 10 cm · ancho 13 cm · profundidad 3 cm',['2228-0','2226-1']),
 ('b13','Billetera Lima',B,32000,'Color chocolate con detalles en dorado.','12,5 x 5 x 10,5 cm',['2234-0a','2234-1a','2235-0a','2235-1a']),
 ('b14','Billetera múltiple',B,29500,'En tonos beige. Incluye espejo.','19,5 x 1,5 x 10,4 cm',['2241-0']),
 ('b15','Billetera Muaa',B,21000,'Negra con detalles en rosa lila. Dos compartimientos: monedero y billetera. Llavero desmontable.','',['2253-0','2253-1']),
 ('b16','Billetera Trendy bordó',B,14000,'Color bordó. Grande, simple, de un cierre.','Ancho 20 cm · alto 10 cm · profundidad 3 cm',['2302-0']),
 ('b17','Billetera Trendy suela',B,16000,'Color suela. Grande, doble cierre, con correa de mano.','',['2304-0','2304-1']),
 ('b18','Billetera Trendy camel',B,20500,'Color camel. Grande, con espacio fichero y monedero.','',['2312-0','2312-1']),
 ('v1','Portadocumentos Chimola',V,34000,'Color oliva.','15 x 1,5 x 11,5 cm',['2331-0','2331-1','2331-2']),
]
os.makedirs(os.path.join(RAIZ,'img'),exist_ok=True)
prods=[]
for pid,nom,cat,pre,desc,med,fs in PR:
    rutas=[]
    for i,f in enumerate(fs):
        im=Image.open(os.path.join(SRC,f+'.jpg')).convert('RGB'); im.thumbnail((1024,1024))
        r='img/%s-%d.jpg'%(pid,i+1); im.save(os.path.join(RAIZ,r),quality=82,optimize=True); rutas.append(r)
    prods.append({'id':pid,'nombre':nom,'cat':cat,'precio':pre,'stock':1,'foto':rutas[0],'fotos':rutas[1:],'desc':desc,'medidas':med})
def js(p):
    return "    { id: %s, nombre: %s, cat: %s, precio: %d, stock: 1, foto: %s, fotos: [%s], desc: %s, medidas: %s }" % (
        json.dumps(p['id']),json.dumps(p['nombre'],ensure_ascii=False),json.dumps(p['cat'],ensure_ascii=False),p['precio'],json.dumps(p['foto']),
        ', '.join(json.dumps(x) for x in p['fotos']),json.dumps(p['desc'],ensure_ascii=False),json.dumps(p['medidas'],ensure_ascii=False))
ruta=os.path.join(RAIZ,'contenido.js'); s=open(ruta,encoding='utf-8').read()
i=s.index("medidas: 'Alto 42 cm · ancho 39 cm · profundidad 2 cm' }")+len("medidas: 'Alto 42 cm · ancho 39 cm · profundidad 2 cm' }")
assert "id: 'm1'" not in s
s=s[:i]+',\n'+',\n'.join(js(p) for p in prods)+s[i:]
open(ruta,'w',encoding='utf-8',newline='\n').write(s)
print(len(prods),'productos')
