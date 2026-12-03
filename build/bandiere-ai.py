# Bandiere generate con Codex (login ChatGPT di Andrea, niente chiave API), come build/capitali-ai.py.
# Codex lavora dentro chatgpt-bandiere/ e legge le stesse istruzioni e fonti del progetto ChatGPT "Bandiere GeoDadi".
# Salva un solo PNG per nome e governo nell’archivio, con la scheda usata e la data.
# Uso: python build/bandiere-ai.py --manifest bandiere-job.json --archivio dati/archivio-bandiere
import glob, html, json, os, re, subprocess, sys, time, unicodedata
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from archivio_bandiere import ArchivioBandiere, chiave_archivio, scrivi_atomico
from tempfile import TemporaryDirectory

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC = os.environ.get("ALEA_BANDIERE_FONTI") or os.path.join(ROOT, "chatgpt-bandiere")
GEN = os.path.join(os.environ.get("CODEX_HOME") or os.path.join(os.path.expanduser("~"), ".codex"), "generated_images")
args = sys.argv[1:]
opt = lambda k, d: args[args.index(k) + 1] if k in args else d
VAR, PAR, solo = int(opt("--varianti", 1)), int(opt("--paralleli", 3)), opt("--solo", None)
PROVA = {
    "Impero Britannico": ("GBR", "M", ()),
    "Direttorio militare del Congo": ("COD", "G", ("Direttorio militare del RD del Congo",)),
    "Repubblica delle Figi": ("FJI", "R", ()),
}

def trova_codex():
    l = sorted(glob.glob(os.path.join(os.path.expanduser("~"), ".vscode", "extensions", "openai.chatgpt-*", "bin", "*", "codex.exe")))
    return l[-1] if l else "codex"
CODEX = os.environ.get("ALEA_CODEX") or trova_codex()

def chiave(nome):
    return " ".join(unicodedata.normalize("NFC", str(nome)).replace("’", "'").lower().split())


def carica_dati(percorso):
    with open(percorso, encoding="utf-8-sig") as file:
        raw = json.load(file)
    state = raw.get("state", raw)
    if not isinstance(state.get("owner"), dict) or not isinstance(state.get("nations"), dict):
        raise ValueError(f"{percorso}: occorre un salvataggio Alea Mundi o stato.json del Live.")
    return state, raw.get("custom", {})


def geografia():
    text = Path(ROOT, "js", "data.js").read_text(encoding="utf-8-sig")
    meta = json.JSONDecoder().raw_decode(text.split("=", 1)[1].lstrip())[0]["meta"]
    politics = Path(ROOT, "js", "politica.js").read_text(encoding="utf-8-sig")
    gov_grid = re.search(r"const GOV\s*=\s*g\(\x60(.*?)\x60\);", politics, flags=re.S)
    if not gov_grid:
        raise ValueError("Tabella GOV non trovata in js/politica.js")
    govs = {iso: code for code, ids in re.findall(r"(\w):([A-Z,]+)", gov_grid[1]) for iso in ids.split(",")}
    return meta, govs


GOVERNI = {
    "R": "Repubblica democratica", "F": "Repubblica federale", "M": "Monarchia costituzionale",
    "A": "Monarchia assoluta", "G": "Giunta militare", "D": "Regime autoritario",
    "I": "Repubblica islamica", "E": "Emirato islamico", "C": "Partito unico comunista",
}
ORIGINI = {
    "ascesa": "ascesa dopo le conquiste", "fed": "fusione federale", "merge": "unione fra stati",
    "civil": "guerra civile", "revolt": "rivolta", "coup": "cambio di regime", "secession": "secessione",
    "rise": "ascesa dopo le conquiste", "exit": "uscita da una federazione", "reborn": "rinascita dello stato",
}


def storia(st, identita):
    rows = {
        (e["r"], e["t"]) for e in st.get("chron", [])
        if e.get("o") == identita and e.get("t") and isinstance(e.get("r"),int)
    }
    rows.update(
        (e["r"], e["text"]) for e in st.get("news", [])
        if e.get("o") == identita and e.get("text") and isinstance(e.get("r"),int)
        and e.get("type") in {"coup", "rise", "merge", "fed", "exit", "reborn", "civil", "secession", "revolt", "nome"}
    )
    return sorted(rows)


