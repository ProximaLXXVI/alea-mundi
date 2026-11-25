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
const FILES = ["data.js", "flagcolors.js", "emblems.js", "armoria-charges.js", "armoria.js", "armoria-bbox.js", "flagcomp.js"];

// stessa normalizzazione dei nomi di js/flaglib.js
const key = (n) => String(n || "").normalize("NFC").replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

let CTX = null;
function generatore() {
  if (CTX) return CTX;
  const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, RegExp, encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isFinite };
  ctx.window = ctx;
  // le bandiere vere dei membri vanno DENTRO l'SVG (un'immagine SVG non può caricare file esterni): dati incorporati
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

// chiave della bandiera composta di un impero (come compFlag in js/game.js), o null se non ne ha una
const ORIG = new Set();
function chiave(G, id, META) {
  if (!ORIG.size) for (const k in META) ORIG.add(key(META[k].n));
  const n = G.nation(id);
  if (!n || (n.flag && /^[hub]-/.test(n.flag))) return null;
  const name = G.name(id);
  if (ORIG.has(key(name))) return null;
  const info = G.compInfo(id);
  if (!info.members.length) return null;
  return { k: key(name) + "|" + info.members.slice(0, 4).join(",") + "|" + info.gov + (info.union ? "|u" : ""), name, info };
}

// disegna le bandiere composte di tutti gli imperi che compaiono nell'episodio (stato iniziale e dopo ogni passo).
// Scrive i file in <dati>/bandiere/ e restituisce { chiave: "bandiere/xxx.svg" } da mettere nell'episodio.
function bandiereEpisodio(G, P, ep, DATI) {
  const META = generatore().GD.META, keep = G.state, out = {}, todo = new Map();
  const raccogli = () => { for (const o of G.owners()) { const c = chiave(G, o, META); if (c && !todo.has(c.k)) todo.set(c.k, c); } };
  try {
    G.state = P.clone(ep.inizio); G.buildAdj(); raccogli();
    for (const p of ep.passi) { P.apply(G.state, p.patch); if (p.k === "fineRound" || (p.out?.taken?.length || p.altroFronte?.out.taken.length)) G.buildAdj(); raccogli(); }
  } finally { G.state = keep; G.buildAdj(); }
  if (!todo.size) return out;
  const C = generatore(), dir = path.join(DATI, "bandiere");
  fs.mkdirSync(dir, { recursive: true });
  for (const [k, c] of todo) {
    const file = crypto.createHash("sha1").update(C.GD.flagComp.version + "|" + k).digest("hex").slice(0, 16) + ".svg";
    const p = path.join(dir, file);
    if (!fs.existsSync(p)) {
      let uri;
      try { uri = C.GD.flagComp.render(C.GD.flagComp.recipe(c.name, c.info)); } catch (e) { console.log("bandiera non disegnata:", c.name, e.message); continue; }
      fs.writeFileSync(p, decodeURIComponent(uri.slice(uri.indexOf(",") + 1)));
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

module.exports = { bandiereEpisodio, pulisci, key };
