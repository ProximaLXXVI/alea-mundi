# Immagini delle capitali generate con Codex (Andrea 22/11: "un database di immagini ma semplifichiamo; pronte in 20
# minuti, un po' di varianza; caratteristiche, esplicative, rappresentative"). Stile illustrato da gioco di strategia,
# non fotografico. Due gruppi:
#   - le 30 capitali più popolose: un'immagine dedicata ciascuna (monumenti riconoscibili) → ID.jpg
#   - 2 immagini per ogni area culturale (sottoregione) → a-<area>-<n>.jpg, usate da tutte le altre capitali dell'area
# Quello che cambia (chi governa, regime, anno e tecnologie, guerre, missili, nucleare) lo aggiunge il sito sopra
# l'immagine (web/js/capitali.js). Codex (estensione ChatGPT di VS Code, login di Andrea) salva l'immagine in
# ~/.codex/generated_images/<sessione>/: lo script la ritaglia a 16:9 (640x360, JPEG) in web/img/capitali/ e aggiorna
# web/js/capitali-foto.js. Riprende da dove era arrivato. 4 generazioni in parallelo.
# Uso: python build/capitali-ai.py [--top 30] [--paralleli 4] [--solo ITA,a-Caribbean-0] [--rifai]  (--rifai: rigenera anche se esiste)   (serve Pillow)
import glob, json, os, re, subprocess, sys, time, threading
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "web", "img", "capitali")
JS = os.path.join(ROOT, "web", "js", "capitali-foto.js")
GEN = os.path.join(os.path.expanduser("~"), ".codex", "generated_images")
from PIL import Image

def trova_codex():
    l = sorted(glob.glob(os.path.join(os.path.expanduser("~"), ".vscode", "extensions", "openai.chatgpt-*", "bin", "*", "codex.exe")))
    return l[-1] if l else "codex"
CODEX = trova_codex()
args = sys.argv[1:]
opt = lambda k, d: args[args.index(k) + 1] if k in args else d
TOP, PAR = int(opt("--top", 30)), int(opt("--paralleli", 4))
solo = opt("--solo", None)

src = open(os.path.join(ROOT, "web", "js", "capitali.js"), encoding="utf-8").read()
CAP = {}
for m in re.finditer(r'\b([A-Z]{3}): "([^"]+)"', src):
    it, _, en = m.group(2).partition("|")
    CAP[m.group(1)] = en or it
meta = open(os.path.join(ROOT, "js", "data.js"), encoding="utf-8").read()
PAESE = {m.group(1): m.group(2) for m in re.finditer(r'"([A-Z]{3})":\{"n":"[^"]*","en":"([^"]*)"', meta)}
POP = {m.group(1): int(m.group(2)) for m in re.finditer(r'"([A-Z]{3})":\{[^{}]*?"pop":(\d+)', meta)}

# aree culturali: cosa deve far capire l'immagine (2 varianti: una vista d'insieme e una via/piazza tipica)
AREE = {
    "Western Europe": "a Western European capital: historic stone center with cathedral spires, slate roofs, river with bridges, some modern glass towers",
    "Northern Europe": "a Nordic/Baltic capital: colorful gabled houses on a harbor, copper-green spires, sea inlet, crisp northern light",
    "Southern Europe": "a Mediterranean capital: terracotta roofs, domes and bell towers, piazzas, cypress and pine trees, warm sunlight",
    "Eastern Europe": "an Eastern European capital: onion domes and orthodox churches, grand boulevards, Soviet-era apartment blocks, wide river",
    "Northern America": "a North American capital: neoclassical government buildings with a dome, wide avenues, glass skyscrapers behind",
    "Central America": "a Central American capital: colonial colored houses, white baroque cathedral, volcanoes behind, palm trees",
    "Caribbean": "a Caribbean island capital: pastel colonial buildings, turquoise harbor, palm trees, small hills, fishing boats",
    "South America": "a South American capital: colonial cathedral and plazas, dense modern towers, Andes or green hills behind",
    "Northern Africa": "a North African capital: white and sand-colored medina, minarets and green-tiled mosques, palm trees, Mediterranean or desert",
    "Western Africa": "a West African capital: busy colorful markets, low concrete buildings, mosques with earthen towers, red dusty roads, a few towers",
    "Eastern Africa": "an East African capital: modern towers on green highlands, jacaranda trees, markets, distant savanna hills",
    "Middle Africa": "a Central African capital: big river, lush tropical vegetation, colonial-era buildings and new towers, red earth",
    "Southern Africa": "a Southern African capital: modern towers, jacaranda trees, flat-topped mountains or rolling highveld behind",
    "Western Asia": "a Middle Eastern capital: domes and minarets, sand-colored stone buildings, modern glass towers, desert light",
    "Central Asia": "a Central Asian capital: turquoise-domed mosques and madrasas, wide Soviet-era avenues, snowy mountains behind",
    "Southern Asia": "a South Asian capital: Mughal domes and temples, dense colorful streets, rickshaws, hazy warm light",
    "Eastern Asia": "an East Asian capital: pagoda roofs and temples among a dense skyline of skyscrapers, mountains behind",
    "South-Eastern Asia": "a Southeast Asian capital: golden stupas and temples, river with boats, tropical trees, modern towers",
    "Melanesia": "a Melanesian island capital: small harbor town, tin roofs, jungle-covered hills, outrigger canoes",
    "Polynesia": "a Polynesian island capital: small lagoon town, coconut palms, volcanic green peaks, turquoise water",
    "Micronesia": "a Micronesian atoll capital: low houses along a narrow atoll, lagoon, palms, open ocean",
    "Australia and New Zealand": "an Australian/New Zealand capital: modern low skyline, harbor or lake, parliament building, green hills",
}
STILE = ("in a slightly stylized painterly strategy-game art style (not photorealistic), clear and characteristic, "
         "rich but natural colors, daytime, no text, no watermark, no captions, no close-up people.")

