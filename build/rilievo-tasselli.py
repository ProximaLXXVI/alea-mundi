# Tasselli della cartina fisica ad alta risoluzione per lo zoom del globo (Andrea 22/11: "più zoom e più qualità, per
# vedere le trincee o le montagne più grandi; non come Google Maps ma quasi, le strade non ci interessano").
# Sorgente: Natural Earth I con rilievo ombreggiato, acque e fiumi (NE1_HR_LC_SR_W_DR, 21600x10800, pubblico dominio,
# https://www.naturalearthdata.com/downloads/10m-raster-data/10m-natural-earth-1/). Si scarica a parte (~320 MB) e non va
# su GitHub: qui escono solo i tasselli.
# Uscita: web/img/terra-r.jpg (base 4096x2048 con rilievo) e web/img/rilievo/<L>/<x>-<y>.jpg, tasselli
# equirettangolari da 675x675 px: livello 3 = 8x4 (15 px/grado), 4 = 16x8 (30), 5 = 32x16 (60, risoluzione piena).
# Uso: python build/rilievo-tasselli.py <percorso del .tif>   (serve Pillow)
import os, sys
import numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
# Colori: quelli della Blue Marble del globo (web/img/terra.jpg, 4096x2048), così vicino e lontano si somigliano.
# Dettaglio: il rilievo ombreggiato e i fiumi di Natural Earth, presi come "luce" (luminosità divisa per la sua media
# locale) e moltiplicati sui colori ingranditi della Blue Marble.
BM = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web", "img", "terra.jpg")).convert("RGB")
def unisci(ne, x0, y0, x1, y1, W, H):
    # ne: tassello Natural Earth (RGB) che copre i pixel [x0,x1)x[y0,y1) di un mondo largo W, alto H
    bx0, by0, bx1, by1 = x0 * 4096 / W, y0 * 2048 / H, x1 * 4096 / W, y1 * 2048 / H
    col = BM.transform(ne.size, Image.EXTENT, (bx0, by0, bx1, by1), Image.BICUBIC)
    # rilievo marcato (Andrea 22/11: "non vedo l'highlight sulle montagne"): esponente 2.6, media locale su 30 px
    g = np.asarray(ne.convert("L"), dtype=np.float32) + 1
    m = np.asarray(ne.convert("L").filter(ImageFilter.GaussianBlur(30)), dtype=np.float32) + 1
    luce = np.clip(g / m, 0.35, 2.0) ** 2.6
    out = np.asarray(col, dtype=np.float32) * luce[..., None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "web", "img", "rilievo")
T = 675
src = Image.open(sys.argv[1]).convert("RGB")
print("sorgente", src.size, flush=True)
os.makedirs(OUT, exist_ok=True)
# mappa base del globo con il rilievo già dentro (web/img/terra-r.jpg, 4096x2048): si vede anche senza zoom
unisci(src.resize((4096, 2048), Image.LANCZOS), 0, 0, 4096, 2048, 4096, 2048).save(os.path.join(ROOT, "web", "img", "terra-r.jpg"), "JPEG", quality=82, optimize=True)
print("base terra-r.jpg", flush=True)
for L in (3, 4, 5):
    nx, ny = 2 ** L, 2 ** (L - 1)
    im = src if (nx * T, ny * T) == src.size else src.resize((nx * T, ny * T), Image.LANCZOS)
    os.makedirs(os.path.join(OUT, str(L)), exist_ok=True)
    for x in range(nx):
        for y in range(ny):
            t = im.crop((x * T, y * T, (x + 1) * T, (y + 1) * T))
            unisci(t, x * T, y * T, (x + 1) * T, (y + 1) * T, nx * T, ny * T).save(os.path.join(OUT, str(L), f"{x}-{y}.jpg"), "JPEG", quality=76, optimize=True)
    print("livello", L, nx * ny, "tasselli", flush=True)
tot = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs)
print(f"fatto: {tot / 1e6:.1f} MB")
