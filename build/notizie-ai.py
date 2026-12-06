# Immagini delle notizie del TG generate con Codex (Andrea 05/12: "le immagini devono essere inerenti alla notizia, non
# alla città nella quale avviene"; "molto più realistiche"). Foto realistiche in stile agenzia, una per tipo di notizia
# e per area del mondo (8 aree), così un satellite cinese mostra un lancio con riferimenti dell'Asia orientale.
# Niente persone reali, bandiere vere, scritte o loghi. Codex (estensione ChatGPT di VS Code, login di Andrea) salva
# l'immagine in ~/.codex/generated_images/<sessione>/: lo script la ritaglia a 16:9 (800x450, JPEG) in
# web/img/notizie/<tipo>-<area>.jpg e aggiorna web/js/notizie-foto.js. Riprende da dove era arrivato. 4 in parallelo.
# Uso: python build/notizie-ai.py [--paralleli 4] [--solo guerra-europa,luna-asiaest] [--rifai]   (serve Pillow)
import glob, json, os, re, subprocess, sys, time, threading
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "web", "img", "notizie")
JS = os.path.join(ROOT, "web", "js", "notizie-foto.js")
GEN = os.path.join(os.path.expanduser("~"), ".codex", "generated_images")

def trova_codex():
    l = sorted(glob.glob(os.path.join(os.path.expanduser("~"), ".vscode", "extensions", "openai.chatgpt-*", "bin", "*", "codex.exe")))
    return l[-1] if l else "codex"
CODEX = trova_codex()
args = sys.argv[1:]
opt = lambda k, d: args[args.index(k) + 1] if k in args else d
PAR = int(opt("--paralleli", 4))
solo = opt("--solo", None)

# tipi di notizia: cosa deve mostrare la foto
TIPI = {
    "guerra": "soldiers and armored vehicles advancing through a contested border region, smoke rising on the horizon, tense atmosphere, no gore, no visible wounded",
    "caduta": "the end of a state: a government palace at dusk with an empty flagpole, troops of the winning army standing in the main square, silent crowds watching",
    "nucleare": "a nuclear power plant accident: cooling towers and reactor building, emergency vehicles with flashing lights, workers in white hazmat suits at an evacuation checkpoint",
    "terremoto": "the aftermath of a strong earthquake in a town: collapsed buildings and rubble, rescue teams with helmets searching the debris, dust in the air, no visible victims",
    "epidemia": "an epidemic outbreak: medical staff in full protective suits at a field hospital tent, ambulances, people with face masks waiting in line",
    "proteste": "a mass street protest against the government: large crowds holding blank placards, riot police lines with shields, haze of tear gas",
    "petrolio": "the discovery of a large new oil field: a drilling rig and pumpjacks at golden hour, engineers in hard hats looking at the site",
    "economia": "a booming economy: busy modern business district with construction cranes, a stock exchange floor with screens of green charts without readable text",
    "alleanza": "a signing ceremony of an alliance treaty: two fictional heads of government seen from the side shaking hands over a table with signed documents, press photographers with flashes",
    "rottura": "a diplomatic breakdown: an empty negotiating table after failed talks, chairs pushed back, papers left behind, diplomats walking out of the room",
    "unione": "celebrations for the birth of a new nation born from the union of two countries: a huge crowd in the main square waving plain colored banners, fireworks at dusk",
    "radio": "a new national broadcasting tower on a hill being inaugurated, technicians and antennas, wide landscape below",
    "aeroporto": "a brand new international airport terminal with striking modern architecture, airliners at the gates, passengers inside the bright hall",
    "satellite": "a rocket launch carrying a communications satellite: the rocket lifting off from the launch pad with a bright plume of fire and smoke",
    "centrale": "the inauguration of a new-generation nuclear power plant: clean modern reactor buildings, officials and engineers at the ribbon area",
    "internet": "technicians laying fiber optic cables in a city street at dusk, glowing fiber strands in their hands, new broadband network",
    "gps": "a satellite navigation mission control room with engineers at consoles and large screens showing orbits, no readable text",
    "stazione": "astronauts in pressure suits walking toward a crew capsule on a launch pad at dawn, ground crew waving",
    "luna": "astronauts on the surface of the Moon next to a lunar lander, planting scientific equipment, Earth visible in the black sky",
    "fusione": "the hall of a fusion reactor (tokamak) with engineers in white coats celebrating the first connection to the grid",
    "medicina": "medical researchers in a modern biomedical laboratory with microscopes, vials and a breakthrough on screen without readable text",
    "salute": "a crowded hospital ward under pressure, doctors and nurses in masks caring for patients, busy corridor",
    "uragano": "a powerful hurricane hitting a coastal city: palm trees bent by the wind, huge waves over the seafront, flooded street",
    "archeologia": "archaeologists excavating ancient ruins, carefully brushing a newly uncovered artifact, excavation grid and tools",
    "ambiente": "a large green energy and reforestation project: a vast solar farm next to volunteers planting young trees",
    "sport": "a stadium celebration as a national team wins a world championship: fictional players lifting a trophy, confetti, cheering crowd, no logos",
    "cultura": "a big national festival: crowds in the streets, traditional music and dance performances, decorations and lights",
    "attentato": "evacuated city street after an attack: distant police and paramedics behind unmarked barriers, stationary ambulances with plain paint, no blood and no visible casualties",
    "blocco": "naval blockade viewed from shore: gray patrol vessels at the entrance to a harbor, two merchant ships waiting offshore, no firing or flags",
    "crisi": "tense political crisis at night: wide view of a parliament building, unmarked television crews and reporters outside seen from behind and at a distance, lit windows, no visible branding or distinct faces",
    "elezioni": "fictional election inside a public polling place: a sealed transparent ballot box with blank folded papers and a small queue of voters seen from the back, natural skin and fabric texture photographed with a documentary camera, no illustration",
    "embargo": "a commercial port stalled by a trade embargo: long lines of idle freight containers, motionless cranes and a shut customs barrier, container sides without markings",
    "leader": "the distant inauguration of a fictional head of state: formal ceremony on a government forecourt, honor guard and audience, the new leader seen only in silhouette from behind",
    "fuga": "a leak of confidential government files: loose papers on a desk in a dim office, a monitor with abstract file tiles, papers face down or fully out of focus",
    "piano": "a major public works plan at a construction site: officials and engineers seen from behind around a physical scale model, cranes and earthworks in the background",
    "commercio": "a trade agreement taking effect at a busy container port: cargo ships being unloaded, trucks queued to move goods, active cranes and unmarked containers",
    "scienza": "an advanced research laboratory: scientists at optical benches, instrument arrays and samples in glass enclosures, all researchers viewed from behind, with no faces in view",
    "spazio": "a space mission control center: rows of engineers seen from behind and large screens showing a spacecraft trajectory without labels, no insignia",
}
# aree del mondo: i riferimenti che la foto deve avere
AREE = {
    "europa": "set in Europe, with European architecture, landscape, vehicles and people",
    "nordamerica": "set in North America (United States or Canada style), with North American architecture, landscape, vehicles and people",
    "latinoamerica": "set in Latin America, with Latin American colonial or modern architecture, tropical or Andean landscape, Latin American people",
    "africa": "set in sub-Saharan Africa, with African architecture, landscape, vehicles and African people",
    "medioriente": "set in the Middle East or North Africa, with domes, minarets, sand-colored stone buildings, desert light, Middle Eastern people",
    "asiaest": "set in East Asia (China, Japan, Korea), with East Asian architecture such as pagoda roofs and dense modern skylines, East Asian people",
    "asiasud": "set in South or Southeast Asia (India, Indonesia, Thailand), with South Asian temples, tropical vegetation, busy streets, South Asian people",
    "oceania": "set in Oceania (Australia or the Pacific islands), with Australian or Pacific landscape and architecture, people of the region",
}
STILE = ("Photorealistic news agency photograph, documentary photojournalism, natural light, realistic details, wide 16:9 framing. "
         "No text, no captions, no watermarks, no logos, no real national flags, no real or recognizable people or politicians, no gore.")