def lavori():
    out = []
    for id_ in sorted(CAP, key=lambda i: -POP.get(i, 0))[:TOP]:
        c, p = CAP[id_], PAESE.get(id_, "")
        out.append((id_, f"a wide 16:9 illustration of {c}, {p}, present day, elevated view: show the famous, recognizable landmarks and skyline of {c} so it is unmistakably that city, {STILE}"))
    for area, desc in AREE.items():
        k = re.sub(r"[^A-Za-z]", "", area)
        gen = "an imaginary, generic city typical of the region: do NOT depict any real, famous or recognizable landmark or city (it is reused for many countries)"
        out.append((f"a-{k}-0", f"a wide 16:9 illustration of {desc}; {gen}; elevated view over the whole city, present day, {STILE}"))
        out.append((f"a-{k}-1", f"a wide 16:9 illustration of a characteristic central square or main street of {desc}; {gen}; present day, {STILE}"))
    # effetti da fondere sopra le immagini (web/js/capitali.js): fumo su bianco (multiply), fuoco e fungo su nero (screen)
    fx = "painterly illustration in the same strategy-game art style, nothing else in the image: no ground, no buildings, no text"
    out.append(("fx-fumo-0", f"a tall column of thick dark grey-black smoke rising from a fire and bending to the right in the wind, {fx}, isolated on a pure flat white background, vertical composition"))
    out.append(("fx-fumo-1", f"two tall columns of dense dark smoke from burning buildings drifting slightly to the left, {fx}, isolated on a pure flat white background, vertical composition"))
    out.append(("fx-fuoco", f"a wide row of bright orange flames and sparks from burning ruins, seen from far away, {fx}, isolated on a pure flat black background, horizontal composition"))
    out.append(("fx-fungo", f"a huge nuclear mushroom cloud with a glowing orange-lit stem and fiery underside, {fx}, isolated on a pure flat black background, vertical composition"))
    # TG (Andrea 23/11: "un vero e proprio TG"): studio con conduttori inventati, stesso stile
    tg = "painterly strategy-game art style, fictional people, no text, no logos, no letters on screens"
    out.append(("tg-0", f"a wide 16:9 illustration of a modern TV news studio: a fictional female news anchor in her forties in a dark blazer sits at a sleek desk on the left third, looking at the camera; behind her a large video wall shows a glowing world globe and world map, blue and red studio lights, {tg}"))
    out.append(("tg-1", f"a wide 16:9 illustration of a modern TV news studio: a fictional male news anchor in his fifties with grey hair in a navy suit sits at a sleek desk on the left third, looking at the camera; behind him a large video wall shows a glowing world globe and world map, blue and red studio lights, {tg}"))
    return out

FOTO = {}
if os.path.exists(JS):
    m = re.search(r"window\.GD_FOTO = (\{.*\});", open(JS, encoding="utf-8").read(), re.S)
    if m: FOTO = {k: v for k, v in json.loads(m.group(1)).items() if isinstance(v, dict)}
lock = threading.Lock()
def salva_js():
    with open(JS, "w", encoding="utf-8", newline="\n") as fo:
        fo.write("// Generato da build/capitali-ai.py: immagini delle capitali (Codex). ID = capitale; a-<area>-n = area culturale.\n")
        fo.write("window.GD_FOTO = " + json.dumps(FOTO, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + ";\n")

def genera(chiave, descr):
    prompt = "Use your image generation tool to create exactly one image and nothing else (do not write files, do not run commands): " + descr
    for prova in range(2):
        try:
            p = subprocess.run([CODEX, "exec", "--skip-git-repo-check", prompt], capture_output=True, stdin=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace", timeout=300)
        except Exception as e:
            continue
        m = re.search(r"session id:\s*([0-9a-f-]{36})", p.stdout + p.stderr)
        files = sorted(glob.glob(os.path.join(GEN, m.group(1), "*.png")), key=os.path.getmtime) if m else []
        if not files: continue
        im = Image.open(files[-1]).convert("RGB")
        W, H = (960, 540) if chiave.startswith("tg-") else (640, 360) if not chiave.startswith("fx-") else (round(512 * im.width / max(im.width, im.height)), round(512 * im.height / max(im.width, im.height)))
        r = max(W / im.width, H / im.height)
        im = im.resize((max(W, round(im.width * r)), max(H, round(im.height * r))), Image.LANCZOS)
        x, y = (im.width - W) // 2, (im.height - H) // 2
        nome = f"{chiave}.jpg"
        im.crop((x, y, x + W, y + H)).save(os.path.join(OUT, nome), "JPEG", quality=74, optimize=True, progressive=True)
        with lock:
            FOTO[chiave] = {"f": nome}
            salva_js()
        return True
    return False

os.makedirs(OUT, exist_ok=True)
L = [x for x in lavori() if (not solo or x[0] in solo.split(",")) and ("--rifai" in args or not (FOTO.get(x[0]) and os.path.exists(os.path.join(OUT, FOTO[x[0]]["f"]))))]
print(f"da generare: {len(L)} immagini, {PAR} alla volta", flush=True)
t0 = time.time()
def uno(x):
    ok = genera(*x)
    print(f"{int(time.time() - t0):4d}s {x[0]}: {'ok' if ok else 'NO'}", flush=True)
with ThreadPoolExecutor(PAR) as ex: list(ex.map(uno, L))
print("fatto:", len(FOTO), "immagini in", int(time.time() - t0), "s")