def battaglie(st, identita, meta, prima):
    for e in sorted(st.get("log", []), key=lambda row: (row.get("r", 0), row.get("at", 0)), reverse=True):
        if e.get("r", 0) > prima or not e.get("t") or identita not in (e.get("ao"), e.get("do")):
            continue
        verbo = "Conquista" if e.get("w") == identita else "Perde"
        yield e["r"], verbo + " " + ", ".join(meta.get(t, {}).get("n", t) for t in e["t"])


def territori_storici(st, identita, round_):
    # Gli scontri registrati permettono di risalire ai trasferimenti militari. Per fusioni,
    # secessioni e altre variazioni senza lista dei territori la ricostruzione può essere parziale.
    owner = st["owner"].copy()
    for fight in sorted(st.get("log", []), key=lambda f: (f.get("r", 0),f.get("at",0)), reverse=True):
        if fight.get("r", 0) <= round_:
            break
        winner = fight.get("w")
        loser = fight.get("do") if winner == fight.get("ao") else fight.get("ao")
        if not winner or not loser:
            continue
        for t in fight.get("t", []):
            if owner.get(t) == winner:
                owner[t] = loser
    return [t for t, o in owner.items() if o == identita and st.get("since", {}).get(t, 0) <= round_ or
            o == identita and st["owner"].get(t) != identita]


def descrivi(st, meta, govs, identita, nome, epoca=None, gov_storico=None, evento=None):
    n = st["nations"].get(identita, {})
    founder = identita if identita in meta else n.get("home", "")
    sp = lambda k: meta.get(k, {}).get("n", k)
    current = epoca is None
    round_ = st.get("round", 0) if current else epoca
    territori = [t for t, o in st["owner"].items() if o == identita] if current else territori_storici(st, identita, round_)
    sede = next((t for t in [st.get("seat", {}).get(identita), n.get("home"), founder] if t in territori), None)
    territori.sort(key=lambda t: (0 if t == sede else 1, -meta.get(t,{}).get("pop",0),sp(t)))
    label = f"centro del potere {sp(sede)}" if sede else f"centro del potere non registrato; fondatore {sp(founder) or 'non registrato'}"
    if sede and not current:
        label += " (sede o nucleo noto compatibile con i confini ricostruiti)"
    elenco = ", ".join(sp(t) for t in territori if t != sede)
    if not current:
        label += f"; territori ricostruiti al round {round_} dagli scontri registrati, elenco parziale"
    if elenco:
        label += "; " + elenco

    chronology = [(r, t) for r, t in storia(st, identita) if r <= round_]
    origins = [(r,t) for r,t in chronology if chiave(nome) in chiave(t) and ("nasce " in t or "diventa " in t or "proclama" in t)]
    found = origins[-1] if origins else None
    if not current:
        nato = f"titolo documentato al round {found[0]}" if found else f"titolo attestato nel passaggio di regime al round {evento[0]}"
    elif found:
        nato = f"titolo adottato al round {found[0]}"
    else:
        nato = ORIGINI.get(n.get("kind"), "identità nata in partita")
        if n.get("born") is not None:
            nato += f" al round {n['born']}"
    if found:
        nato += " · " + found[1]
    gov = gov_storico or n.get("gov") or govs.get(founder, "R")
    if evento is not None and evento not in chronology:
        chronology.append(evento)
    log = sorted(set(chronology[-9:]) | set(list(battaglie(st, identita, meta, round_))[:8]))
    chron = " | ".join(f"round {r}: {t}" for r,t in log) or "nessun evento disponibile nel salvataggio"
    return f"STATO: {nome}\nNATO: {nato}\nGOVERNO: {GOVERNI.get(gov, gov)}\nTERRITORI: {label}\nSTORIA: {chron}"


