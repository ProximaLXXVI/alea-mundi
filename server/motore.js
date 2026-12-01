// Carica il motore di Alea Mundi (gli stessi file del gioco) fuori dal browser.
// Restituisce G = GD.game con salvataggi in memoria (niente localStorage).
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const JS = path.join(__dirname, "..", "js");
const FILES = ["../vendor/topojson-client.min.js", "data.js", "flagcolors.js", "flaggen.js", "flagmovimento.js", "names.js", "storici.js", "politica.js", "lore.js", "regioni-visibili.js", "game.js", "centri.js", "porti.js", "mare.js", "mare-rotta.js", "economia.js", "risorse.js", "tecnica.js", "eventi.js", "potenze.js", "imperi.js"];

let CHIAVI = null, IMMAGINI = null;
const OUTF = path.join(__dirname, '..', 'build', 'out-flags');
const immaginiMovimenti = new Map();
function bandieraMovimentoSrc(src) {
  const nome = /^flags\/([A-Za-z0-9_-]+\.(svg|png))$/.exec(src);
  if (!nome) return src;
  if (!immaginiMovimenti.has(src)) {
    const file = path.join(OUTF, nome[1]);
    const uri = IMMAGINI?.[path.basename(nome[1], '.' + nome[2])] || (fs.existsSync(file) &&
      'data:image/' + (nome[2] === 'svg' ? 'svg+xml;utf8,' + encodeURIComponent(fs.readFileSync(file, 'utf8')) :
        'png;base64,' + fs.readFileSync(file).toString('base64')));
    immaginiMovimenti.set(src, uri || '');
  }
  return immaginiMovimenti.get(src);
}
function chiaviBandiere() {
  if (!CHIAVI) {
    // su GitHub non c'è js/flags.js (23 MB, solo per l'app): bastano i file leggeri di build/out-flags
    if (!fs.existsSync(path.join(JS, "flags.js")) && fs.existsSync(OUTF)) {
      CHIAVI = {};
      for (const f of fs.readdirSync(OUTF)) if (/\.(svg|png)$/.test(f)) CHIAVI[f.replace(/\.(svg|png)$/, "")] = "flags/" + f;
      return CHIAVI;
    }
    const s = fs.readFileSync(path.join(JS, "flags.js"), "utf8");
    const F = IMMAGINI = JSON.parse(s.slice(s.indexOf("=") + 1, s.lastIndexOf(";")));
    CHIAVI = {};
    for (const k in F) CHIAVI[k] = "flags/" + k + (F[k].startsWith("data:image/png") ? ".png" : ".svg");
  }
  return CHIAVI;
}

function caricaMotore() {
  const mem = {};
  const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, encodeURIComponent, performance, bandieraMovimentoSrc,
    atob: (x) => Buffer.from(x, "base64").toString("binary") }; // griglia del mare (js/mare-rotta.js): tratte nelle zone di guerra
  ctx.window = ctx;
  ctx.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  vm.createContext(ctx);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(JS, f), "utf8"), ctx, { filename: f });
  // il motore sceglie nomi e bandiere storiche solo se la bandiera esiste: servono le chiavi, non le immagini.
  // Valore = percorso del file che il sito pubblico scarica (build/flags-slim.js).
  ctx.FLAG_DATA = {};
  Object.assign(ctx.FLAG_DATA, chiaviBandiere());
  ctx.GD.game.CENTRI = ctx.GD_CENTRI; // centri dei territori (server/diretta.js: dove sta un fronte sul globo)
  return ctx.GD.game;
}

module.exports = { caricaMotore };
