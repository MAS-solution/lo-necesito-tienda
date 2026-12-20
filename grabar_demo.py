"""Graba un video corto y saca pantallazos de la tienda en tamaño celular (Edge + Playwright).
Uso: con la tienda servida en http://127.0.0.1:8767 -> python grabar_demo.py
Deja el video en Escritorio\\Proyectos Walter\\lo necesito."""
import pathlib, shutil, subprocess, time
from playwright.sync_api import sync_playwright
import imageio_ffmpeg

URL = "http://127.0.0.1:8767/"
OUT = pathlib.Path.home() / "Desktop" / "Proyectos Walter" / "lo necesito"
TMP = pathlib.Path(__file__).parent / "_video"
OUT.mkdir(parents=True, exist_ok=True)
shutil.rmtree(TMP, ignore_errors=True)

def scroll(page, total, pasos=12, pausa=0.09):
    for _ in range(pasos):
        page.mouse.wheel(0, total / pasos); time.sleep(pausa)

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="es-AR")
    pg = ctx.new_page()
    TMP.mkdir(parents=True, exist_ok=True)
    cuadros = []
    cdp = ctx.new_cdp_session(pg)
    def cuadro(ev):
        n = len(cuadros); f = TMP / f"{n:05d}.jpg"
        f.write_bytes(__import__("base64").b64decode(ev["data"]))
        cuadros.append((f, ev["metadata"]["timestamp"]))
        try: cdp.send("Page.screencastFrameAck", {"sessionId": ev["sessionId"]})
        except Exception: pass
    cdp.on("Page.screencastFrame", cuadro)
    cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 90, "maxWidth": 780, "maxHeight": 1688, "everyNthFrame": 1})
    pg.goto(URL + "index.html?prueba"); pg.evaluate("localStorage.clear()"); pg.reload()
    pg.wait_for_load_state("networkidle"); time.sleep(2.2)
    pg.mouse.move(195, 500)
    scroll(pg, 700, 16, .1); time.sleep(1.2)
    scroll(pg, 700, 16, .1); time.sleep(1.0)
    scroll(pg, -1400, 12, .06); time.sleep(.6)
    pg.get_by_role("button", name="Marroquinería", exact=True).click(); time.sleep(1.4)
    pg.locator("h3[data-ver=a4]").click(); time.sleep(1.8)
    for _ in range(4):
        pg.locator(".flecha.der").click(); time.sleep(1.1)
    pg.locator("#ficha .agregar").click(); time.sleep(2.2)
    pg.locator("#nom").fill("Leysa"); time.sleep(1.5)
    pg.locator("#panel .x").click(); time.sleep(.8)
    pg.locator("h3[data-ver=a3]").click(); time.sleep(1.4)
    pg.locator(".flecha.der").click(); time.sleep(1.1)
    pg.locator(".flecha.der").click(); time.sleep(1.4)
    cdp.send("Page.stopScreencast"); time.sleep(.3)
    ctx.close(); b.close()

ff = imageio_ffmpeg.get_ffmpeg_exe()
# cada cuadro dura hasta que llega el siguiente (el screencast solo manda cuando cambia algo)
lista = TMP / "lista.txt"
with open(lista, "w", encoding="utf-8") as L:
    for i, (f, t) in enumerate(cuadros):
        dur = (cuadros[i + 1][1] - t) if i + 1 < len(cuadros) else 1.5
        L.write(f"file '{f.name}'\nduration {max(dur, 0.01):.3f}\n")
    L.write(f"file '{cuadros[-1][0].name}'\n")
subprocess.run([ff, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lista), "-vf", "fps=30,scale=780:1688:force_original_aspect_ratio=decrease,pad=780:1688:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p", "-color_range", "tv",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-preset", "medium", "-movflags", "+faststart",
                str(OUT / "Tienda lo necesito - video.mp4")], check=True, cwd=TMP)
shutil.rmtree(TMP, ignore_errors=True)
print("listo", OUT)
