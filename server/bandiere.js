// Bandiere composte per il sito (Andrea 13/11: "dobbiamo integrare le bandiere composte per gli stati composti anche sul sito").
// Il generatore (js/flagcomp.js) ha bisogno di 5,5 MB di figure araldiche: invece di farle scaricare a ogni spettatore,
// il server disegna qui le bandiere degli stati in gioco nell'episodio e le salva come file SVG. Il sito scarica solo quelle.
// Stessa ricetta dell'app (stesso nome e stessi membri = stessa bandiera).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const JS = path.join(__dirname, "..", "js");
const OUTF = path.join(__dirname, "..", "build", "out-flags");
const FILES = ["data.js", "politica.js", "flagcolors.js", "emblems.js", "armoria-charges.js", "armoria.js", "armoria-bbox.js",
  "flagderivata-dati.js", "flagderivata.js", "flagderivata-v4.js",
  "bandiere-storiche-dati.js", "bandiere-storiche.js", "bandiere-nuove.js", "flagcomp.js"];

// stessa normalizzazione dei nomi di js/flaglib.js
const key = (n) => String(n || "").normalize("NFC").replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

function scriviAtomico(file, contents) {
  const temporary = file + `.${process.pid}-${crypto.randomBytes(6).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(temporary, contents, { encoding: "utf8", flag: "wx" });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

let CTX = null;
function generatore() {
  if (CTX) return CTX;
  const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, RegExp, encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isFinite };
  ctx.window = ctx;
  // Le ricette araldiche che usano immagini le incorporano nell'SVG.
  ctx.FLAG_DATA = {};
  for (const f of fs.readdirSync(OUTF)) {
    const m = /^(.+)\.(svg|png)$/.exec(f);
    if (!m) continue;
    const buf = fs.readFileSync(path.join(OUTF, f));
    ctx.FLAG_DATA[m[1]] = m[2] === "png" ? "data:image/png;base64," + buf.toString("base64") : "data:image/svg+xml;utf8," + encodeURIComponent(buf.toString("utf8"));
  }
  vm.createContext(ctx);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(JS, f), "utf8"), ctx, { filename: f });
    if (f === "data.js") ctx.GD = { META: ctx.GEO_DATA.meta }; // in gioco lo fa game.js
  }
  CTX = ctx;
  return ctx;
}

function chiave(G, id) {
  if (!G.composesFlag(id)) return null;
  const name = G.flagName(id), info = G.compInfo(id);
  return info.members.length ? { k: G.compKey(name, info), name, info } : null;
}

// disegna le bandiere composte di tutti gli imperi che compaiono nell'episodio (stato iniziale e dopo ogni passo).
// Scrive i file in <dati>/bandiere/ e restituisce { chiave: "bandiere/xxx.svg" } da mettere nell'episodio.
function bandiereEpisodio(G, P, ep, DATI, statoCorrente) {
  const keep = G.state, out = {}, todo = new Map();
  const raccogli = () => { for (const o of G.owners()) { const c = chiave(G, o); if (c && !todo.has(c.k)) todo.set(c.k, c); } };
  try {
    G.state = P.clone(ep.inizio); G.buildAdj(); raccogli();
    for (const p of ep.passi) { P.apply(G.state, p.patch); if (p.k === "fineRound" || (p.out?.taken?.length || p.altroFronte?.out.taken.length)) G.buildAdj(); raccogli(); }
    if (statoCorrente) {
      G.state = P.clone(statoCorrente);
      G.buildAdj();
      raccogli();
    }
  } finally { G.state = keep; G.buildAdj(); }
  if (!todo.size) return out;
  const C = generatore(), dir = path.join(DATI, "bandiere");
  fs.mkdirSync(dir, { recursive: true });
  for (const [k, c] of todo) {
    const file = crypto.createHash("sha1").update(C.GD.flagComp.version + C.GD.flagComp.versioneUnione(c.name, c.info) + "|" + k).digest("hex").slice(0, 16) + ".svg";
    const p = path.join(dir, file);
    if (!fs.existsSync(p)) {
      let uri;
      try {
        // Le corrispondenze reali vengono servite direttamente dal catalogo.
        uri = C.GD.flagComp.render(C.GD.flagComp.recipe(c.name, c.info, { storiche: false }));
      } catch (e) {
        if (statoCorrente) throw new Error(`Bandiera non disegnata: ${c.name}`, { cause: e });
        console.log("bandiera non disegnata:", c.name, e.message);
        continue;
      }
      const drawing = decodeURIComponent(uri.slice(uri.indexOf(",") + 1));
      scriviAtomico(p, drawing);
    }
    out[k] = "bandiere/" + file;
  }
  return out;
}

// toglie le bandiere che nessun episodio online usa più (il ramo dati resta leggero)
function pulisci(DATI, usate) {
  const dir = path.join(DATI, "bandiere");
  if (!fs.existsSync(dir)) return;
  const ok = new Set(Object.values(usate).map((x) => path.basename(x)));
  for (const f of fs.readdirSync(dir)) if (!ok.has(f)) fs.unlinkSync(path.join(dir, f));
}

function rigeneraUltimo(DATI) {
  const read = (file) => JSON.parse(fs.readFileSync(path.join(DATI, file), "utf8"));
  const latest = read("ultimo.json");
  const saved = read("stato.json");
  if (!/^S\d+E\d+$/.test(latest.id) || latest.file !== `episodi/${latest.id}.json`) {
    throw new Error("Indice dell’ultimo episodio non valido");
  }
  const episode = read(latest.file);
  if (episode.id !== latest.id || saved.episodio !== latest.episodio || saved.stagione !== latest.stagione) {
    throw new Error("L’episodio e la partita in corso devono provenire dallo stesso salvataggio");
  }
  const { caricaMotore } = require("./motore");
  const G = caricaMotore();
  const patch = require("./patch");
  G.state = saved.state;
  G.buildAdj();
  const bandiere = bandiereEpisodio(G, patch, episode, DATI, saved.state);
  for (const id of G.owners()) {
    const candidate = chiave(G, id);
    if (candidate && !bandiere[candidate.k]) throw new Error(`Manca la bandiera attiva di ${candidate.name}`);
  }
  const old = episode.bandiere || {};
  const entries = Object.entries(bandiere);
  const changed = entries.length !== Object.keys(old).length || entries.some(([k, value]) => old[k] !== value);
  if (!changed) return { episode: episode.id, count: entries.length, changed };
  const destination = path.join(DATI, latest.file);
  // L'indice punta allo stesso episodio. Prima sono pronti gli SVG, poi cambia il JSON.
  scriviAtomico(destination, JSON.stringify({ ...episode, bandiere }));
  return { episode: episode.id, count: entries.length, changed };
}

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) throw new Error("Uso: node server/bandiere.js <cartella dati>");
  const { episode, count, changed } = rigeneraUltimo(path.resolve(dir));
  if (changed && process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, "rigenerate=1\n");
  console.log(`${episode}: ${count} bandiere ${changed ? "rigenerate" : "già aggiornate"}`);
}

module.exports = { bandiereEpisodio, rigeneraUltimo, pulisci, key };
