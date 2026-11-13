// "La tua potenza": partite tra bot sul mondo intero per tarare le regole (durata, vincitori, carte usate).
// Uso: node build/test-potenza.js [partite=50] [giocatori=4] [--classica]
const fs = require("fs"), path = require("path"), vm = require("vm");
const { caricaMotore } = require("../server/motore");
const POT = require("../web/js/potenza-motore.js");
const N = +(process.argv[2] || 50), NG = +(process.argv[3] || 4), MODO = process.argv.includes("--classica") ? "classica" : "rapida";

function mondo() {
  const G = caricaMotore(); G.newGame("classica"); G.buildAdj();
  const c = { window: {} }; vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8"), c);
  const M = c.window.GEO_DATA.meta, ids = Object.keys(G.state.owner), adj = {}, meta = {};
  for (const id of ids) { adj[id] = [...new Set(G.adj[id] || [])].filter((x) => G.state.owner[x] != null); meta[id] = { pop: M[id].pop, sub: M[id].sub || M[id].cont, n: M[id].n }; }
  return { ids, adj, meta };
}
const W = mondo();
console.log(`mondo: ${W.ids.length} territori, ${new Set(W.ids.map((id) => W.meta[id].sub)).size} aree, isolati ${W.ids.filter((id) => !W.adj[id].length).length}`);
const perche = {}, turni = [], carte = {}, quote = [];
let attacchi = 0, presi = 0;
for (let g = 0; g < N; g++) {
  const s = POT.nuova(W, Array.from({ length: NG }, (_, i) => ({ nome: "Bot " + i, bot: true })), { modo: MODO, seed: 1000 + g });
  let guard = 0;
  while (!s.fine && guard++ < 200) {
    const piani = s.pl.map((p) => (p.fuori ? null : POT.bot(s, W, p.i)));
    for (const e of POT.turno(s, W, piani)) {
      if (e.k === "carta") carte[e.c] = (carte[e.c] || 0) + 1;
      if (e.k === "attacco") { attacchi++; if (e.preso) presi++; }
      if (e.k === "carta" && e.c === "paracadutisti") carte.para = (carte.para || 0) + 1;
    }
  }
  perche[s.fine ? s.fine.perche : "stallo"] = (perche[s.fine ? s.fine.perche : "stallo"] || 0) + 1;
  turni.push(s.turno - 1);
  const c = POT.classifica(s);
  quote.push(c[0].terr);
  if (g < 3) console.log(`partita ${g + 1}: ${s.turno - 1} turni, ${s.fine && s.fine.perche}: ` + c.map((x) => `${s.pl[x.p].nome} ${x.terr}t/${x.truppe}`).join(", ") + ` · neutrali ${Object.values(s.own).filter((x) => x === null).length}`);
}
const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(`modo ${MODO}, ${NG} giocatori, ${N} partite: turni medi ${avg(turni)}, territori del primo ${avg(quote)}; finali ${JSON.stringify(perche)}`);
console.log(`attacchi riusciti ${((100 * presi) / attacchi).toFixed(0)}% su ${attacchi}; carte giocate ${JSON.stringify(carte)}`);
