"""Graba un video corto de la tienda en tamaño celular (Edge + Playwright, grabación de video nativa: fluida).
Uso: con la tienda servida en http://127.0.0.1:8767 -> python grabar_demo.py
Deja el video en Escritorio\\Proyectos Walter\\lo necesito."""
import pathlib, shutil, subprocess, time
from playwright.sync_api import sync_playwright
import imageio_ffmpeg

URL = "http://127.0.0.1:8767/"
OUT = pathlib.Path.home() / "Desktop" / "Proyectos Walter" / "lo necesito"
TMP = pathlib.Path(__file__).parent / "_video"
shutil.rmtree(TMP, ignore_errors=True)

# desplazamiento suave con animación del navegador (no a saltos)
SUAVE = """([dy, ms]) => new Promise(ok => {
  const y0 = scrollY, t0 = performance.now();
  const paso = t => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2*k*k : 1 - Math.pow(-2*k + 2, 2) / 2;
    scrollTo(0, y0 + dy * e); k < 1 ? requestAnimationFrame(paso) : ok(); };
  requestAnimationFrame(paso); })"""

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="es-AR",
                        record_video_dir=str(TMP), record_video_size={"width": 390, "height": 844})
    pg = ctx.new_page()
    pg.goto(URL + "index.html?prueba"); pg.evaluate("localStorage.clear()"); pg.reload()
    pg.wait_for_load_state("networkidle"); time.sleep(.5)
    pg.add_style_tag(content=".prueba{display:none!important}")  # sin la franja MODO PRUEBA en el video
    inicio = time.time()
    time.sleep(2.0)
    pg.evaluate(SUAVE, [1300, 3200]); time.sleep(1.0)
    pg.evaluate(SUAVE, [-1300, 1400]); time.sleep(.6)
    pg.get_by_role("button", name="Marroquinería", exact=True).click(); time.sleep(1.4)
    pg.locator("h3[data-ver=a4]").click(); time.sleep(1.8)
    for _ in range(4):
        pg.locator(".flecha.der").click(); time.sleep(1.2)
    pg.locator("#ficha .agregar").click(); time.sleep(2.0)
    pg.locator("#nom").type("Leysa", delay=120); time.sleep(1.5)
    pg.locator("#panel .x").click(); time.sleep(.9)
    pg.locator("h3[data-ver=a3]").click(); time.sleep(1.5)
    pg.locator(".flecha.der").click(); time.sleep(1.2)
    pg.locator(".flecha.der").click(); time.sleep(1.6)
    video = pg.video.path()
    ctx.close(); b.close()

# recorta la carga inicial y pasa a mp4 (h264, para WhatsApp)
ff = imageio_ffmpeg.get_ffmpeg_exe()
subprocess.run([ff, "-y", "-loglevel", "error", "-ss", "1.2", "-i", str(video),
                "-vf", "fps=30,scale=780:1688:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-b:v", "0", "-preset", "medium", "-movflags", "+faststart",
                str(OUT / "Tienda lo necesito - video.mp4")], check=True)
shutil.rmtree(TMP, ignore_errors=True)
print("listo", OUT)
