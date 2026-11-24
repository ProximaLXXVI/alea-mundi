// "La tua potenza": partite tra bot sul mondo intero per tarare le regole (durata, vincitori, carte usate).
// Uso: node build/test-potenza.js [partite=50] [giocatori=4] [--classica|--capitali]
const fs = require("fs"), path = require("path"), vm = require("vm");
const { caricaMotore } = require("../server/motore");
const assert = require("node:assert/strict");
const POT = require("../web/js/potenza-motore.js");
const N = +(process.argv[2] || 50), NG = +(process.argv[3] || 4), MODO = process.argv.includes("--capitali") ? "capitali" : process.argv.includes("--classica") ? "classica" : "rapida";

function mondo() {
  const G = caricaMotore(); G.newGame("classica"); G.buildAdj();
  const c = { window: {} }; vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8"), c);
  const M = c.window.GEO_DATA.meta, ids = Object.keys(G.state.owner), adj = {}, meta = {};
  for (const id of ids) { adj[id] = [...new Set(G.adj[id] || [])].filter((x) => G.state.owner[x] != null); meta[id] = { pop: M[id].pop, sub: M[id].sub || M[id].cont, n: M[id].n }; }
  return { ids, adj, meta };
}
const W = mondo();
const paesiRapida = ["ITA", "SMR", "DEU"], giocatoriRapida = paesiRapida.map((casa) => ({ casa }));
const altriTerritori = W.ids.filter((id) => !paesiRapida.includes(id)).slice(0, 37);
const mappaRapida = { ids: [...paesiRapida, ...altriTerritori], meta: W.meta, adj: { ITA: ["SMR", "DEU"], SMR: ["ITA"], DEU: ["ITA"] } };
function rapida(conteggi) {
  const stato = POT.nuova(mappaRapida, giocatoriRapida, { modo: "rapida", seed: 42 });
  let inizio = 0;
  for (const [p, n] of conteggi.entries()) {
    for (const id of altriTerritori.slice(inizio, inizio + n - 1)) stato.own[id] = p;
    inizio += n - 1;
  }
  return stato;
}
const prima = rapida([21, 12, 7]);
prima.turno = 9;
POT.turno(prima, mappaRapida, []);
assert.equal(prima.fine, null);
const maggioranzaRelativa = rapida([16, 14, 10]);
maggioranzaRelativa.turno = 10;
POT.turno(maggioranzaRelativa, mappaRapida, []);
assert.deepEqual(maggioranzaRelativa.fine, { p: 0, perche: "tempo" });

const pari = rapida([16, 16, 8]);
pari.turno = 10;
pari.tr.ITA = 100;
pari.tr.SMR = 1;
POT.turno(pari, mappaRapida, []);
assert.equal(pari.fine, null); // Le truppe non sciolgono la parità sui territori.
const ripresa = JSON.parse(JSON.stringify(pari));
POT.turno(ripresa, mappaRapida, []);
assert.equal(ripresa.fine, null);
assert.equal(ripresa.turno, 12);
POT.turno(ripresa, mappaRapida, [{ ordini: [{ da: "ITA", a: "SMR", n: 99 }] }]);
assert.equal(ripresa.own.SMR, 0);
assert.deepEqual(ripresa.fine, { p: 0, perche: "spareggio" });
console.log("Rapida: maggioranza relativa al decimo turno e spareggio riprendibile fino al primo vantaggio in territori.");

const capitali = POT.nuova(W, [{ casa: "ITA" }, { casa: "SMR" }, { casa: "DEU" }], { modo: "capitali", seed: 11 });
assert.equal(Object.keys(capitali.own).length, W.ids.length);
capitali.tr.ITA = 50;
capitali.tr.SMR = 1;
POT.turno(capitali, W, [{ ordini: [{ da: "ITA", a: "SMR", n: 49 }] }]);
assert.equal(capitali.own.SMR, 0);
assert.equal(capitali.fine, null);
POT.turno(capitali, W, []);
assert.deepEqual(capitali.fine, { p: 0, perche: "capitali" });
console.log("Capitali: la conquista non basta, vince dopo un turno intero di difesa.");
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