def costruisci_schede(st, custom, solo_prova):
    meta, govs = geografia()
    originali = {chiave(m["n"]) for m in meta.values()}
    attivi = {
        nome: i for i in dict.fromkeys(st["owner"].values())
        if (nome := custom.get(i, {}).get("name") or st["nations"].get(i, {}).get("n") or meta.get(i, {}).get("n"))
        and chiave(nome) not in originali
    }
    if not solo_prova:
        return {nome: descrivi(st, meta, govs, i, nome) for nome,i in sorted(attivi.items(), key=lambda x: chiave(x[0]))}
    output = {}
    for nome, (i, gov, aliases) in PROVA.items():
        keys = {chiave(x) for x in (nome,*aliases)}
        active = next((sid for title,sid in attivi.items() if chiave(title) in keys), None)
        if active:
            output[nome] = descrivi(st, meta, govs, active, nome)
            continue
        entries = storia(st, i)
        quote = next(((r,t) for r,t in reversed(entries) if any(needle in chiave(t) for needle in keys)), None)
        if not quote:
            raise ValueError(f"Il salvataggio non attesta {nome}. Indica la partita corretta con --dati.")
        # La cronaca più recente cita il titolo precedente nel passaggio al nuovo regime.
        exit_title = re.search(r"diventa|nasce",quote[1],flags=re.I)
        pre_change = exit_title and any(needle in chiave(quote[1][:exit_title.start()]) for needle in keys)
        epoca = quote[0]-1 if pre_change else quote[0]
        output[nome] = descrivi(st, meta, govs, i, nome, epoca, gov, quote)
    return output


manifest = opt("--manifest", None)
if manifest:
    with open(manifest, encoding="utf8") as f:
        voci = json.load(f)["stati"]
    uniche = {chiave_archivio(v["nome"], v["governo"]): v for v in voci if not solo or v["nome"] == solo}
    voci = list(uniche.values())
    SCHEDE = {k: v["scheda"] for k, v in uniche.items()}
else:
    percorso_dati = opt("--dati", os.path.join(ROOT, "dati", "stato.json"))
    if not os.path.isfile(percorso_dati):
        sys.exit("Salvataggio non trovato: usa --dati con il file stato.json oppure con un salvataggio esportato.")
    try:
        SCHEDE = costruisci_schede(*carica_dati(percorso_dati), "--prova" in args)
    except (ValueError, OSError) as e:
        sys.exit(str(e))
    if "--solo" in args and solo not in SCHEDE:
        sys.exit(f"Stato non trovato: {solo}")
    if "--schede" in args:
        print(json.dumps({s:v for s,v in SCHEDE.items() if not solo or s == solo}, ensure_ascii=False, indent=2))
        sys.exit(0)

    codici = {descrizione: codice for codice, descrizione in GOVERNI.items()}
    voci = []
    for nome, testo in SCHEDE.items():
        if solo and nome != solo:
            continue
        forma = next(riga.removeprefix("GOVERNO: ") for riga in testo.splitlines() if riga.startswith("GOVERNO: "))
        voci.append({"nome": nome, "governo": codici[forma], "scheda": testo})
    SCHEDE = {chiave_archivio(v["nome"], v["governo"]): v["scheda"] for v in voci}

# una composizione diversa per ogni variante (file 01), così le tre prove non si somigliano
# famiglie storiche vere (dal medioevo a oggi): ogni variante ne usa una diversa, scegliendo la più coerente con la scheda
# varianti = composizioni diverse; lo stile d'epoca viene dall'ANNO di nascita dello stato nella scheda
COMP = [
    "la composizione più adatta allo stato",
    "una composizione con stemma verso l'asta o in un cantone",
    "una composizione con croce o diagonale (croce piena, nordica, saltire o banda)",
    "una composizione a bande (tricolore o bicolore, orizzontale o verticale) con un piccolo emblema",
    "una composizione con triangolo all'asta, bordo o fascia ornamentale",
    "una composizione SENZA stemma: geometria pura con al massimo un piccolo simbolo semplice",
]