def lavori():
    return [(f"{t}-{a}", f"A {d}, {ad}. {STILE}") for t, d in TIPI.items() for a, ad in AREE.items()]

FOTO = {}
if os.path.exists(JS):
    m = re.search(r"window\.GD_NEWS_FOTO = (\{.*\});", open(JS, encoding="utf-8").read(), re.S)
    if m: FOTO = json.loads(m.group(1))
lock = threading.Lock()
def salva_js():
    with open(JS, "w", encoding="utf-8", newline="\n") as fo:
        fo.write("// Generato da build/notizie-ai.py: immagini delle notizie del TG (Codex), <tipo>-<area>.\n")
        fo.write("window.GD_NEWS_FOTO = " + json.dumps(FOTO, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + ";\n")

def genera(chiave, descr):
    prompt = "Use your image generation tool to create exactly one image and nothing else (do not write files, do not run commands): " + descr
    for prova in range(2):
        try:
            p = subprocess.run([CODEX, "exec", "--skip-git-repo-check", prompt], capture_output=True, stdin=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace", timeout=300)
        except Exception:
            continue
        m = re.search(r"session id:\s*([0-9a-f-]{36})", p.stdout + p.stderr)
        files = sorted(glob.glob(os.path.join(GEN, m.group(1), "*.png")), key=os.path.getmtime) if m else []
        if not files: continue
        im = Image.open(files[-1]).convert("RGB")
        W, H = 800, 450
        r = max(W / im.width, H / im.height)
        im = im.resize((max(W, round(im.width * r)), max(H, round(im.height * r))), Image.LANCZOS)
        x, y = (im.width - W) // 2, (im.height - H) // 2
        nome = f"{chiave}.jpg"
        im.crop((x, y, x + W, y + H)).save(os.path.join(OUT, nome), "JPEG", quality=76, optimize=True, progressive=True)
        with lock:
            FOTO[chiave] = nome
            salva_js()
        return True
    return False

os.makedirs(OUT, exist_ok=True)
L = [x for x in lavori() if (not solo or x[0] in solo.split(",")) and ("--rifai" in args or not (FOTO.get(x[0]) and os.path.exists(os.path.join(OUT, FOTO[x[0]]))))]
print(f"da generare: {len(L)} immagini, {PAR} alla volta", flush=True)
t0 = time.time()
def uno(x):
    ok = genera(*x)
    print(f"{int(time.time() - t0):4d}s {x[0]}: {'ok' if ok else 'NO'}", flush=True)
with ThreadPoolExecutor(PAR) as ex: list(ex.map(uno, L))
print("fatto:", len(FOTO), "immagini in", int(time.time() - t0), "s")
