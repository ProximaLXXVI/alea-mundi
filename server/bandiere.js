// Bandiere composte per il sito (Andrea 13/11: "dobbiamo integrare le bandiere composte per gli stati composti anche sul sito").
// Il generatore (js/flagcomp.js) ha bisogno di 5,5 MB di figure araldiche: invece di farle scaricare a ogni spettatore,
// il server disegna qui le bandiere degli stati in gioco nell'episodio e le salva come file SVG. Il sito scarica solo quelle.
// Stessa ricetta dell'app (stesso nome e stessi membri = stessa bandiera).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");
const PRE = require("./prepara-bandiere");

const JS = path.join(__dirname, "..", "js");
const OUTF = path.join(__dirname, "..", "build", "out-flags");
const FILES = ["data.js", "politica.js", "flagcolors.js", "emblems.js", "armoria-charges.js", "armoria.js", "armoria-bbox.js", "flagcomp.js"];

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

function chiave(G, id) {
  if (!G.composesFlag(id)) return null;
  const name = G.name(id), info = G.compInfo(id);
  return info.members.length ? { k: G.compKey(name, info), name, info } : null;
}

// disegna le bandiere composte di tutti gli imperi che compaiono nell'episodio (stato iniziale e dopo ogni passo).
// Scrive i file in <dati>/bandiere/ e restituisce { chiave: "bandiere/xxx.svg" } da mettere nell'episodio.
function bandiereEpisodio(G, P, ep, DATI) {
  const out = {}, todo = new Map(), index = PRE.indice(DATI);
  PRE.visita(G, ep, () => {
    for (const o of G.owners()) {
      const name = G.name(o);
      if (!G.nation(o) || G.isOrigName(name) || G.nation(o).ns) continue;
      const identity = PRE.chiave(name, G.gov(o));
      const img = PRE.bandieraInArchivio(DATI, identity, index);
      if (img) { out["a|" + identity] = img; continue; }
      const c = chiave(G, o);
      if (c && !todo.has(c.k)) todo.set(c.k, c);
    }
  });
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
  for (const f of fs.readdirSync(dir)) if (/^[0-9a-f]{16}\.svg$/.test(f) && !ok.has(f)) fs.unlinkSync(path.join(dir, f));
}

module.exports = { bandiereEpisodio, pulisci, key };