def prompt(stato, n):
    return ("Sei in una cartella con ISTRUZIONI-PROGETTO.txt e le fonti 01-06 di un progetto di bandiere. "
            "Leggi ISTRUZIONI-PROGETTO.txt e le fonti (solo lettura, non modificare né creare file), "
            "poi usa il tuo strumento di generazione immagini per creare esattamente UNA immagine: la bandiera di questo stato, "
            f"seguendo alla lettera le istruzioni. Usa {COMP[n % len(COMP)]}. "
            "STILE D'EPOCA: la bandiera deve essere credibile per l'ANNO in cui lo stato nasce (riga ANNO della scheda): "
            "nel medioevo bandiere d'armi e croci, in età moderna bandiere dinastiche e navali, dal 1789 tricolori nazionali, nel Novecento bandiere di regime e postcoloniali, "
            "oggi e nel futuro un'evoluzione plausibile delle bandiere attuali (più pulite e moderne, senza diventare fantascienza). "
            "Usa simboli di epoche passate solo se la storia lo giustifica (es. nazionalisti che riprendono l'antico stemma). "
            "La bandiera deve rispecchiare TUTTA la scheda insieme: forma di governo, religione principale, "
            "popoli e territori (bandiere e simboli storici dei paesi coinvolti), come è nato lo stato e la sua storia di guerre e alleanze. "
            "Lo stemma non è obbligatorio: molte bandiere vere ne sono senza. Se c'è, deve essere alto circa META' dell'altezza della bandiera (mai più del 55%, ornamenti compresi) e lasciare ben visibili i colori e le divisioni del campo; POLICROMO e molto dettagliato: "
            "figure al naturale con più toni (onde a più blu, piante verdi, legno marrone), corone con perle e gemme, allori, contorni neri sottili, "
            "come uno stemma ufficiale disegnato da un araldista. Mai emblemi monocromi o piccoli."
            f"\n\nSCHEDA DELLO STATO\n{SCHEDE[stato]}")

def slug(s): return re.sub(r"[^A-Za-z0-9]+", "-", s).strip("-")

def genera(stato, n, destinazione):
    for _ in range(2):
        try:
            p = subprocess.run([CODEX, "exec", "--skip-git-repo-check", "--sandbox", "read-only", prompt(stato, n)], cwd=SRC,
                               capture_output=True, stdin=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace", timeout=600)
        except Exception:
            continue
        m = re.search(r"session id:\s*([0-9a-f-]{36})", p.stdout + p.stderr)
        files = sorted(glob.glob(os.path.join(GEN, m.group(1), "*.png")), key=os.path.getmtime) if m else []
        if not files: continue
        im = Image.open(files[-1]).convert("RGB")
        r = max(1536 / im.width, 1024 / im.height)  # porta a 3:2 esatto ritagliando al centro
        im = im.resize((max(1536, round(im.width * r)), max(1024, round(im.height * r))), Image.LANCZOS)
        x, y = (im.width - 1536) // 2, (im.height - 1024) // 2
        out = destinazione
        tmp = out.with_suffix(".tmp")
        im.crop((x, y, x + 1536, y + 1024)).save(tmp, format="PNG")
        os.replace(tmp, out)
        return True
    return False

def archivia():
    radice = opt("--archivio", os.path.join(ROOT, "dati", "archivio-bandiere"))
    res = opt("--esito", None)
    archivio = ArchivioBandiere(radice)
    esiti = {"riusate": [], "generate": [], "fallite": []}
    def una(voce):
        nome, gov = voce["nome"], voce["governo"]
        k = chiave_archivio(nome, gov)
        if archivio.cerca(nome, gov):
            return "riusate", k
        if not Path(SRC, "ISTRUZIONI-PROGETTO.txt").is_file():
            return "fallite", k
        with TemporaryDirectory(prefix="alea-bandiera-") as d:
            file = Path(d, "bandiera.png")
            if genera(k, 0, file):
                _, aggiunta = archivio.conserva(nome, gov, SCHEDE[k], file)
                return ("generate" if aggiunta else "riusate"), k
            return "fallite", k

    with ThreadPoolExecutor(max_workers=PAR) as pool:
        for tipo, k in pool.map(una, voci):
            esiti[tipo].append(k)
            if res:
                scrivi_atomico(Path(res), json.dumps(esiti, ensure_ascii=False).encode("utf8"))
    if res:
        scrivi_atomico(Path(res), json.dumps(esiti, ensure_ascii=False).encode("utf8"))
    print(json.dumps({k: len(vals) for k, vals in esiti.items()}), flush=True)


archivia()
